import http from "node:http";
import { readFile } from "node:fs/promises";
import { join, normalize, resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { accountRoutes } from "./accounts.js";
import { adminRoutes } from "./admin.js";
import { gameRoutes } from "./game.js";
import { Err, wajib } from "./request.js";
import { mutationContext, StoreConflict, StoreUnavailable } from "./store.js";

const DIST = fileURLToPath(new URL("../dist", import.meta.url));
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".jpg": "image/jpeg", ".wav": "audio/wav", ".mp3": "audio/mpeg",
};

async function bacaBody(req) {
  const contentType = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  wajib(contentType === "application/json", "Gunakan JSON.", 415);
  const limit = 50_000;
  wajib(!(Number(req.headers["content-length"]) > limit), "Data terlalu besar.", 413);
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    wajib(size <= limit, "Data terlalu besar.", 413);
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)) || "{}"); }
  catch { throw new Err(400, "JSON tidak valid."); }
  wajib(body !== null && typeof body === "object" && !Array.isArray(body), "JSON harus berupa objek.");
  return body;
}

async function kirimFile(req, res, url, dist) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { throw new Err(400, "Alamat tidak valid."); }
  wajib(!pathname.includes("\0"), "Alamat tidak valid.");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    throw new Err(405, "Metode tidak diizinkan.");
  }
  let file = normalize(join(dist, pathname));
  wajib(file === dist || file.startsWith(dist + sep), "Tidak ditemukan.", 404);
  if (!extname(file)) {
    file = join(dist, "index.html");
  }
  const data = await readFile(file).catch((e) => {
    if (["ENOENT", "ENOTDIR", "EISDIR"].includes(e.code)) {
      throw new Err(404, "Tidak ditemukan.");
    }
    throw e;
  });
  res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
  res.end(req.method === "HEAD" ? undefined : data);
}

async function kirimError(res, error) {
  if (res.destroyed) {
    return;
  }
  let e = error;
  if (error instanceof StoreConflict) {
    e = new Err(409, "Data bertentangan dengan data yang sudah tersimpan.");
  }
  else if (error instanceof StoreUnavailable) {
    console.error(error.message);
    e = new Err(503, "Penyimpanan sementara tidak dapat diakses.");
  }
  else if (!(error instanceof Err)) {
    console.error(error);
  }
  if (e.status === 413) {
    res.setHeader("Connection", "close");
  }
  if (e.responseDelay) {
    await delay(e.responseDelay);
  }
  if (!res.destroyed) {
    if (e.retryAfter) {
      res.setHeader("Retry-After", e.retryAfter);
    }
    res.writeHead(e instanceof Err ? e.status : 500, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: e instanceof Err ? e.message : "Server bermasalah.", survey: e.survey }));
  }
}

export function createApp({ store, auth, isReady = () => true, dist = DIST }) {
  const root = resolve(dist);
  const routes = [];
  const route = (method, path, role, fn) => {
    routes.push({ method, re: new RegExp(`^${path.replace(/:id/g, "([\\w-]+)")}$`), role, fn });
  };

  auth.routes(route);
  accountRoutes(route, store);
  gameRoutes(route, store);
  adminRoutes(route, store);

  let mutasiAktif = 0;
  let autentikasiAktif = 0;

  async function jalankanMutasi(res, auth, fn) {
    if (res.destroyed) {
      return;
    }
    if (mutasiAktif >= 64 || (auth && autentikasiAktif >= 16)) {
      throw new Err(503, "Server sedang sibuk. Coba lagi.", 1);
    }
    mutasiAktif++;
    if (auth) {
      autentikasiAktif++;
    }
    try {
      return await mutationContext.run(res, fn);
    }
    finally {
      mutasiAktif--;
      if (auth) {
        autentikasiAktif--;
      }
    }
  }

  return http.createServer({ requestTimeout: 30_000 }, async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const url = new URL(req.url, "http://x");
      if (req.method === "GET" && (url.pathname === "/healthz" || url.pathname === "/readyz")) {
        const ok = url.pathname === "/healthz" || isReady();
        res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        return res.end(JSON.stringify({ ok }));
      }
      if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
        res.setHeader("Cache-Control", "no-store");
        if (!isReady()) {
          throw new Err(503, "Penyimpanan sedang disiapkan. Coba lagi.", 5);
        }
        const matches = routes.filter((r) => r.re.test(url.pathname));
        wajib(matches.length, "Alamat API tidak ditemukan.", 404);
        const r = matches.find((match) => match.method === req.method);
        if (!r) {
          res.setHeader("Allow", matches.map((match) => match.method).join(", "));
          throw new Err(405, "Metode API tidak diizinkan.");
        }
        const mutasi = req.method !== "GET";
        if (mutasi && req.headers["sec-fetch-site"]) {
          wajib(["same-origin", "none"].includes(req.headers["sec-fetch-site"]), "Asal permintaan tidak diizinkan.", 403);
        }
        const jalankan = async (body) => {
          const user = r.role ? await auth.penggunaSesi(req) : null;
          if (r.role) {
            wajib(user, "Silakan masuk dulu.", 401);
            wajib(r.role === "any" || user.role === r.role, "Tidak punya akses.", 403);
          }
          return r.fn({ req, res, url, user, body, params: r.re.exec(url.pathname).slice(1) });
        };
        const adaBody = req.method === "POST" || req.method === "PUT";
        const body = adaBody ? await bacaBody(req) : {};
        const authMutation = url.pathname === "/api/auth/login" || url.pathname === "/api/auth/register";
        const out = mutasi ? await jalankanMutasi(res, authMutation, () => jalankan(body)) : await jalankan(body);
        if (res.destroyed) {
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify(out));
      }
      await kirimFile(req, res, url, root);
    }
    catch (error) {
      await kirimError(res, error);
    }
  });
}
