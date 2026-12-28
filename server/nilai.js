// menyediakan angka yang dipakai pada aturan penilaian permainan
import { BATAS_DETIK, BONUS_WAKTU } from "../shared/scoring.js";

export { BATAS_DETIK, BONUS_WAKTU };
export const BOBOT = { 1: 1, 2: 1, 3: 1.5, 4: 1.5, 5: 2 };
export const SYARAT_STREAK = 3;
export const PENGALI_STREAK = 1.2;
export const MIN_SOAL_RANKING = 20;

// menggabungkan poin dasar dan bonus waktu dengan bobot level dan pengali rentetan
export function hitungPoin({ salah, detik, streakSebelumnya, level }) {
  // kurangi poin dasar menurut jumlah kesalahan pada susunan atau jawaban
  const dasar = [100, 80, 60][salah] ?? 40;
  // berikan bonus hanya untuk jawaban tanpa kesalahan yang selesai sebelum batas waktu
  const waktu = salah === 0 && detik !== null && detik < BATAS_DETIK ? BONUS_WAKTU : 0;
  const bobot = BOBOT[level] ?? 1;
  const pengali = streakSebelumnya >= SYARAT_STREAK ? PENGALI_STREAK : 1;
  // kembalikan rincian faktor bersama poin bulat yang akan dicatat
  return { dasar, waktu, bobot, pengali, poin: Math.round((dasar + waktu) * bobot * pengali) };
}

// menghitung soal terakhir yang dijawab benar pada percobaan pertama secara berturut turut
export function hitungStreak(progress) {
  const selesai = progress.filter((p) => p.solved_at).sort((a, b) =>
    b.solved_at - a.solved_at || Number(b.question_id > a.question_id) - Number(a.question_id > b.question_id));
  // hentikan hitungan rentetan saat menemukan soal terakhir yang memiliki kesalahan
  const putus = selesai.findIndex((p) => p.wrong > 0);
  return putus < 0 ? selesai.length : putus;
}

// menerima variasi spasi dan pemisah pecahan serta satuan di akhir jawaban
const formatPecahan = String.raw`\d+\s*/\s*\d+`;
const daftarPecahan = new RegExp(`^${formatPecahan}(?:(?:\\s*[,;]\\s*|\\s+)${formatPecahan})*$`);
function rapikan(isian) {
  const teks = isian.toLowerCase().trim().replace(/\.$/, "").trim()
    .replace(/\s*\b(kg|km|bagian|buah|liter|meter)$/u, "").trim();
  // ubah daftar pecahan menjadi format pemisah yang seragam
  if (daftarPecahan.test(teks)) {
    return teks.match(new RegExp(formatPecahan, "g")).map((item) => item.replace(/\s/g, "")).join(",");
  }
  return teks.replace(/\s+/g, " ");
}

// membaca pecahan menjadi pembilang dan penyebut untuk dibandingkan
function nilaiPecahan(teks) {
  const m = /^(\d+)\/(\d+)$/.exec(teks);
  return m && BigInt(m[2]) > 0n ? [BigInt(m[1]), BigInt(m[2])] : null;
}

// bandingkan pecahan dengan perkalian silang agar tidak perlu membulatkan angka desimal
const kurangDari = ([a, b], [c, d]) => a * d < c * b;
// membaca aturan rentang yang memiliki batas bawah dan batas atas
function batasPecahan(aturan) {
  const bagian = aturan.split(":");
  if (bagian.length !== 3) {
    return null;
  }
  const bawah = nilaiPecahan(rapikan(bagian[1]));
  const atas = nilaiPecahan(rapikan(bagian[2]));
  return bawah && atas && kurangDari(bawah, atas) ? [bawah, atas] : null;
}

// memastikan aturan jawaban tetap atau rentang pecahan dapat dipakai
export function aturanIsianValid(aturan) {
  if (aturan.startsWith("antara:")) {
    return Boolean(batasPecahan(aturan));
  }
  const x = rapikan(aturan);
  return Boolean(x) && (!daftarPecahan.test(x) || x.split(",").every(nilaiPecahan));
}

// menerima jawaban yang cocok setelah perapian teks atau berada di dalam rentang pecahan
export function isianBenar(isian, terima) {
  const x = rapikan(isian);
  return Boolean(x) && terima.some((aturan) => {
    if (!aturan.startsWith("antara:")) {
      return rapikan(aturan) === x;
    }
    // terima nilai di antara kedua batas tanpa menyertakan nilai batasnya
    const batas = batasPecahan(aturan);
    const nilai = nilaiPecahan(x);
    return Boolean(batas && nilai && kurangDari(batas[0], nilai) && kurangDari(nilai, batas[1]));
  });
}
