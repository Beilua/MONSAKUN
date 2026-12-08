// Penyimpanan data di Supabase/PostgreSQL atau file lokal.
import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export class StoreConflict extends Error {}
export class StoreUnavailable extends Error {}

function cloudStore(url, key) {
  const root = `${url.replace(/\/$/, "")}/rest/v1/`;
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }

  const call = async (path, options = {}) => {
    let res, body;
    try {
      res = await fetch(root + path, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
        headers: { ...headers, ...options.headers },
      });
      body = await res.text();
    }
    catch {
      throw new StoreUnavailable("Gagal menghubungi Supabase.");
    }
    if (!res.ok) {
      let code;
      try { code = JSON.parse(body)?.code; } catch { /* respons bukan JSON */ }
      if (code === "23505" || code === "23503") {
        throw new StoreConflict(code);
      }
      throw new StoreUnavailable(`Supabase HTTP ${res.status}${code ? ` (${code})` : ""}`);
    }
    try { return body ? JSON.parse(body) : null; }
    catch { throw new StoreUnavailable("Respons Supabase bukan JSON."); }
  };
  const query = (where) => new URLSearchParams(Object.entries(where).map(([field, value]) => [field, `eq.${value}`]));
  return {
    nama: "cloud (Supabase)",
    async list(table, where = {}) {
      const params = query(where);
      params.set("select", "*");
      params.set("order", "id");
      params.set("limit", "1000");
      const all = [];
      while (true) {
        const rows = await call(`${table}?${params}`);
        if (!Array.isArray(rows)) {
          throw new StoreUnavailable("Respons Supabase bukan daftar baris.");
        }
        all.push(...rows);
        if (!rows.length || where.id !== undefined || (table === "users" && where.username !== undefined)) {
          return all;
        }
        params.set("id", `gt.${rows.at(-1).id}`);
      }
    },
    async save(table, rows) {
      await call(table, {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(rows),
      });
    },
    async remove(table, where) {
      await call(`${table}?${query(where)}`, { method: "DELETE" });
    },
    async removeExpiredSessions(now) {
      await call(`sessions?expires_at=lte.${now}`, { method: "DELETE" });
    },
  };
}

function fileStore(path) {
  const load = async () => {
    let db;
    try { db = JSON.parse(await readFile(path, "utf8")); }
    catch (e) {
      if (e.code !== "ENOENT") {
        throw e; // file rusak jangan ditimpa
      }
      db = { users: [], questions: [], progress: [] };
    }
    db.sessions ??= [];
    for (const table of ["users", "questions", "progress", "sessions"]) {
      if (!Array.isArray(db[table])) {
        throw new Error(`Format data lokal tidak valid: ${table}`);
      }
    }
    return db;
  };
  let loaded;
  const current = async () => (loaded ??= load());
  let queue = Promise.resolve();
  const change = (apply) => {
    const next = queue.then(async () => {
      const updated = structuredClone(await current());
      apply(updated);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path + ".tmp", JSON.stringify(updated), { mode: 0o600 });
      await rename(path + ".tmp", path);
      loaded = Promise.resolve(updated);
    });
    queue = next.catch(() => {});
    return next;
  };
  const match = (where) => (row) => Object.entries(where).every(([field, value]) => row[field] === value);
  return {
    nama: `file lokal (${path})`,
    async list(table, where = {}) {
      return structuredClone((await current())[table].filter(match(where)));
    },
    async save(table, rows) {
      await change((db) => {
        for (const row of rows) {
          const index = db[table].findIndex((existing) => existing.id === row.id);
          if (index < 0) {
            db[table].push(row);
          }
          else {
            db[table][index] = row;
          }
        }
      });
    },
    async remove(table, where) {
      await change((db) => {
        const deleted = new Set(db[table].filter(match(where)).map((row) => row.id));
        db[table] = db[table].filter((row) => !deleted.has(row.id));
        if (table === "users") {
          db.progress = db.progress.filter((row) => !deleted.has(row.student_id));
          db.sessions = db.sessions.filter((row) => !deleted.has(row.user_id));
        }
        if (table === "questions") {
          db.progress = db.progress.filter((row) => !deleted.has(row.question_id));
        }
      });
    },
    async removeExpiredSessions(now) {
      await change((db) => {
        db.sessions = db.sessions.filter((row) => row.expires_at > now);
      });
    },
  };
}

export function createStore(env = process.env) {
  if (Boolean(env.SUPABASE_URL) !== Boolean(env.SUPABASE_SERVICE_KEY)) {
    throw new Error("SUPABASE_URL dan SUPABASE_SERVICE_KEY harus diisi bersama.");
  }
  if (env.SUPABASE_URL) {
    let url;
    try { url = new URL(env.SUPABASE_URL); } catch { /* alamat tidak valid */ }
    const protocols = env.NODE_ENV === "production" ? ["https:"] : ["https:", "http:"];
    if (!url || !protocols.includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error("SUPABASE_URL harus berupa alamat proyek Supabase yang valid (HTTPS di production).");
    }
    return cloudStore(url.href, env.SUPABASE_SERVICE_KEY);
  }
  return fileStore(env.DATA_FILE || "data/db-v3.json");
}
