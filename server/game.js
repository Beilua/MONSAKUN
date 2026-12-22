import { PETS, levelStars, companionState } from "../shared/companions.js";
import { randomUUID } from "node:crypto";
import { hitungPoin, isianBenar, SYARAT_STREAK } from "./nilai.js";
import { checkSurvey, surveyStatus } from "./surveys.js";
import { Err, bilangan, halaman, teks, wajib } from "./request.js";

const urutSoal = (a, b) => a.level - b.level || a.nomor - b.nomor;

class ProgressChanged extends Error {}

export function gameRoutes(route, store) {
  async function simpanProgres(user, progress) {
    if (!await store.saveProgress(user, progress, randomUUID())) {
      throw new ProgressChanged();
    }
  }

  async function ubahProgres(user, operation) {
    let current = user;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await operation(current);
      }
      catch (error) {
        if (!(error instanceof ProgressChanged)) {
          throw error;
        }
        [current] = await store.list("users", { id: user.id, role: "siswa" });
        wajib(current?.password === user.password && current.kelas === user.kelas, "Silakan masuk dulu.", 401);
      }
    }
    throw new Err(409, "Progres berubah. Coba lagi.");
  }

  function rekapLevel(levels, unlockedLevel = 0) {
    let terbuka = true;
    return levels.sort((a, b) => a.level - b.level).map(({ base, ...level }) => {
      const complete = level.done === level.total;
      const result = { ...level, terbuka: terbuka || level.level <= unlockedLevel, bintang: levelStars({ ...level, base }) };
      terbuka = terbuka && complete;
      return result;
    });
  }

  function soalPublik(q, selesai) {
    return { id: q.id, nomor: q.nomor, topik: q.topik, model: q.model, cards: q.cards,
      slot: q.solutions[0].length, selesai: Boolean(selesai), pilihan: q.pilihan,
      umpan_balik: selesai ? q.umpan_balik : undefined };
  }

  async function ambilSoal(user, questionId) {
    const state = await store.gameState(user, null, questionId);
    const { levels, questions, progress, streak } = state;
    const live = questions[0];
    const previous = progress.find((row) => row.question_id === questionId);
    const q = previous?.snapshot ?? live;
    wajib(q && q.kelas === user.kelas, "Soal tidak ditemukan.", 404);
    if (!previous?.solved_at) checkSurvey(state);
    if (!previous && live) {
      const level = rekapLevel(levels, state.unlockedLevel).find((l) => l.level === live.level);
      wajib(level?.terbuka, "Level ini masih terkunci.", 403);
    }
    const p = previous ?? {
      id: `${user.id}_${q.id}`, student_id: user.id, question_id: q.id, wrong: 0, score: 0, base: 0,
      arranged: false, susunan: [], started_at: null, solved_at: null, snapshot: q,
    };
    const perluSusunUlang = p.arranged && !p.solved_at && !susunanTepat(q, p.susunan);
    if (perluSusunUlang) Object.assign(p, { arranged: false, susunan: [] });
    return { q, p, perluSusunUlang, streak };
  }

  // Dipanggil saat siswa bertemu goblin. Waktu mulai hanya dicatat sekali.
  async function mulai(user, questionId) {
    const { q, p, perluSusunUlang, streak } = await ambilSoal(user, questionId);
    if ((!p.started_at && !p.solved_at) || perluSusunUlang) {
      p.started_at ??= Date.now();
      await simpanProgres(user, p);
    }
    return {
      selesai: Boolean(p.solved_at), tersusun: p.arranged, susunan: p.susunan, salah: p.wrong, streak,
      streakAktif: streak >= SYARAT_STREAK,
      detik: p.started_at ? Math.floor((Date.now() - p.started_at) / 1000) : 0,
      hasil: p.solved_at ? q.jawaban : null, question: soalPublik(q, p.solved_at),
    };
  }

  const susunanTepat = (q, susunan) => q.solutions.some((solusi) => solusi.join() === susunan.join());
  const pesanSusunanTepat = "Susunan tepat! Sekarang isi bagian yang kosong.";

  // Dua tahap: (1) cek susunan kartu, (2) cek isian __. Salah di tahap mana pun dihitung.
  async function jawab(user, questionId, body) {
    const { q, p, streak } = await ambilSoal(user, questionId);
    if (p.solved_at) return { benar: true, selesai: true, tersusun: true, poin: 0, salah: p.wrong, hasil: q.jawaban, pesan: "Soal ini sudah selesai.",
      survey: surveyStatus(await store.gameState(user)).required };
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
      await simpanProgres(user, p);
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
    const tepat = q.pilihan ? isian === q.jawaban : isianBenar(isian, q.terima);
    if (!tepat) {
      p.wrong += 1;
      await simpanProgres(user, p);
      return { benar: false, tersusun: true, selesai: false, salah: p.wrong, pesan: "Isiannya belum tepat. Coba hitung lagi." };
    }
    const now = Date.now();
    const detik = Math.max(0, (now - p.started_at) / 1000);
    const rincian = hitungPoin({ salah: p.wrong, detik, streakSebelumnya: streak, level: q.level });
    Object.assign(p, { score: rincian.poin, base: rincian.dasar, solved_at: now });
    await simpanProgres(user, p);
    return {
      benar: true, tersusun: true, selesai: true, salah: p.wrong, ...rincian,
      streak: p.wrong ? 0 : streak + 1, hasil: q.jawaban, pesan: q.umpan_balik ?? "Tepat!",
      survey: surveyStatus(await store.gameState(user)).required,
    };
  }

  route("GET", "/api/levels", "siswa", async ({ user }) => {
    const state = await store.gameState(user);
    return { levels: rekapLevel(state.levels, state.unlockedLevel), companion: companionState(user), survey: surveyStatus(state) };
  });
  route("GET", "/api/surveys", "siswa", async ({ user }) => surveyStatus(await store.gameState(user)));
  route("POST", "/api/surveys/:id", "siswa", async ({ user, params, body }) =>
    ubahProgres(user, async (current) => {
      const state = await store.gameState(current);
      const id = params[0];
      const status = surveyStatus(state);
      if (Object.hasOwn(state.surveyAnswers ?? {}, id)) return status;
      const question = status.remaining.find((survey) => survey.id === id);
      wajib(question, "Survei ini belum tersedia.", 409);
      wajib(Number.isInteger(body.answer) && body.answer >= 0 && body.answer < question.options.length,
        "Pilih satu jawaban.");
      const response = { answer: body.answer };
      if (id === "final" && status.required?.id === id && state.solved % 5 === 0) {
        response.milestone = String(state.solved);
      }
      if (!await store.saveSurvey(current, id, response)) throw new ProgressChanged();
      return surveyStatus(await store.gameState(current));
    }));
  route("PUT", "/api/companion", "siswa", async ({ user, body }) => {
    wajib(PETS.some((pet) => pet.id === body.id) && Number.isSafeInteger(body.revision)
      && body.revision >= 0, "Pilihan teman tidak valid.");
    const state = companionState(user);
    if (state.id === body.id) return { companion: state };
    wajib(body.revision === state.revision, "Pilihan teman berubah. Periksa kembali.", 409);
    wajib(!state.id || state.switches > 0, "Dapatkan bintang baru untuk mengganti teman.", 409);
    const saved = await store.updateUser(
      { id: user.id, role: "siswa", mascot_revision: state.revision },
      { mascot: body.id, mascot_revision: state.revision + 1 },
    );
    if (saved) return { companion: companionState(saved) };
    const [latest] = await store.list("users", { id: user.id, role: "siswa" });
    wajib(latest?.mascot === body.id, "Pilihan teman berubah. Periksa kembali.", 409);
    return { companion: companionState(latest) };
  });
  route("GET", "/api/levels/:id/questions", "siswa", async ({ user, params }) => {
    const requested = bilangan(params[0]);
    wajib(Number.isInteger(requested) && requested >= 1 && requested <= 5, "Level tidak ditemukan.", 404);
    const state = await store.gameState(user, requested);
    const { levels, questions, progress } = state;
    const level = rekapLevel(levels, state.unlockedLevel).find((l) => l.level === requested);
    wajib(level, "Level tidak ditemukan.", 404);
    wajib(level.terbuka, "Level ini masih terkunci.", 403);
    const recent = new Map(progress.map((p) => [p.question_id, p]));
    return { survey: surveyStatus(state).required, questions: questions.sort(urutSoal).map((q) => {
      const p = recent.get(q.id);
      return soalPublik(p?.snapshot ?? q, p?.solved_at);
    }) };
  });
  route("POST", "/api/questions/:id/start", "siswa", async ({ user, params }) =>
    ubahProgres(user, (current) => mulai(current, params[0])));
  route("POST", "/api/questions/:id/answer", "siswa", async ({ user, params, body }) =>
    ubahProgres(user, (current) => jawab(current, params[0], body)));

  route("GET", "/api/leaderboard", "any", async ({ user, url }) => {
    const { rows, more, me } = await store.studentStats(user.kelas, {
      ...halaman(url), publicBoard: true, studentId: user.id,
    });
    return {
      ranking: rows.map(({ nama, karakter, peringkat, rata, layak, id }) => ({
        nama, karakter, peringkat, rata, layak, saya: id === user.id,
      })),
      me: me ? { peringkat: me.peringkat, selesai: me.selesai, skor: me.skor, rata: me.rata } : null,
      more,
    };
  });
}
