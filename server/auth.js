import { createHmac, randomBytes } from "node:crypto";
import { isIP, SocketAddress } from "node:net";
import { bacaSiswa, cocok, publik } from "./accounts.js";
import { Err, teks, wajib } from "./request.js";
import { StoreConflict } from "./store.js";

const USIA_SESI = 8 * 3600;
const tokenSesi = (req) => /(?:^|;\s*)token=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || "")?.[1];

export function createAuth(store, { secret, production, cloud, classCode, registrationClass, trustedProxies }) {
  const sandiDummy = randomBytes(16).toString("hex") + ":" + randomBytes(32).toString("hex");
  const sidik = (nilai) => createHmac("sha256", secret).update(nilai).digest("hex");
  const cookie = (token, age) => `token=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${production ? "; Secure" : ""}`;

  function buatSesi(user) {
    const token = randomBytes(32).toString("base64url");
    return {
      token,
      row: { id: sidik(token), user_id: user.id, credential: sidik(user.password), expires_at: Date.now() + USIA_SESI * 1000 },
    };
  }

  async function penggunaSesi(req) {
    const token = tokenSesi(req);
    if (!token) {
      return null;
    }
    const [session] = await store.list("sessions", { id: sidik(token) });
    if (!session || session.expires_at <= Date.now()) {
      return null;
    }
    const [user] = await store.list("users", { id: session.user_id });
    return user && session.credential === sidik(user.password) ? user : null;
  }

  const percobaan = new Map();
  function bersihkanPercobaan(now) {
    for (const [key, value] of percobaan) {
      if (value.until <= now) {
        percobaan.delete(key);
      }
    }
  }

  function normalisasiIp(ip) {
    const family = isIP(ip);
    if (!family) {
      return null;
    }
    const address = new SocketAddress({ address: ip, family: family === 4 ? "ipv4" : "ipv6" }).address;
    return address.startsWith("::ffff:") && isIP(address.slice(7)) === 4 ? address.slice(7) : address;
  }
  const proxyTepercaya = new Set(trustedProxies.split(",").map((ip) => ip.trim()).filter(Boolean).map(normalisasiIp));
  if (proxyTepercaya.has(null)) {
    throw new Error("TRUST_PROXY_IPS harus berisi alamat IP yang valid.");
  }
  function alamatKlien(req) {
    const peer = normalisasiIp(req.socket.remoteAddress || "") || "unknown";
    if (!proxyTepercaya.has(peer)) {
      return peer;
    }
    const chain = (req.headers["x-forwarded-for"] || "").split(",").map((ip) => normalisasiIp(ip.trim()));
    if (chain.length > 32 || chain.includes(null)) {
      return peer;
    }
    return chain.findLast((ip) => !proxyTepercaya.has(ip)) || peer;
  }
  const aturanBatas = (scope, key, limit, seconds) => ({ key: sidik(JSON.stringify([scope, key])), limit, seconds });
  function batasLokal(rules) {
    const now = Date.now();
    let count = 0;
    for (const { key, limit, seconds } of rules) {
      let entry = percobaan.get(key);
      if (!entry || entry.until <= now) {
        if (percobaan.size >= 10_000 && !entry) {
          bersihkanPercobaan(now);
          if (percobaan.size >= 10_000) {
            return { retry_after: 60, count: 0 };
          }
        }
        entry = { count: 0, until: now + seconds * 1000 };
        percobaan.set(key, entry);
      }
      if (limit > 0 && entry.count >= limit) {
        return { retry_after: Math.ceil((entry.until - now) / 1000), count: entry.count };
      }
      entry.count = Math.min(entry.count + 1, 1000);
      count = entry.count;
    }
    return { retry_after: 0, count };
  }
  async function batasi(rules) {
    const result = cloud ? await store.takeRateLimits(rules) : batasLokal(rules);
    if (result.retry_after > 0) {
      throw new Err(429, "Terlalu banyak percobaan. Coba lagi nanti.", result.retry_after);
    }
    return result.count;
  }
  return {
    penggunaSesi,
    async bersihkanBatas() {
      if (cloud) {
        await store.removeExpiredRateLimits();
      }
      else {
        bersihkanPercobaan(Date.now());
      }
    },
    routes(route) {
      route("POST", "/api/auth/login", null, async ({ req, body, res }) => {
        const id = teks(body.id, 30, "NIS/username");
        wajib(id && typeof body.password === "string" && body.password.length <= 256
          && ["siswa", "guru"].includes(body.role), "NIS/username, peran, dan kata sandi tidak valid.");
        const ip = alamatKlien(req);
        const account = id.toLowerCase();
        const attempts = await batasi([
          aturanBatas("login-ip", ip, 120, 300),
          aturanBatas("login-pair", [ip, account], 10, 300),
          aturanBatas("login-account", account, 0, 300),
        ]);
        const [user] = await store.list("users", { username: id });
        const sandiCocok = await cocok(body.password, user?.password || sandiDummy);
        const pesan = "NIS/username atau kata sandi salah.";
        if (!user || user.role !== body.role || !sandiCocok) {
          const error = new Err(401, pesan);
          error.responseDelay = Math.min(1000, Math.max(0, attempts - 3) * 100);
          throw error;
        }
        const [terkini] = await store.list("users", { id: user.id });
        wajib(terkini?.password === user.password && terkini.username === id, pesan, 401);
        const sesi = buatSesi(terkini);
        await store.save("sessions", [sesi.row]);
        res.setHeader("Set-Cookie", cookie(sesi.token, USIA_SESI));
        return { user: publik(terkini) };
      });

      // Registrasi mandiri khusus siswa. Untuk cloud, guru harus mengatur KODE_KELAS.
      const registrasiBuka = () => !cloud || Boolean(classCode);
      route("GET", "/api/auth/config", null, async () => ({ buka: registrasiBuka(), butuhKode: Boolean(classCode) }));
      route("POST", "/api/auth/register", null, async ({ req, body, res }) => {
        wajib(registrasiBuka(), "Registrasi belum dibuka. Hubungi guru kelasmu.", 403);
        await batasi([aturanBatas("register-ip", alamatKlien(req), 60, 600)]);
        if (classCode) {
          wajib(typeof body.kode === "string" && body.kode.trim() === classCode, "Kode kelas salah. Tanyakan ke gurumu.", 403);
        }
        const nama = teks(body.nama, 30, "Nama");
        wajib(nama.length >= 2, "Nama minimal 2 huruf.");
        try {
          const u = await bacaSiswa(store, { username: nama, nama, kelas: "", password: body.password }, registrationClass);
          const sesi = buatSesi(u);
          await store.registerStudent(u, sesi.row);
          res.setHeader("Set-Cookie", cookie(sesi.token, USIA_SESI));
          return { user: publik(u) };
        }
        catch (e) {
          if (e.status === 409 || (e instanceof StoreConflict && e.message === "23505")) {
            throw new Err(409, "Nama ini sudah dipakai. Tambahkan nama belakang atau inisial.");
          }
          throw e;
        }
      });
      route("POST", "/api/auth/logout", null, async ({ req, res }) => {
        const token = tokenSesi(req);
        if (token) {
          await store.remove("sessions", { id: sidik(token) });
        }
        res.setHeader("Set-Cookie", cookie("", 0));
        return { ok: true };
      });
    },
  };
}
