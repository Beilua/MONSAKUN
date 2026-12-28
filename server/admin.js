// mendaftarkan operasi ruang guru dengan cakupan siswa soal dan survei pada kelas pengguna
import { randomUUID } from "node:crypto";
import { bacaSiswa, publik } from "./accounts.js";
import { surveyQuestion } from "./surveys.js";
import { aturanIsianValid } from "./nilai.js";
import { bilangan, halaman, teks, wajib } from "./request.js";

export function adminRoutes(route, store) {
  // memeriksa kartu susunan dan jawaban sebelum membentuk data soal untuk kelas guru
  async function bacaSoal(body, kelas, id) {
    const level = bilangan(body.level), nomor = bilangan(body.nomor);
    wajib(Number.isInteger(level) && level >= 1 && level <= 5, "Level harus 1 sampai 5.");
    wajib(Number.isInteger(nomor) && nomor >= 1 && nomor <= 2147483647, "Nomor soal tidak valid.");
    const model = teks(body.model, 220, "Misi"), jawaban = teks(body.jawaban, 80, "Jawaban");
    wajib(model && jawaban, "Misi dan jawaban wajib diisi.");
    let pilihan = null;
    // periksa bahwa soal pilihan ganda punya tiga opsi berbeda dan jawaban termasuk salah satunya
    if (body.pilihan != null) {
      wajib(Array.isArray(body.pilihan) && body.pilihan.length === 3, "Isi tepat tiga pilihan jawaban.");
      pilihan = body.pilihan.map((value) => teks(value, 60, "Pilihan jawaban"));
      wajib(pilihan.every(Boolean) && new Set(pilihan).size === 3, "Isi tiga pilihan jawaban yang berbeda.");
      wajib(pilihan.includes(jawaban), "Pilih jawaban benar dari tiga pilihan.");
    }
    // simpan satu jawaban pada pilihan ganda atau gunakan daftar aturan dari editor isian
    const allowed = pilihan ? [jawaban] : body.terima;
    wajib(Array.isArray(allowed) && allowed.length, "Isi minimal satu jawaban yang diterima.");
    const terima = allowed.map((value) => teks(value, 60, "Isian yang diterima"));
    wajib(terima.every(aturanIsianValid), "Isian yang diterima tidak valid.");
    wajib(Array.isArray(body.cards) && body.cards.length >= 3, "Minimal 3 kartu.");
    const cards = body.cards.map((value) => teks(value, 220, "Kartu"));
    wajib(cards.every(Boolean) && new Set(cards).size === cards.length, "Kartu tidak boleh kosong atau kembar.");
    // pastikan setiap susunan memakai indeks kartu yang sah dan memiliki jumlah slot yang sama
    const solutions = body.solutions;
    wajib(Array.isArray(solutions) && solutions.length && solutions.every((s) =>
      Array.isArray(s) && s.length >= 2 && s.length === solutions[0].length && new Set(s).size === s.length
      && s.every((i) => Number.isInteger(i) && i >= 0 && i < cards.length)), "Kunci susunan tidak valid.");
    // nomor digunakan sekali untuk setiap kombinasi kelas dan level aktif
    const sama = await store.list("questions", { kelas, archived: false, level, nomor });
    wajib(sama.every((q) => q.id === id), "Nomor soal sudah dipakai di level ini.", 409);
    return {
      level, nomor, topik: teks(body.topik ?? "", 80, "Topik"), model, jawaban, terima, cards, solutions,
      ...("pilihan" in body ? { pilihan } : {}),
      ...("umpan_balik" in body ? { umpan_balik: teks(body.umpan_balik ?? "", 500, "Umpan balik") || null } : {}),
    };
  }

  // menghitung jawaban di kelas guru untuk setiap opsi survei
  route("GET", "/api/admin/surveys", "guru", async ({ user }) => {
    const students = await store.list("users", { role: "siswa", kelas: user.kelas });
    // kelompokkan jawaban survei menurut identitas pertanyaan sebelum menghitung suara tiap opsi
    const results = new Map();
    for (const student of students) {
      for (const [id, response] of Object.entries(student.survey_answers ?? {})) {
        const survey = surveyQuestion(id);
        const answer = response?.answer;
        if (!survey || !Number.isInteger(answer) || !survey.options[answer]) continue;
        if (!results.has(id)) results.set(id, { ...survey, counts: survey.options.map(() => 0) });
        results.get(id).counts[answer]++;
      }
    }
    return { surveys: [...results.values()].sort((a, b) =>
      a.id.localeCompare(b.id, "id", { numeric: true })) };
  });
  // menampilkan daftar siswa dan ringkasan hasil dengan pencarian serta paginasi
  route("GET", "/api/admin/students", "guru", async ({ user, url }) => {
    const search = teks(url.searchParams.get("search") || "", 80, "Pencarian").toLowerCase();
    const { rows, more } = await store.studentStats(user.kelas, { ...halaman(url), search });
    return { students: rows, more };
  });
  // membuat akun siswa pada kelas guru yang sedang masuk
  route("POST", "/api/admin/students", "guru", async ({ user, body }) => {
    const u = await bacaSiswa(store, body, user.kelas);
    await store.save("users", [u]);
    return { user: publik(u) };
  });
  // mengubah siswa setelah memastikan akun itu berada di kelas guru
  route("PUT", "/api/admin/students/:id", "guru", async ({ user, body, params }) => {
    const where = { id: params[0], role: "siswa", kelas: user.kelas };
    const [lama] = await store.list("users", where);
    wajib(lama, "Siswa tidak ditemukan.", 404);
    const changes = await bacaSiswa(store, body, user.kelas, lama);
    const u = await store.updateUser(where, changes);
    wajib(u, "Siswa tidak ditemukan.", 404);
    return { user: publik(u) };
  });
  // menghapus akun siswa yang dikelola oleh guru
  route("DELETE", "/api/admin/students/:id", "guru", async ({ user, params }) => {
    const where = { id: params[0], role: "siswa", kelas: user.kelas };
    wajib(await store.remove("users", where), "Siswa tidak ditemukan.", 404);
    return { ok: true };
  });
  // mengambil halaman bank soal dan menyediakan nomor berikutnya untuk editor
  route("GET", "/api/admin/questions", "guru", async ({ user, url }) => {
    const level = url.searchParams.has("level") ? bilangan(url.searchParams.get("level")) : null;
    wajib(level === null || (Number.isInteger(level) && level >= 1 && level <= 5), "Level tidak valid.");
    const { offset, limit } = halaman(url);
    const { rows, more, nextNumber } = await store.questionStats(user.kelas, level, offset, limit);
    return { questions: rows, more, nextNumber };
  });
  // memvalidasi dan menerbitkan soal baru untuk kelas guru
  route("POST", "/api/admin/questions", "guru", async ({ user, body }) => {
    const q = { id: randomUUID(), kelas: user.kelas, archived: false, ...await bacaSoal(body, user.kelas) };
    await store.save("questions", [q]);
    return { question: q };
  });
  // memperbarui soal aktif dengan memeriksa kelas dan benturan nomor
  route("PUT", "/api/admin/questions/:id", "guru", async ({ user, body, params }) => {
    const where = { id: params[0], kelas: user.kelas, archived: false };
    const changes = await bacaSoal(body, user.kelas, params[0]);
    // tangani perubahan dari pemanggil lama yang belum mengirim jenis jawaban
    if (!("pilihan" in changes)) {
      const [previous] = await store.list("questions", where);
      if (previous?.pilihan && (previous.jawaban !== changes.jawaban || previous.model !== changes.model
          || JSON.stringify(previous.cards) !== JSON.stringify(changes.cards))) {
        changes.pilihan = null;
        if (!("umpan_balik" in changes)) changes.umpan_balik = null;
      }
    }
    const q = await store.updateQuestion(where, changes);
    wajib(q, "Soal tidak ditemukan.", 404);
    return { question: q };
  });
  // mengarsipkan soal agar keluar dari bank aktif dengan tetap menyimpan riwayatnya
  route("DELETE", "/api/admin/questions/:id", "guru", async ({ user, params }) => {
    const where = { id: params[0], kelas: user.kelas, archived: false };
    wajib(await store.updateQuestion(where, { archived: true }), "Soal tidak ditemukan.", 404);
    return { ok: true };
  });
}
