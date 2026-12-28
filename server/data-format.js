// memeriksa struktur soal dan menyiapkan migrasi data lama ketika penyimpanan lokal dibuka
import { createHash } from "node:crypto";
import { aturanIsianValid } from "./nilai.js";

export const KELAS_LAMA = "4A";
const teksAda = (value) => typeof value === "string" && value.trim().length > 0;
const bulat = (value, min, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && value >= min && value <= max;
const kelasValid = (value) => teksAda(value) && value === value.trim() && value.length <= 10 && !value.includes("\0");
// membuat identitas tetap untuk salinan soal lama pada kelas tambahan
export const legacyCopyId = (kelas, id) => "legacy-" + createHash("sha256")
  .update(`${[...kelas].length}:${kelas}${id}`).digest("hex");

// memeriksa struktur kartu solusi dan bentuk jawaban sebelum soal digunakan
export function formatSoalValid(q) {
  return Boolean(q && bulat(q.level, 1, 5) && bulat(q.nomor, 1, 2147483647)
    && teksAda(q.model) && teksAda(q.jawaban)
    && Array.isArray(q.terima) && q.terima.length && q.terima.every((a) => teksAda(a) && aturanIsianValid(a))
    && (q.pilihan == null || (Array.isArray(q.pilihan) && q.pilihan.length === 3
      && q.pilihan.every(teksAda) && new Set(q.pilihan).size === 3 && q.pilihan.includes(q.jawaban)))
    && (q.umpan_balik == null || teksAda(q.umpan_balik))
    && Array.isArray(q.cards) && q.cards.length >= 3 && q.cards.every(teksAda) && new Set(q.cards).size === q.cards.length
    && Array.isArray(q.solutions) && q.solutions.length && q.solutions.every((s) =>
      Array.isArray(s) && s.length >= 2 && s.length === q.solutions[0].length
      && new Set(s).size === s.length && s.every((i) => bulat(i, 0, q.cards.length - 1))));
}

// memigrasikan data lama dan memeriksa hubungan antar akun soal serta percobaan
export function validasiDataLokal(db) {
  const users = new Map();
  const questions = new Map();
  const usernames = new Set();
  const activeSlots = new Set();
  const legacyQuestions = new Set();
  for (const user of db.users) {
    if (!teksAda(user?.id) || !["guru", "siswa"].includes(user.role) || !teksAda(user.username)
        || !teksAda(user.nama) || typeof user.password !== "string" || !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(user.password)
        || !bulat(user.karakter ?? 1, 0, 7) || users.has(user.id) || usernames.has(user.username)
        || (user.kelas != null && typeof user.kelas !== "string")) {
      throw new Error(`Akun lama tidak valid: ${user?.id ?? "tanpa ID"}`);
    }
    user.kelas = user.kelas?.trim() || KELAS_LAMA;
    if (!kelasValid(user.kelas)) throw new Error(`Kelas akun lama tidak valid: ${user.id}`);
    for (const field of ["hobi", "cita", "pelajaran"]) {
      user[field] ??= "";
      if (typeof user[field] !== "string") throw new Error(`Profil lama tidak valid: ${user.id}`);
    }
    user.karakter ??= 1;
    users.set(user.id, user);
    usernames.add(user.username);
  }
  const otherClasses = new Set([...users.values()].map((user) => user.kelas));
  otherClasses.delete(KELAS_LAMA);
  for (const question of [...db.questions]) {
    if (!teksAda(question?.id) || questions.has(question.id) || !formatSoalValid(question)) {
      throw new Error(`Soal lama tidak valid: ${question?.id ?? "tanpa ID"}`);
    }
    if (question.kelas == null) legacyQuestions.add(question.id);
    question.kelas ??= KELAS_LAMA;
    question.archived ??= false;
    const slot = JSON.stringify([question.kelas, question.level, question.nomor]);
    if (!kelasValid(question.kelas) || typeof question.archived !== "boolean" || (!question.archived && activeSlots.has(slot))) {
      throw new Error(`Kelas atau nomor soal lama tidak valid: ${question.id}`);
    }
    if (!question.archived) activeSlots.add(slot);
    questions.set(question.id, question);
  }
  for (const id of legacyQuestions) {
    const original = questions.get(id);
    for (const kelas of otherClasses) {
      const copy = { ...original, kelas, id: legacyCopyId(kelas, id) };
      const slot = JSON.stringify([kelas, copy.level, copy.nomor]);
      if (questions.has(copy.id) || (!copy.archived && activeSlots.has(slot))) {
        throw new Error(`Salinan soal lama bertentangan: ${id} (${kelas})`);
      }
      if (!copy.archived) activeSlots.add(slot);
      questions.set(copy.id, copy);
      db.questions.push(copy);
    }
  }
  const progressIds = new Set();
  const progressPairs = new Set();
  for (const p of db.progress) {
    const student = users.get(p?.student_id);
    if (student && student.kelas !== KELAS_LAMA && legacyQuestions.has(p.question_id)) {
      p.question_id = legacyCopyId(student.kelas, p.question_id);
    }
    const question = questions.get(p?.question_id);
    const pair = JSON.stringify([p?.student_id, p?.question_id]);
    if (!teksAda(p?.id) || progressIds.has(p.id) || progressPairs.has(pair)
        || !question || student?.role !== "siswa" || !bulat(p.wrong, 0)
        || !bulat(p.score, 0) || !bulat(p.base, 0, 100) || typeof p.arranged !== "boolean"
        || !Array.isArray(p.susunan) || !p.susunan.every((i) => bulat(i, 0))
        || (p.started_at != null && !bulat(p.started_at, 1))
        || (p.solved_at != null && (!bulat(p.solved_at, 1) || !p.started_at || p.solved_at < p.started_at))) {
      throw new Error(`Progres lama tidak valid: ${p?.id ?? "tanpa ID"}`);
    }
    p.snapshot ??= structuredClone(question);
    if (!formatSoalValid(p.snapshot) || p.snapshot.id !== question.id || p.snapshot.kelas !== question.kelas) {
      throw new Error(`Versi soal pada progres tidak valid: ${p.id}`);
    }
    progressIds.add(p.id);
    progressPairs.add(pair);
  }
  db.sessions = db.sessions.filter((session) => session
    && typeof session.id === "string" && /^[a-f0-9]{64}$/.test(session.id)
    && typeof session.credential === "string" && /^[a-f0-9]{64}$/.test(session.credential)
    && bulat(session.expires_at, 1) && users.has(session.user_id));
}
