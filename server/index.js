// API Perpustakaan Monsakun (Node.js, tanpa paket tambahan).
import http from "node:http";
import { readFile } from "node:fs/promises";
import { scrypt, randomBytes, timingSafeEqual, createHmac, randomUUID } from "node:crypto";
import { join, normalize, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createStore, StoreConflict, StoreUnavailable } from "./store.js";
import { buatSoal } from "./soal.js";
import { hitungPoin, hitungStreak, isianBenar, aturanIsianValid, MIN_SOAL_RANKING, SYARAT_STREAK } from "./nilai.js";

try { process.loadEnvFile(); }
catch (e) {
  if (e.code !== "ENOENT") {
    throw e;
  }
}
const env = process.env;
const PROD = env.NODE_ENV === "production";
const CLOUD = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY);
const ADMIN_USER = env.ADMIN_USER || "guru";
const ADMIN_PASSWORD = env.ADMIN_PASSWORD || (CLOUD ? "" : "guru123");
if (PROD && (!CLOUD || Buffer.byteLength(env.SESSION_SECRET || "") < 32)) {
  throw new Error("Production memerlukan Supabase dan SESSION_SECRET minimal 32 byte.");
}
if (CLOUD && ADMIN_PASSWORD && (ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD.length > 256)) {
  throw new Error("ADMIN_PASSWORD cloud harus 12 sampai 256 karakter.");
}
if (ADMIN_USER !== ADMIN_USER.trim() || ADMIN_USER.length > 30 || ADMIN_USER.includes("\0")) {
  throw new Error("ADMIN_USER tidak valid.");
}
const port = Number(env.PORT ?? 3000);
if (!/^\d+$/.test(env.PORT ?? "3000") || !Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error("PORT harus berupa nomor port yang valid.");
}
const SECRET = env.SESSION_SECRET || randomBytes(32);
const store = createStore(env);
const DIST = fileURLToPath(new URL("../dist", import.meta.url));

// ---------- keamanan ----------
const scryptAsync = promisify(scrypt);
const hash = async (password, salt = randomBytes(16).toString("hex")) => {
  const key = await scryptAsync(password, salt, 32);
  return `${salt}:${key.toString("hex")}`;
};
async function cocok(password, saved) {
  if (typeof saved !== "string" || !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(saved)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(await hash(password, saved.split(":")[0])), Buffer.from(saved));
}

const USIA_SESI = 8 * 3600;
const sidik = (nilai) => createHmac("sha256", SECRET).update(nilai).digest("hex");
const tokenSesi = (req) => /(?:^|;\s*)token=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || "")?.[1];
const cookie = (token, age) => `token=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${PROD ? "; Secure" : ""}`;

let bersihkanSesiPada = 0;
async function bukaSesi(user, res) {
  const now = Date.now();
  if (now >= bersihkanSesiPada) {
    await store.removeExpiredSessions(now);
    bersihkanSesiPada = now + 3600e3;
  }
  const token = randomBytes(32).toString("base64url");
  await store.save("sessions", [{
    id: sidik(token), user_id: user.id, credential: sidik(user.password), expires_at: now + USIA_SESI * 1000,
  }]);
  res.setHeader("Set-Cookie", cookie(token, USIA_SESI));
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
let bersihkanPercobaanPada = 0;
function batasi(key, limit, durasi, pesan) {
  const now = Date.now();
  if (now >= bersihkanPercobaanPada) {
    for (const [kunci, nilai] of percobaan) {
      if (nilai.sampai <= now) {
        percobaan.delete(kunci);
      }
    }
    bersihkanPercobaanPada = now + 60e3;
  }
  let nilai = percobaan.get(key);
  if (!nilai || nilai.sampai <= now) {
    wajib(percobaan.size < 10_000 || nilai, pesan, 429);
    nilai = { n: 0, sampai: now + durasi };
    percobaan.set(key, nilai);
  }
  wajib(nilai.n < limit, pesan, 429);
  nilai.n++;
  return nilai;
}

class Err extends Error { constructor(status, message) { super(message); this.status = status; } }
const wajib = (cond, message, status = 400) => { if (!cond) throw new Err(status, message); };
function teks(value, max = 80, field = "Teks") {
  wajib(typeof value === "string", `${field} harus berupa teks.`);
  const trimmed = value.trim();
  wajib(trimmed.length <= max && !trimmed.includes("\0"), `${field} tidak valid atau melebihi ${max} karakter.`);
  return trimmed;
}
function kataSandi(value, kosong = false) {
  wajib(typeof value === "string" && value.length <= 256 && (value.length >= 6 || (kosong && value === "")),
    "Kata sandi harus 6 sampai 256 karakter.");
  return value;
}
const publik = ({ password, ...u }) => u;

// Perubahan akun, bank soal, dan permainan berbagi antrean pada satu server.
let antrean = Promise.resolve();
const berurutan = (fn) => {
  const next = antrean.then(fn);
  antrean = next.catch(() => {});
  return next;
};

// ---------- data awal ----------
async function seed() {
  const users = await store.list("users");
  const guru = users.filter((u) => u.role === "guru");
  if (CLOUD && !guru.length && !ADMIN_PASSWORD) {
    throw new Error("Isi ADMIN_PASSWORD sebelum membuat akun guru cloud.");
  }
  const baru = async (role, username, pw, nama, kelas = "") => ({
    id: randomUUID(), role, username, password: await hash(pw), nama, kelas, hobi: "", cita: "", pelajaran: "", karakter: 1,
  });
  if (!users.length && !(await store.list("questions")).length) {
    await store.save("questions", buatSoal());
  }
  if (!guru.length) {
    if (users.some((u) => u.username === ADMIN_USER)) {
      throw new Error("ADMIN_USER sudah dipakai oleh siswa.");
    }
    const akunAwal = [await baru("guru", ADMIN_USER, ADMIN_PASSWORD, "Guru Kelas")];
    if (!CLOUD && !users.length && ADMIN_USER !== "000123") {
      akunAwal.push(await baru("siswa", "000123", "siswa123", "Siswa Contoh", "4A"));
    }
    await store.save("users", akunAwal);
  }
  if (CLOUD) {
    for (const u of guru) {
      if (await cocok("guru123", u.password)) {
        if (!ADMIN_PASSWORD || u.username !== ADMIN_USER) {
          throw new Error("Akun guru cloud masih memakai sandi bawaan. Atur ADMIN_USER dan ADMIN_PASSWORD untuk menggantinya.");
        }
        await store.save("users", [{ ...u, password: await hash(ADMIN_PASSWORD) }]);
      }
    }
  }
}

// ---------- logika permainan ----------
const urutSoal = (a, b) => a.level - b.level || a.nomor - b.nomor;

async function dataPermainan(studentId) {
  return Promise.all([store.list("questions"), store.list("progress", { student_id: studentId })]);
}

function rekapLevel(soal, prog) {
  let terbuka = true;
  return [...new Set(soal.map((s) => s.level))].sort((a, b) => a - b).map((level) => {
    const ids = new Set(soal.filter((s) => s.level === level).map((s) => s.id));
    const p = prog.filter((x) => x.solved_at && ids.has(x.question_id));
    const dasar = p.reduce((n, x) => n + x.base, 0) / (p.length || 1);
    const out = {
      level, total: ids.size, done: p.length, terbuka,
      skor: p.reduce((n, x) => n + x.score, 0),
      bintang: p.length < ids.size ? 0 : dasar >= 90 ? 3 : dasar >= 70 ? 2 : 1,
    };
    terbuka = terbuka && p.length === ids.size;
    return out;
  });
}

// Peringkat: rata-rata tertinggi, lalu soal selesai terbanyak, lalu salah paling sedikit.
// Hanya siswa yang sudah menyelesaikan minimal MIN_SOAL_RANKING soal yang diberi peringkat.
async function ranking() {
  const [users, prog] = await Promise.all([store.list("users", { role: "siswa" }), store.list("progress")]);
  return users.map((u) => {
    const p = prog.filter((x) => x.student_id === u.id);
    const selesai = p.filter((x) => x.solved_at).length;
    const skor = p.reduce((n, x) => n + x.score, 0);
    return {
      id: u.id, nama: u.nama, kelas: u.kelas, karakter: u.karakter, skor, selesai,
      rata: selesai ? Math.round((skor / selesai) * 10) / 10 : 0,
      salah: p.reduce((n, x) => n + x.wrong, 0),
      layak: selesai >= MIN_SOAL_RANKING,
    };
  }).sort((a, b) => b.layak - a.layak
    || (a.layak ? b.rata - a.rata : 0)
    || b.selesai - a.selesai || b.rata - a.rata || a.salah - b.salah || a.nama.localeCompare(b.nama))
    .map((r, i) => ({ ...r, peringkat: r.layak ? i + 1 : null }));
}

async function ambilSoal(user, questionId) {
  const [soal, semua] = await dataPermainan(user.id);
  const q = soal.find((item) => item.id === questionId);
  wajib(q, "Soal tidak ditemukan.", 404);
  const level = rekapLevel(soal, semua).find((l) => l.level === q.level);
  wajib(level.terbuka, "Level ini masih terkunci.", 403);
  const id = `${user.id}_${q.id}`;
  const p = semua.find((row) => row.question_id === q.id) || {
    id, student_id: user.id, question_id: q.id, wrong: 0, score: 0, base: 0,
    arranged: false, susunan: [], started_at: null, solved_at: null,
  };
  const perluSusunUlang = p.arranged && !p.solved_at && !susunanTepat(q, p.susunan);
  if (perluSusunUlang) {
    Object.assign(p, { arranged: false, susunan: [] });
  }
  return { q, p, perluSusunUlang, streak: hitungStreak(semua) };
}

// Dipanggil saat siswa bertemu goblin. Waktu mulai hanya dicatat sekali.
async function mulai(user, questionId) {
  const { q, p, perluSusunUlang, streak } = await ambilSoal(user, questionId);
  if ((!p.started_at && !p.solved_at) || perluSusunUlang) {
    p.started_at ??= Date.now();
    await store.save("progress", [p]);
  }
  return {
    selesai: Boolean(p.solved_at), tersusun: p.arranged, susunan: p.susunan, salah: p.wrong, streak,
    streakAktif: streak >= SYARAT_STREAK,
    detik: p.started_at ? Math.floor((Date.now() - p.started_at) / 1000) : 0,
    hasil: p.solved_at ? q.jawaban : null,
  };
}

const susunanTepat = (q, susunan) => q.solutions.some((solusi) => solusi.join() === susunan.join());
const pesanSusunanTepat = "Susunan tepat! Sekarang isi bagian yang kosong.";

// Dua tahap: (1) cek susunan kartu, (2) cek isian __. Salah di tahap mana pun dihitung.
async function jawab(user, questionId, body) {
  const { q, p, streak } = await ambilSoal(user, questionId);
  if (p.solved_at) return { benar: true, selesai: true, tersusun: true, poin: 0, salah: p.wrong, hasil: q.jawaban, pesan: "Soal ini sudah selesai." };
  wajib(p.started_at, "Mulai soal terlebih dahulu.", 409);
  wajib(!("susunan" in body && "isian" in body), "Kirim susunan atau isian saja.");
  if ("susunan" in body) {
    const s = body.susunan;
    wajib(Array.isArray(s) && s.length === q.solutions[0].length && new Set(s).size === s.length
      && s.every((i) => Number.isInteger(i) && i >= 0 && i < q.cards.length), "Isi semua kotak dulu.");
    if (p.arranged) {
      wajib(susunanTepat(q, s), "Susunan sudah selesai.", 409);
      return { benar: true, tersusun: true, selesai: false, salah: p.wrong, pesan: pesanSusunanTepat };
    }
    const benar = susunanTepat(q, s);
    if (benar) Object.assign(p, { arranged: true, susunan: s });
    else p.wrong += 1;
    await store.save("progress", [p]);
    const urutanSaja = !benar && q.solutions.some((x) => [...x].sort().join() === [...s].sort().join());
    return {
      benar, tersusun: benar, selesai: false, salah: p.wrong,
      pesan: benar ? pesanSusunanTepat
        : urutanSaja ? "Kartunya sudah tepat, periksa lagi urutannya." : "Belum tepat. Hati-hati dengan kartu pengecoh.",
    };
  }
  wajib(p.arranged, "Susun kartu terlebih dahulu.", 409);
  const isian = teks(body.isian ?? "", 60, "Isian");
  wajib(isian, "Isi jawabanmu dulu.");
  if (!isianBenar(isian, q.terima)) {
    p.wrong += 1;
    await store.save("progress", [p]);
    return { benar: false, tersusun: true, selesai: false, salah: p.wrong, pesan: "Isiannya belum tepat. Coba hitung lagi." };
  }
  const now = Date.now();
  const detik = Math.max(0, (now - p.started_at) / 1000);
  const rincian = hitungPoin({ salah: p.wrong, detik, streakSebelumnya: streak, level: q.level });
  Object.assign(p, { score: rincian.poin, base: rincian.dasar, solved_at: now });
  await store.save("progress", [p]);
  return {
    benar: true, tersusun: true, selesai: true, salah: p.wrong, ...rincian,
    streak: p.wrong ? 0 : streak + 1, hasil: q.jawaban, pesan: "Tepat!",
  };
}

// ---------- validasi input guru ----------
function bilangan(value) {
  return typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
}

async function bacaSoal(body, id) {
  const level = bilangan(body.level), nomor = bilangan(body.nomor);
  wajib(Number.isInteger(level) && level >= 1 && level <= 5, "Level harus 1 sampai 5.");
  wajib(Number.isInteger(nomor) && nomor >= 1 && nomor <= 2147483647, "Nomor soal tidak valid.");
  const model = teks(body.model, 220, "Misi"), jawaban = teks(body.jawaban, 80, "Jawaban");
  wajib(model && jawaban, "Misi dan jawaban wajib diisi.");
  wajib(Array.isArray(body.terima) && body.terima.length, "Isi minimal satu jawaban yang diterima.");
  const terima = body.terima.map((value) => teks(value, 60, "Isian yang diterima"));
  wajib(terima.every(aturanIsianValid), "Isian yang diterima tidak valid.");
  wajib(Array.isArray(body.cards) && body.cards.length >= 3, "Minimal 3 kartu.");
  const cards = body.cards.map((value) => teks(value, 220, "Kartu"));
  wajib(cards.every(Boolean) && new Set(cards).size === cards.length, "Kartu tidak boleh kosong atau kembar.");
  const solutions = body.solutions;
  wajib(Array.isArray(solutions) && solutions.length && solutions.every((s) =>
    Array.isArray(s) && s.length >= 2 && s.length === solutions[0].length && new Set(s).size === s.length
    && s.every((i) => Number.isInteger(i) && i >= 0 && i < cards.length)), "Kunci susunan tidak valid.");
  const sama = await store.list("questions", { level, nomor });
  wajib(sama.every((q) => q.id === id), "Nomor soal sudah dipakai di level ini.", 409);
  return { level, nomor, topik: teks(body.topik ?? "", 80, "Topik"), model, jawaban, terima, cards, solutions };
}

async function bacaSiswa(body, lama) {
  const username = teks(body.username, 30, "NIS"), nama = teks(body.nama, 80, "Nama");
  wajib(username && nama, "NIS dan nama wajib diisi.");
  const pw = kataSandi(body.password === undefined && lama ? "" : body.password, Boolean(lama));
  const kelas = teks(body.kelas ?? "", 10, "Kelas");
  const [sama] = await store.list("users", { username });
  wajib(!sama || sama.id === lama?.id, "NIS/username sudah dipakai.", 409);
  return {
    ...(lama || { id: randomUUID(), role: "siswa", hobi: "", cita: "", pelajaran: "", karakter: 1 }),
    username, nama, kelas, password: pw ? await hash(pw) : lama.password,
  };
}

// ---------- rute ----------
const routes = [];
const route = (method, path, role, fn) => routes.push({ method, re: new RegExp(`^${path.replace(/:id/g, "([\\w-]+)")}$`), role, fn });

route("POST", "/api/auth/login", null, async ({ req, body, res }) => {
  const id = teks(body.id, 30, "NIS/username");
  wajib(id && typeof body.password === "string" && body.password.length <= 256
    && ["siswa", "guru"].includes(body.role), "NIS/username, peran, dan kata sandi tidak valid.");
  const pesan = "Terlalu banyak percobaan. Coba lagi 5 menit.";
  const alamat = batasi(`login:${req.socket.remoteAddress}`, 120, 300e3, pesan);
  const key = `akun:${id.toLowerCase()}`;
  const akun = batasi(key, 10, 300e3, pesan);
  const [user] = await store.list("users", { username: id });
  const sandiCocok = await cocok(body.password, user?.password || sandiDummy);
  wajib(user && user.role === body.role && sandiCocok, "NIS/username atau kata sandi salah.", 401);
  return berurutan(async () => {
    const [terkini] = await store.list("users", { id: user.id });
    wajib(terkini?.password === user.password && terkini.username === id, "NIS/username atau kata sandi salah.", 401);
    await bukaSesi(terkini, res);
    alamat.n--;
    if (percobaan.get(key) === akun) {
      percobaan.delete(key);
    }
    return { user: publik(terkini) };
  });
});

// Registrasi mandiri khusus siswa. Untuk cloud, guru harus mengatur KODE_KELAS.
const registrasiBuka = () => !CLOUD || Boolean(env.KODE_KELAS);
route("GET", "/api/auth/config", null, async () => ({ buka: registrasiBuka(), butuhKode: Boolean(env.KODE_KELAS) }));
route("POST", "/api/auth/register", null, async ({ req, body, res }) => {
  wajib(registrasiBuka(), "Registrasi belum dibuka. Hubungi guru kelasmu.", 403);
  batasi(`daftar:${req.socket.remoteAddress}`, 60, 600e3, "Terlalu banyak pendaftaran. Coba lagi nanti.");
  if (env.KODE_KELAS) {
    wajib(typeof body.kode === "string" && body.kode.trim() === env.KODE_KELAS, "Kode kelas salah. Tanyakan ke gurumu.", 403);
  }
  const nama = teks(body.nama, 30, "Nama");
  wajib(nama.length >= 2, "Nama minimal 2 huruf.");
  const u = await bacaSiswa({ username: nama, nama, kelas: "", password: body.password }).catch((e) => {
    if (e.status === 409) {
      throw new Err(409, "Nama ini sudah dipakai. Tambahkan nama belakang atau inisial.");
    }
    throw e;
  });
  await store.save("users", [u]);
  await bukaSesi(u, res);
  return { user: publik(u) };
});
route("POST", "/api/auth/logout", null, async ({ req, res }) => {
  const token = tokenSesi(req);
  if (token) {
    await store.remove("sessions", { id: sidik(token) });
  }
  res.setHeader("Set-Cookie", cookie("", 0));
  return { ok: true };
});
route("GET", "/api/me", "any", async ({ user }) => ({ user: publik(user) }));
route("PUT", "/api/me", "siswa", async ({ user, body }) => {
  const u = { ...user };
  for (const field of ["nama", "hobi", "cita", "pelajaran"]) {
    if (body[field] !== undefined) {
      u[field] = teks(body[field], 80, field);
    }
  }
  wajib(u.nama, "Nama wajib diisi.");
  if (body.karakter !== undefined) {
    wajib(Number.isInteger(body.karakter) && body.karakter >= 0 && body.karakter < 8, "Karakter tidak valid.");
    u.karakter = body.karakter;
  }
  await store.save("users", [u]);
  return { user: publik(u) };
});
route("GET", "/api/levels", "siswa", async ({ user }) => ({ levels: rekapLevel(...await dataPermainan(user.id)) }));
route("GET", "/api/levels/:id/questions", "siswa", async ({ user, params }) => {
  const [soal, prog] = await dataPermainan(user.id);
  const level = rekapLevel(soal, prog).find((l) => l.level === bilangan(params[0]));
  wajib(level, "Level tidak ditemukan.", 404);
  wajib(level.terbuka, "Level ini masih terkunci.", 403);
  return { // kunci jawaban TIDAK dikirim ke browser
    questions: soal.filter((q) => q.level === level.level).sort(urutSoal).map((q) => ({
      id: q.id, nomor: q.nomor, topik: q.topik, model: q.model, cards: q.cards, slot: q.solutions[0].length,
      selesai: prog.some((p) => p.question_id === q.id && p.solved_at),
    })),
  };
});
route("POST", "/api/questions/:id/start", "siswa", async ({ user, params }) =>
  mulai(user, params[0]));
route("POST", "/api/questions/:id/answer", "siswa", async ({ user, params, body }) =>
  jawab(user, params[0], body));
route("GET", "/api/leaderboard", "any", async () => ({ ranking: await ranking() }));

route("GET", "/api/admin/students", "guru", async ({ url }) => {
  const cari = (url.searchParams.get("search") || "").toLowerCase();
  const r = await ranking();
  const users = await store.list("users", { role: "siswa" });
  return {
    students: users.filter((u) => `${u.nama} ${u.username} ${u.kelas}`.toLowerCase().includes(cari))
      .map((u) => ({ ...publik(u), ...r.find((x) => x.id === u.id) }))
      .sort((a, b) => r.findIndex((x) => x.id === a.id) - r.findIndex((x) => x.id === b.id)),
  };
});
route("POST", "/api/admin/students", "guru", async ({ body }) => {
  const u = await bacaSiswa(body);
  await store.save("users", [u]);
  return { user: publik(u) };
});
route("PUT", "/api/admin/students/:id", "guru", async ({ body, params }) => {
  const [lama] = await store.list("users", { id: params[0], role: "siswa" });
  wajib(lama, "Siswa tidak ditemukan.", 404);
  const u = await bacaSiswa(body, lama);
  await store.save("users", [u]);
  return { user: publik(u) };
});
route("DELETE", "/api/admin/students/:id", "guru", async ({ params }) => {
  const where = { id: params[0], role: "siswa" };
  wajib((await store.list("users", where)).length, "Siswa tidak ditemukan.", 404);
  await store.remove("users", where);
  return { ok: true };
});
route("GET", "/api/admin/questions", "guru", async () => {
  const [soal, prog] = await Promise.all([store.list("questions"), store.list("progress")]);
  return {
    questions: soal.sort(urutSoal).map((q) => ({ ...q, salah: prog.filter((p) => p.question_id === q.id).reduce((n, p) => n + p.wrong, 0) })),
  };
});
route("POST", "/api/admin/questions", "guru", async ({ body }) => {
  const q = { id: randomUUID(), ...await bacaSoal(body) };
  await store.save("questions", [q]);
  return { question: q };
});
route("PUT", "/api/admin/questions/:id", "guru", async ({ body, params }) => {
  const [lama] = await store.list("questions", { id: params[0] });
  wajib(lama, "Soal tidak ditemukan.", 404);
  const q = { id: lama.id, ...await bacaSoal(body, lama.id) };
  await store.save("questions", [q]);
  return { question: q };
});
route("DELETE", "/api/admin/questions/:id", "guru", async ({ params }) => {
  const where = { id: params[0] };
  wajib((await store.list("questions", where)).length, "Soal tidak ditemukan.", 404);
  await store.remove("questions", where);
  return { ok: true };
});

// ---------- server ----------
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg" };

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

export const server = http.createServer({ requestTimeout: 30_000 }, async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store");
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
        const user = r.role ? await penggunaSesi(req) : null;
        if (r.role) {
          wajib(user, "Silakan masuk dulu.", 401);
          wajib(r.role === "any" || user.role === r.role, "Tidak punya akses.", 403);
        }
        return r.fn({ req, res, url, user, body, params: r.re.exec(url.pathname).slice(1) });
      };
      const adaBody = req.method === "POST" || req.method === "PUT";
      const body = adaBody ? await bacaBody(req) : {};
      const out = mutasi && url.pathname !== "/api/auth/login"
        ? await berurutan(() => jalankan(body)) : await jalankan(body);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify(out));
    }
    // file website (hasil build React)
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); }
    catch { throw new Err(400, "Alamat tidak valid."); }
    wajib(!pathname.includes("\0"), "Alamat tidak valid.");
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      throw new Err(405, "Metode tidak diizinkan.");
    }
    let file = normalize(join(DIST, pathname));
    wajib(file === DIST || file.startsWith(DIST + sep), "Tidak ditemukan.", 404);
    if (!extname(file)) {
      file = join(DIST, "index.html");
    }
    const data = await readFile(file).catch((e) => {
      if (["ENOENT", "ENOTDIR", "EISDIR"].includes(e.code)) {
        throw new Err(404, "Tidak ditemukan.");
      }
      throw e;
    });
    res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch (error) {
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
    if (!res.destroyed) {
      res.writeHead(e instanceof Err ? e.status : 500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: e instanceof Err ? e.message : "Server bermasalah." }));
    }
  }
});

const sandiDummy = await hash(randomBytes(32).toString("hex"));
if (CLOUD) {
  await store.removeExpiredSessions(Date.now());
  bersihkanSesiPada = Date.now() + 3600e3;
}
await seed();
server.listen(port, () => console.log(`Monsakun berjalan di http://localhost:${server.address().port} | data: ${store.nama}`));
