// menentukan survei yang tersedia dan kapan jawaban survei diperlukan untuk melanjutkan permainan
import { Err } from "./request.js";

const enjoyment = ["Sama sekali tidak seru", "Kurang seru", "Biasa saja", "Seru", "Seru sekali"];
const ease = ["Sangat sulit", "Agak sulit", "Biasa saja", "Mudah", "Sangat mudah"];
const help = ["Tidak membantu", "Sedikit membantu", "Cukup membantu", "Sangat membantu", "Aku belum menggunakannya"];
const improvements = ["Petunjuk cara bermain", "Cara menyusun kartu", "Petunjuk saat salah", "Tingkat kesulitan soal", "Tampilan permainan", "Sudah pas buatku"];
const questions = {
  early: ["Apa yang paling bikin kamu sulit lanjut?", ["Aku belum sempat bermain", "Aku bingung cara mulai", "Aku kesulitan menyusun kartu", "Hitungannya terasa sulit", "Ada masalah dengan tampilan atau tombol", "Aku masih ingin mencoba"]],
  5: ["Seberapa seru bermain MonHeroes sejauh ini?", enjoyment],
  10: ["Seberapa mudah kamu tahu apa yang perlu dilakukan di setiap soal?", ease],
  15: ["Seberapa mudah kamu menaruh kartu sesuai urutan yang kamu inginkan?", ease],
  20: ["Seberapa membantu pesan yang muncul saat jawabanmu belum tepat?", help],
  25: ["Seberapa membantu petunjuk temanmu saat kamu bingung?", help],
  30: ["Seberapa mudah kamu menemukan pecahan untuk mengisi bagian kosong?", ease],
  35: ["Saat soalnya makin menantang, seberapa seru bermain MonHeroes?", enjoyment],
  40: ["Bagaimana tingkat kesulitan soal di ruangan yang baru kamu lewati?", ["Terlalu mudah", "Agak mudah", "Pas", "Agak sulit", "Terlalu sulit"]],
  45: ["Saat memilih kartu, seberapa mudah mengenali kartu pengecoh?", ease],
  final: ["Kalau satu hal bisa diperbaiki, apa yang kamu pilih?", improvements],
};
const milestonePattern = /^[1-9]\d*$/;

// mengambil isi pertanyaan dan pilihan untuk identitas survei tertentu
export function surveyQuestion(id) {
  const checkpoint = milestonePattern.test(id) ? Number(id) : null;
  const entry = Object.hasOwn(questions, id) ? questions[id]
    : checkpoint && Number.isSafeInteger(checkpoint) && checkpoint % 5 === 0
      ? questions[35] : null;
  if (!entry) return null;
  const [question, options] = entry;
  return { id, question, options };
}

// menentukan survei wajib dan survei yang masih bisa dijawab lebih awal
export function surveyStatus(state) {
  const { solved = 0, surveyBase = 0, surveyAnswers = {}, levels } = state;
  const hasFinalLevel = levels.some((level) => level.level === 5);
  // anggap petualangan tuntas jika level lima tersedia dan semua soal aktif selesai
  const complete = hasFinalLevel && levels.every((level) => level.done === level.total);
  const newest = solved >= 5 && solved % 5 === 0 ? String(solved) : null;
  const covered = surveyAnswers.final?.milestone;
  const pending = [];
  // periksa tonggak setiap lima soal setelah titik awal progres survei siswa
  for (let milestone = (Math.floor(surveyBase / 5) + 1) * 5; milestone <= solved; milestone += 5) {
    const id = String(milestone);
    if (id === covered || (complete && id === newest)) continue;
    if (!Object.hasOwn(surveyAnswers, id)) pending.push(id);
  }
  const finalAnswered = Object.hasOwn(surveyAnswers, "final");
  // memakai satu jawaban akhir untuk memenuhi tonggak jumlah soal dan survei penutup bila waktunya bertepatan
  if (complete && solved > surveyBase && !finalAnswered && (!newest || !Object.hasOwn(surveyAnswers, newest))) {
    pending.push("final");
  }
  // ambil survei tertunda pertama sebagai survei wajib dan hitung survei awal secara terpisah
  const required = pending.length ? surveyQuestion(pending[0]) : null;
  const early = solved < 5 && !Object.hasOwn(surveyAnswers, "early") ? surveyQuestion("early") : null;
  // perkirakan tonggak mendatang dari jumlah soal aktif yang masih bisa diselesaikan
  const projectedSolved = levels.reduce((total, level) => total + level.total - level.done, solved);
  const upcoming = pending.slice(1);
  for (let milestone = (Math.floor(Math.max(solved, surveyBase) / 5) + 1) * 5;
    milestone <= projectedSolved; milestone += 5) {
    const id = String(milestone);
    // sisakan tonggak terakhir untuk survei penutup ketika level lima tersedia
    if (hasFinalLevel && milestone === projectedSolved) continue;
    if (id !== covered && !Object.hasOwn(surveyAnswers, id)) upcoming.push(id);
  }
  if (hasFinalLevel && !complete && !finalAnswered) upcoming.push("final");

  return {
    required, early, remaining: [required, early, ...upcoming.map(surveyQuestion)].filter(Boolean),
    earlyAnswered: Object.hasOwn(surveyAnswers, "early"),
  };
}

// menahan pembukaan atau pengerjaan soal jika ada survei wajib yang belum terjawab
export function checkSurvey(state) {
  const { required } = surveyStatus(state);
  if (required) {
    throw Object.assign(new Err(409, "Isi survei petualangan sebelum melanjutkan."), { survey: required });
  }
}
