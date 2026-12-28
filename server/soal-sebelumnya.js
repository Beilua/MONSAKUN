// membangun bank pecahan versi sebelumnya untuk mengenali soal bawaan yang masih dapat diperbarui
const levels = [[], [], [], [], []];

// membentuk data soal dengan kartu dan pilihan susunan yang diterima
function add(level, topik, model, cards, jawaban, slots = [[0, 2, 4], [0, 3, 4]], aliases = []) {
  const nomor = levels[level - 1].length + 1;
  levels[level - 1].push({
    id: `L${level}-${nomor}`, level, nomor, topik, model, cards,
    jawaban: String(jawaban), terima: [String(jawaban), ...aliases], solutions: slots,
  });
}

// menggabungkan bagian cerita menjadi satu soal dengan kartu pengecoh
function story(level, topic, model, setup, first, second, distractor, ending, answer, aliases) {
  add(level, topic, model, [setup, distractor, first, second, ending], answer, undefined, aliases);
}

for (const [item, a, b, subtract] of [
  ["kelereng", 2, 3, false], ["stiker", 4, 2, false], ["jeruk", 7, 2, true], ["balon", 9, 3, true],
]) {
  const result = subtract ? a - b : a + b;
  story(1, subtract ? "Pengurangan" : "Penjumlahan", `Hitung jumlah ${item} sekarang.`,
    `Mula-mula ada ${a} ${item}.`,
    `${subtract ? "Diambil" : "Ditambah"} ${b} ${item}. Hitung ${a} ${subtract ? "−" : "+"} ${b}.`,
    `Mulai dari ${a}, lalu hitung ${subtract ? "mundur" : "maju"} ${b} langkah.`,
    `Hitung ${a} ${subtract ? "+" : "−"} ${b}.`, `Sekarang ada __ ${item}.`, result);
}

// membuat variasi soal tentang kelompok benda
function groups(level, item, group, count, size) {
  const total = count * size;
  const objects = level === 1 ? ` ${Array(count).fill("[" + Array(size).fill("●").join(" ") + "]").join(" ")}` : "";
  story(level, "Perkalian", `Hitung banyak ${item} dalam kelompok sama banyak.`,
    `Ada ${count} ${group}. Tiap ${group} berisi ${size} ${item}.${objects}`,
    `Hitung ${count} × ${size}.`,
    `Jumlahkan ${Array(count).fill(size).join(" + ")}.`,
    `Hitung ${count} + ${size}.`, `Semuanya ada __ ${item}.`, total);
}

// membuat variasi soal tentang pembagian benda
function sharing(level, item, count, size) {
  const total = count * size;
  const objects = level === 1 ? ` ${Array(total).fill("●").join(" ")}` : "";
  story(level, "Pembagian", `Bagikan ${item} sama rata.`,
    `Ada ${total} ${item} untuk ${count} anak.${objects}`,
    `Hitung ${total} ÷ ${count}.`,
    `Cari bilangan yang jika dikali ${count} hasilnya ${total}.`,
    `Kurangi ${total} dengan ${count} satu kali.`, `Tiap anak mendapat __ ${item}.`, size);
}

groups(1, "pensil", "kotak", 3, 4);
groups(1, "roti", "nampan", 2, 3);
groups(1, "buku", "rak", 3, 2);
sharing(1, "apel", 2, 4);
sharing(1, "biskuit", 3, 3);
sharing(1, "permen", 4, 3);

groups(2, "telur", "kotak", 5, 6);
groups(2, "gelas", "nampan", 4, 8);
groups(2, "buku", "rak", 6, 9);
groups(2, "bibit", "baki", 8, 10);
sharing(2, "jeruk", 5, 7);
sharing(2, "manik", 6, 8);
sharing(2, "kartu", 7, 9);
sharing(2, "stiker", 9, 10);

// menyiapkan tampilan bagian pecahan
function bar(n, d) {
  return "■".repeat(n) + "□".repeat(d - n);
}

for (const [item, d] of [["roti", 2], ["kue", 4]]) {
  story(2, "Bagian dari satu utuh", `Tentukan bagian ${item} untuk satu anak.`,
    `Satu ${item} dibagi rata kepada ${d} anak.`,
    `Satu anak mendapat bagian bertanda ■: ${bar(1, d)}.`,
    `Satu anak mendapat 1 dari ${d} bagian sama besar.`,
    `Satu anak mendapat semua ${d} bagian.`,
    `Bagian satu anak adalah __ dari satu ${item}.`, `1/${d}`);
}

// membangun soal perbandingan pecahan
function comparison(level, item, n, d, m, e) {
  const sameDenominator = d === e;
  const larger = (n * e > m * d) ? "A" : "B";
  const topic = sameDenominator ? "Pecahan berpenyebut sama" : "Pecahan satu bagian";
  story(level, topic, `Tentukan bagian ${item} yang lebih besar.`,
    `Dua ${item} sama besar. Bagian A = ${n}/${d}, bagian B = ${m}/${e}.`,
    `Gambar A: ${bar(n, d)}. Gambar B: ${bar(m, e)}. Bandingkan bagian ■.`,
    sameDenominator ? `Ukuran tiap potong sama. Bandingkan banyak potongan: ${n} dan ${m}.` :
      `Keduanya satu potong. Makin banyak potongan dalam satu utuh, makin kecil tiap potong.`,
    sameDenominator ? "Penyebut sama, jadi kedua bagian pasti sama besar." :
      "Penyebut yang lebih besar berarti satu potongnya lebih besar.",
    "Bagian yang lebih besar adalah bagian __ (A atau B).", larger);
}

for (const args of [
  ["kue", 1, 2, 1, 4], ["pita", 1, 6, 1, 3], ["roti", 1, 4, 1, 3],
  ["pizza", 1, 2, 1, 8], ["kertas", 1, 3, 1, 2],
  ["cokelat", 2, 4, 3, 4], ["martabak", 4, 5, 2, 5], ["pita", 2, 6, 5, 6],
  ["kertas", 6, 8, 3, 8], ["roti", 4, 10, 7, 10],
]) comparison(3, ...args);

for (const [item, a, b, c, d] of [
  ["pita", 3, 1, 2, 4], ["roti", 2, 4, 1, 5], ["kertas", 5, 3, 4, 6], ["kue", 7, 2, 5, 8],
]) {
  const sorted = [a, b, c].sort((x, y) => x - y);
  story(4, "Mengurutkan pecahan", `Urutkan bagian ${item} dari yang terkecil.`,
    `Bagian yang tersedia: ${a}/${d}, ${b}/${d}, dan ${c}/${d}.`,
    `Ukuran per potong sama. Urutkan pembilang dari yang terkecil.`,
    `Bandingkan banyak kotak ■: ${[a, b, c].map(n => bar(n, d)).join(" · ")}.`,
    "Mulai dari bagian dengan kotak ■ terbanyak.",
    "Urutannya __. Pisahkan pecahan dengan koma.", sorted.map(n => `${n}/${d}`).join(", "));
}

for (const [item, n, d, factor] of [
  ["pizza", 1, 2, 2], ["kertas", 1, 4, 2], ["roti", 1, 3, 2],
  ["pita", 2, 3, 2], ["cokelat", 3, 4, 2], ["kue", 2, 5, 2],
]) {
  const e = d * factor;
  story(4, "Pecahan senilai", `Cari cara lain menulis bagian ${item} yang sama besar.`,
    `Bagian yang dipilih adalah ${n}/${d}. Bagi tiap potong menjadi ${factor} potong kecil.`,
    `Gambar lama: ${bar(n, d)}. Gambar baru: ${bar(n * factor, e)}. Hitung kotak hitam baru.`,
    `Kalikan pembilang dan penyebut dengan ${factor}.`,
    `Kalikan penyebut dengan ${factor}, tetapi jangan ubah pembilang.`,
    `Bagian yang sama sekarang bernilai __/${e}.`, n * factor);
}

for (const [item, d, n, factor, contrast] of [
  ["kue", 2, 1, 2, 3], ["roti", 3, 1, 2, 1], ["pita", 4, 1, 2, 3],
  ["kertas", 3, 2, 3, 3], ["pizza", 4, 3, 2, 5],
  ["cokelat", 5, 2, 3, 3], ["martabak", 4, 2, 3, 5], ["karpet", 3, 1, 3, 4],
  ["kain", 4, 3, 2, 7], ["kebun", 5, 3, 2, 5],
]) {
  const total = d * factor;
  const a = n * factor;
  add(5, "Soal cerita dan penalaran", `Tentukan siapa yang mendapat bagian ${item} lebih besar.`, [
    `Dua ${item} sama besar. A mendapat ${n}/${d} dari yang pertama.`,
    `A tetap mendapat ${n} potong meski setiap potong tadi dibagi lagi.`,
    `B membagi yang kedua jadi ${total} bagian sama besar dan mendapat ${contrast} bagian.`,
    `Untuk membandingkan, bagi tiap bagian A menjadi ${factor} potong. A mendapat ${n} × ${factor} potong kecil.`,
    `Untuk membandingkan, gambar A setelah pembagian: ${bar(a, total)}. Hitung bagian hitam.`,
    "Dengan ukuran potong yang sama, bagian __ lebih besar (A atau B).",
    `Untuk membandingkan, jumlahkan ${n} + ${factor} untuk mencari banyak potong kecil A.`,
  ], a > contrast ? "A" : "B", [[0, 2, 3, 5], [0, 2, 4, 5]]);
}

// menggeser urutan kartu agar solusi tidak selalu berada pada posisi yang sama
export function buatSoal() {
  return levels.flat().map((q) => {
    const shift = (q.nomor + q.level) % q.cards.length;
    return {
      ...q,
      terima: [...q.terima],
      cards: [...q.cards.slice(shift), ...q.cards.slice(0, shift)],
      solutions: q.solutions.map((route) => route.map((i) => (i - shift + q.cards.length) % q.cards.length)),
    };
  });
}
