// menyamakan hasil operasi dasar antara penyimpanan lokal dan cloud
import { readFile, writeFile, rename, mkdir, realpath } from "node:fs/promises";
import { unlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { STARTER_CHARACTER } from "./rewards.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { validasiDataLokal } from "./data-format.js";
import { levelStars } from "../shared/companions.js";
import { hitungStreak, MIN_SOAL_RANKING } from "./nilai.js";

export class StoreConflict extends Error {}
export class StoreUnavailable extends Error {}
export const mutationContext = new AsyncLocalStorage();

// memastikan permintaan masih boleh melakukan perubahan sebelum menulis data
function checkMutation() {
  if (mutationContext.getStore()?.destroyed) {
    throw new StoreUnavailable("Permintaan sudah terputus.");
  }
}

// merangkum jumlah soal aktif yang selesai beserta skor dan nilai dasar per level
function localLevels(active, allProgress) {
  // indeks percobaan selesai menurut identitas soal untuk dirangkum bersama soal aktif
  const solved = new Map(allProgress.filter((p) => p.solved_at).map((p) => [p.question_id, p]));
  const levels = new Map();
  for (const q of active) {
    const stats = levels.get(q.level) ?? { level: q.level, total: 0, done: 0, skor: 0, base: 0 };
    stats.total++;
    const p = solved.get(q.id);
    if (p) {
      stats.done++;
      stats.skor += p.score;
      stats.base += p.base;
    }
    levels.set(q.level, stats);
  }
  return levels;
}

// menyimpan level tertinggi yang sudah terbuka dan memulihkan akses lama saat dibutuhkan
function rememberLocalAccess(db, user, recover = false) {
  const active = db.questions.filter((q) => q.kelas === user.kelas && !q.archived);
  const progress = db.progress.filter((row) => row.student_id === user.id);
  const levels = [...localLevels(active, progress).values()].sort((a, b) => a.level - b.level);
  let unlocked = user.unlocked_level ?? 0;
  for (const level of levels) {
    unlocked = Math.max(unlocked, level.level);
    const completedBefore = recover && user.mascot_stars?.[level.level - 1] > 0;
    if (level.done !== level.total && !completedBefore) break;
  }
  // gunakan riwayat soal yang sudah dibuka untuk memulihkan akses setelah migrasi
  if (recover) {
    for (const row of progress) {
      if (row.started_at != null && [1, 2, 3, 4, 5].includes(row.snapshot?.level)
          && row.snapshot.kelas === user.kelas) {
        unlocked = Math.max(unlocked, row.snapshot.level);
      }
    }
  }
  user.unlocked_level = unlocked;
}

// mencatat akses siswa sekelas sebelum susunan bank soal berubah
function rememberClassAccess(db, kelas) {
  for (const user of db.users) {
    if (user.role === "siswa" && user.kelas === kelas) rememberLocalAccess(db, user);
  }
}

// mempertahankan jumlah bintang terbaik untuk setiap level
function creditLocalStars(db, user) {
  const active = db.questions.filter((q) => q.kelas === user.kelas && !q.archived);
  const progress = db.progress.filter((row) => row.student_id === user.id);
  user.mascot_stars ??= [0, 0, 0, 0, 0];
  for (const level of localLevels(active, progress).values()) {
    const i = level.level - 1;
    user.mascot_stars[i] = Math.max(user.mascot_stars[i], levelStars(level));
  }
}

// menjalankan operasi penyimpanan melalui rest dan fungsi postgres di supabase
function cloudStore(url, key) {
  const root = `${url.replace(/\/$/, "")}/rest/v1/`;
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }

  // membatasi waktu permintaan supabase dan membedakan benturan data dari kegagalan layanan
  const call = async (path, options = {}) => {
    checkMutation();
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
      try { code = JSON.parse(body)?.code; } catch { /* respons tidak dapat dibaca sebagai json */ }
      if (code === "23505" || code === "23503") {
        throw new StoreConflict(code);
      }
      const hint = res.status === 401 ? " Periksa secret key dan Project URL dari proyek yang sama."
        : code === "PGRST202" || code === "42501" ? " Periksa skema dan izin dari supabase.sql pada proyek ini."
        : "";
      throw new StoreUnavailable(`Supabase HTTP ${res.status}${code ? ` (${code})` : ""}${hint}`);
    }
    try { return body ? JSON.parse(body) : null; }
    catch { throw new StoreUnavailable("Respons Supabase bukan JSON."); }
  };
  const query = (where) => new URLSearchParams(Object.entries(where).map(([field, value]) => [field, `eq.${value}`]));
  async function update(table, where, changes) {
    const rows = await call(`${table}?${query(where)}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(changes),
    });
    if (!Array.isArray(rows)) {
      throw new StoreUnavailable("Respons pembaruan Supabase tidak valid.");
    }
    return rows[0] ?? null;
  }
  // kirim argumen json ke fungsi basis data yang dipanggil lewat rest
  const rpc = (name, args = {}) => call(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
  return {
    nama: "cloud (Supabase)",
    // memeriksa versi skema dan kesiapan fungsi basis data yang dibutuhkan
    async ready() {
      if (await rpc("monsakun_ready", { schema_version: 4 }) !== true) {
        throw new StoreUnavailable("Skema Supabase belum siap.");
      }
    },
    gameState: (user, level, questionId) => rpc("game_state", {
      class_name: user.kelas, student: user.id, target_level: level ?? null, target_question: questionId ?? null,
    }),
    studentStats: (kelas, options) => rpc("student_stats", {
      class_name: kelas, query_text: options.search ?? "", page_offset: options.offset,
      page_size: options.limit, self_id: options.studentId ?? null, public_board: options.publicBoard ?? false,
      minimum_solved: options.publicBoard ? 0 : MIN_SOAL_RANKING,
    }),
    questionStats: (kelas, level, offset, limit) => rpc("question_stats", {
      class_name: kelas, level_filter: level ?? null, page_offset: offset, page_size: limit,
    }),
    saveSurvey: (user, id, response) => rpc("save_survey", {
      student: user.id, expected_class: user.kelas, expected_password: user.password,
      expected_version: user.progress_version ?? null, checkpoint: id, response,
    }),
    async exists(table) {
      const rows = await call(`${table}?select=id&limit=1`);
      return rows.length > 0;
    },
    upgradeQuestionBank: (kelas, revisions, apply) => rpc("upgrade_question_bank", {
      class_name: kelas, revisions, apply_changes: apply,
    }),
    async seedQuestions(rows) {
      await call("questions", {
        method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify(rows),
      });
    },
    // mengambil data yang cocok dengan filter dan melanjutkan halaman hingga semua hasil terbaca
    async list(table, where = {}) {
      const params = query(where);
      params.set("select", "*");
      // urutkan identitas agar pengambilan data banyak baris dapat dilanjutkan dengan konsisten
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
    updateUser: (where, changes) => update("users", where, changes),
    updateQuestion: (where, changes) => update("questions", where, changes),
    // menyimpan akun siswa dan sesi awal sebagai satu perubahan
    async registerStudent(user, session) {
      await call("rpc/register_student", {
        method: "POST",
        body: JSON.stringify({ student_row: user, session_row: session }),
      });
    },
    async takeRateLimits(rules) {
      const result = await call("rpc/take_rate_limits", {
        method: "POST",
        body: JSON.stringify({ rules }),
      });
      if (!Number.isInteger(result?.retry_after) || !Number.isInteger(result?.count)) {
        throw new StoreUnavailable("Respons pembatas percobaan Supabase tidak valid.");
      }
      return result;
    },
    async removeExpiredRateLimits() {
      await call("rpc/prune_rate_limits", { method: "POST", body: "{}" });
    },
    // menyimpan progres jika revisi siswa masih cocok dengan keadaan sebelum penilaian
    async saveProgress(user, row, version) {
      const saved = await call("rpc/save_progress", {
        method: "POST",
        body: JSON.stringify({
          expected_password: user.password,
          expected_version: user.progress_version ?? null,
          next_version: version,
          progress_row: row,
        }),
      });
      if (typeof saved !== "boolean") {
        throw new StoreUnavailable("Respons penyimpanan progres Supabase tidak valid.");
      }
      return saved;
    },
    async remove(table, where) {
      const params = query(where);
      params.set("select", "id");
      const rows = await call(`${table}?${params}`, {
        method: "DELETE", headers: { Prefer: "return=representation" },
      });
      return rows.length > 0;
    },
    async removeExpiredSessions(now) {
      await call(`sessions?expires_at=lte.${now}`, { method: "DELETE" });
    },
  };
}

// menyediakan operasi setara untuk mode lokal dengan satu berkas json
function fileStore(path) {
  let queue = Promise.resolve();
  let closing = false;
  let ownedLock;
  const removeLock = () => {
    if (ownedLock) {
      unlinkSync(ownedLock);
      ownedLock = undefined;
    }
  };
  // menunggu antrean penulisan tuntas sebelum melepas kunci berkas
  const release = async () => {
    if (!ownedLock) return;
    closing = true;
    await queue;
    removeLock();
    process.off("exit", removeLock);
  };
  // membuat kunci agar dua proses tidak menulis berkas data lokal yang sama
  const acquire = async () => {
    path = resolve(path);
    await mkdir(dirname(path), { recursive: true });
    path = await realpath(path).catch(async (error) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
      return join(await realpath(dirname(path)), basename(path));
    });
    // buat penanda kunci secara eksklusif agar proses kedua tidak mengambil berkas yang sama
    const lock = path + ".lock";
    try {
      await writeFile(lock, String(process.pid) + "\n", { flag: "wx", mode: 0o600 });
    }
    catch (error) {
      if (error.code === "EEXIST") {
        throw new Error(`Data lokal sedang dikunci: ${lock}`);
      }
      throw error;
    }
    ownedLock = lock;
    process.once("exit", removeLock);
  };
  // membaca data dan melengkapi atribut yang belum ada pada berkas lama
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
    validasiDataLokal(db);
    for (const user of db.users.filter((u) => u.role === "siswa")) {
      if (!user.reward_revision) {
        user.karakter = STARTER_CHARACTER;
        user.reward_revision = randomUUID();
      }
      user.mascot_revision ??= 0;
      user.survey_base ??= db.progress.filter((row) => row.student_id === user.id && row.solved_at).length;
      user.survey_answers ??= {};
      creditLocalStars(db, user);
      if (user.unlocked_level === undefined) rememberLocalAccess(db, user, true);
    }
    return db;
  };
  let loaded;
  const current = async () => (loaded ??= load());
  // mengantrekan perubahan dan mengganti berkas melalui salinan sementara setelah penulisan berhasil
  const change = (apply) => {
    if (closing) {
      return Promise.reject(new StoreUnavailable("Penyimpanan lokal sedang ditutup."));
    }
    const queuedAt = performance.now();
    const next = queue.then(async () => {
      checkMutation();
      if (performance.now() - queuedAt > 2_000) {
        throw new StoreUnavailable("Penyimpanan lokal sedang sibuk.");
      }
      // ubah salinan agar keadaan dalam memori belum berganti selama perubahan belum berhasil
      const updated = structuredClone(await current());
      const result = apply(updated);
      if (result === null || result === false) {
        return result;
      }
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path + ".tmp", JSON.stringify(updated), { mode: 0o600 });
      // ganti berkas utama setelah salinan utuh tersedia lalu jadikan hasilnya data aktif
      await rename(path + ".tmp", path);
      loaded = Promise.resolve(updated);
      return result;
    });
    queue = next.catch(() => {});
    return next;
  };
  const match = (where) => (row) => Object.entries(where).every(([field, value]) => row[field] === value);
  // periksa identitas akun dan nomor soal sesuai aturan unik penyimpanan lokal
  function checkUnique(table, rows, row) {
    const duplicateUsername = table === "users" && row.username !== undefined
      && rows.some((other) => other.id !== row.id && other.username === row.username);
    const duplicateStudentName = table === "users" && row.role === "siswa"
      && rows.some((other) => other.id !== row.id && other.role === "siswa" && other.nama === row.nama);
    const duplicateNumber = table === "questions" && !row.archived && row.level !== undefined
      && rows.some((other) => other.id !== row.id && !other.archived && other.kelas === row.kelas
        && other.level === row.level && other.nomor === row.nomor);
    if (duplicateUsername || duplicateStudentName || duplicateNumber) {
      throw new StoreConflict("23505");
    }
  }
  function update(table, where, changes) {
    return change((db) => {
      const row = db[table].find(match(where));
      if (!row) {
        return null;
      }
      const updated = { ...row, ...changes };
      checkUnique(table, db[table], updated);
      const movesQuestion = table === "questions" && (updated.archived !== row.archived || updated.level !== row.level);
      // catat akses yang sudah diperoleh sebelum mengubah level atau status arsip soal
      if (movesQuestion) rememberClassAccess(db, row.kelas);
      Object.assign(row, changes);
      if (movesQuestion) {
        rememberClassAccess(db, row.kelas);
        for (const student of db.users.filter((u) => u.role === "siswa" && u.kelas === row.kelas)) creditLocalStars(db, student);
      }
      return structuredClone(row);
    });
  }
  const adapter = {
    nama: `file lokal (${path})`,
    // mencocokkan soal dengan versi bawaan dan melewati soal yang sudah diarsipkan atau disunting guru
    async upgradeQuestionBank(kelas, revisions, apply) {
      const report = (db) => revisions.map(({ previous, next }) => {
        const { id } = next;
        const question = db.questions.find((q) => q.kelas === kelas && q.id === id);
        if (!question) return { id, status: "missing" };
        if (question.archived) return { id, status: "archived" };
        const { kelas: _kelas, archived: _archived, ...content } = question;
        if (isDeepStrictEqual(content, next)) return { id, status: "current" };
        if (content.pilihan == null) delete content.pilihan;
        if (content.umpan_balik == null) delete content.umpan_balik;
        if (!previous.some((version) => isDeepStrictEqual(content, version))) return { id, status: "edited" };
        if (apply) Object.assign(question, next);
        return { id, status: apply ? "updated" : "ready" };
      });
      // jalankan pratinjau tanpa memasuki antrean penulisan
      if (!apply) return report(await current());
      let rows;
      await change((db) => {
        rows = report(db);
        return rows.some(({ status }) => status === "updated");
      });
      return rows;
    },
    acquire,
    release,
    async exists(table) {
      return (await current())[table].length > 0;
    },
    // menghimpun soal aktif percobaan dan ringkasan level untuk satu siswa
    async gameState(user, level, questionId) {
      const db = await current();
      const active = db.questions.filter((q) => q.kelas === user.kelas && !q.archived);
      const selected = active.filter((q) => q.id === questionId || q.level === level);
      const ids = new Set(selected.map((q) => q.id));
      const allProgress = db.progress.filter((p) => p.student_id === user.id);
      const student = db.users.find((row) => row.id === user.id);
      const levels = localLevels(active, allProgress);
      return structuredClone({
        levels: [...levels.values()], questions: selected, streak: hitungStreak(allProgress),
        unlockedLevel: student?.unlocked_level ?? 0,
        solved: allProgress.filter((p) => p.solved_at).length,
        surveyBase: student?.survey_base, surveyAnswers: student?.survey_answers,
        progress: allProgress.filter((p) => p.question_id === questionId || ids.has(p.question_id)),
      });
    },
    // menghitung peringkat siswa dan data tabel sesuai pencarian dan halaman
    async studentStats(kelas, { search = "", offset, limit, publicBoard, studentId }) {
      const db = await current();
      const students = db.users.filter((u) => u.role === "siswa" && (publicBoard || u.kelas === kelas));
      const totals = new Map(students.map((u) => [u.id, { selesai: 0, skor: 0, salah: 0 }]));
      for (const p of db.progress) {
        const total = totals.get(p.student_id);
        if (total) {
          total.selesai += Number(Boolean(p.solved_at));
          total.skor += p.score;
          total.salah += p.wrong;
        }
      }
      const ranked = students.map(({ id, nama, karakter, kelas }) => {
        const { selesai, skor, salah } = totals.get(id);
        return { id, nama, karakter, kelas, selesai, skor, salah,
          rata: selesai ? Math.round((skor / selesai) * 10) / 10 : 0, layak: Boolean(publicBoard) || selesai >= MIN_SOAL_RANKING };
      }).sort((a, b) => b.layak - a.layak || (a.layak ? b.rata - a.rata : 0) || b.selesai - a.selesai
        || b.rata - a.rata || a.salah - b.salah || a.nama.localeCompare(b.nama) || a.id.localeCompare(b.id))
        .map((r, i) => ({ ...r, peringkat: r.layak ? i + 1 : null }));
      const filtered = ranked.filter((r) => publicBoard
        || r.nama.toLowerCase().includes(search));
      return {
        rows: filtered.slice(offset, offset + limit), more: filtered.length > offset + limit,
        me: ranked.find((r) => r.id === studentId) ?? null,
      };
    },
    // menghitung statistik percobaan soal yang ditampilkan kepada guru
    async questionStats(kelas, level, offset, limit) {
      const db = await current();
      const rows = db.questions.filter((q) => q.kelas === kelas && !q.archived && (!level || q.level === level))
        .sort((a, b) => a.level - b.level || a.nomor - b.nomor);
      const page = rows.slice(offset, offset + limit);
      const counts = new Map(page.map((q) => [q.id, 0]));
      const students = new Set(db.users.filter((u) => u.role === "siswa" && u.kelas === kelas).map((u) => u.id));
      for (const p of db.progress) {
        if (counts.has(p.question_id) && students.has(p.student_id)) {
          counts.set(p.question_id, counts.get(p.question_id) + p.wrong);
        }
      }
      const nextNumber = level ? (rows.at(-1)?.nomor ?? 0) + 1 : null;
      return { rows: structuredClone(page.map((q) => ({ ...q, salah: counts.get(q.id) }))),
        more: rows.length > offset + limit, nextNumber: nextNumber <= 2147483647 ? nextNumber : null };
    },
    // mengambil data yang cocok dengan filter dan melanjutkan halaman hingga semua hasil terbaca
    async list(table, where = {}) {
      return structuredClone((await current())[table].filter(match(where)));
    },
    async save(table, rows) {
      await change((db) => {
        const classes = new Set(table === "questions" ? rows.map((row) => row.kelas) : []);
        for (const kelas of classes) rememberClassAccess(db, kelas);
        for (const row of rows) {
          if (table === "users" && row.role === "siswa") row.mascot_revision ??= 0;
          checkUnique(table, db[table], row);
          const index = db[table].findIndex((existing) => existing.id === row.id);
          if (index < 0) {
            db[table].push(table === "users" && row.role === "siswa" ? { survey_base: 0, survey_answers: {}, ...row } : row);
          }
          else {
            db[table][index] = row;
          }
        }
        for (const kelas of classes) rememberClassAccess(db, kelas);
      });
    },
    updateUser: (where, changes) => update("users", where, changes),
    updateQuestion: (where, changes) => update("questions", where, changes),
    // menyimpan akun siswa dan sesi awal sebagai satu perubahan
    async registerStudent(user, session) {
      await change((db) => {
        checkUnique("users", db.users, user);
        if (db.users.some(match({ id: user.id })) || db.sessions.some(match({ id: session.id }))) {
          throw new StoreConflict("23505");
        }
        db.users.push({ ...user, mascot_revision: 0, survey_base: 0, survey_answers: {} });
        db.sessions.push({ ...session, user_id: user.id });
      });
    },
    // menyimpan pilihan survei pada akun siswa dengan pemeriksaan versi
    async saveSurvey(user, id, response) {
      return change((db) => {
        const student = db.users.find(match({ id: user.id, role: "siswa", kelas: user.kelas, password: user.password }));
        if (!student || (student.progress_version ?? null) !== (user.progress_version ?? null)
            || Object.hasOwn(student.survey_answers ?? {}, id)) {
          return false;
        }
        student.survey_answers = { ...student.survey_answers, [id]: response };
        return true;
      });
    },
    // menyimpan progres jika revisi siswa masih cocok dengan keadaan sebelum penilaian
    async saveProgress(user, row, version) {
      return change((db) => {
        const current = db.users.find(match({ id: user.id, role: "siswa", kelas: user.kelas, password: user.password }));
        const question = db.questions.find(match({ id: row.question_id }));
        if (!current || (current.progress_version ?? null) !== (user.progress_version ?? null)
            || !question || question.kelas !== current.kelas) {
          return false;
        }
        const index = db.progress.findIndex(match({ student_id: user.id, question_id: row.question_id }));
        if (index < 0) {
          // tolak percobaan baru jika soal sudah diarsipkan atau isinya berubah saat permintaan diproses
          if (question.archived || !isDeepStrictEqual(question, row.snapshot)) {
            return false;
          }
          db.progress.push(row);
        }
        else {
          // pertahankan salinan soal yang sudah tercatat saat melanjutkan percobaan
          if (!isDeepStrictEqual(db.progress[index].snapshot, row.snapshot)) {
            return false;
          }
          db.progress[index] = { ...row, id: db.progress[index].id };
        }
        // perbarui pencapaian akun setelah hasil selesai diterapkan ke data lokal
        if (row.solved_at) {
          creditLocalStars(db, current);
          rememberLocalAccess(db, current);
        }
        current.progress_version = version;
        return true;
      });
    },
    async remove(table, where) {
      return change((db) => {
        const deleted = new Set(db[table].filter(match(where)).map((row) => row.id));
        if (!deleted.size) {
          return false;
        }
        if (table === "questions" && db.progress.some((row) => deleted.has(row.question_id))) {
          throw new StoreConflict("23503");
        }
        db[table] = db[table].filter((row) => !deleted.has(row.id));
        // bersihkan data turunan ketika akun dihapus
        if (table === "users") {
          db.progress = db.progress.filter((row) => !deleted.has(row.student_id));
          db.sessions = db.sessions.filter((row) => !deleted.has(row.user_id));
        }
        return true;
      });
    },
    async removeExpiredSessions(now) {
      await change((db) => {
        const active = db.sessions.filter((row) => row.expires_at > now);
        if (active.length === db.sessions.length) return false;
        db.sessions = active;
      });
    },
  };
  adapter.seedQuestions = (rows) => adapter.save("questions", rows);
  return adapter;
}

// memilih penyimpanan supabase atau berkas lokal berdasarkan konfigurasi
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
    if (url.pathname.replace(/\/$/, "").endsWith("/rest/v1")) {
      throw new Error("Gunakan Project URL Supabase tanpa path seperti /rest/v1.");
    }
    if (env.SUPABASE_SERVICE_KEY.startsWith("sb_publishable_")) {
      throw new Error("SUPABASE_SERVICE_KEY memerlukan secret key server (sb_secret_...).");
    }
    return cloudStore(url.href, env.SUPABASE_SERVICE_KEY);
  }
  return fileStore(env.DATA_FILE || "data/db-v3.json");
}
