export const RUANG = [
  ["Aula Bulan Purnama", "Lambang dan pecahan senilai"], ["Ruang Lilin", "Menyederhanakan dan membandingkan"],
  ["Menara Senja", "Membandingkan pecahan lanjutan"], ["Akar Kuno", "Mengurutkan, menjumlah, mengurang"],
  ["Hutan Kabut", "Soal cerita dan penalaran"],
];
export const KARAKTER = [["Ksatria", "ksatria"], ["Pembawa Obor", "obor"], ["Pemanah", "pemanah"], ["Petualang", "petualang"],
  ["Penyihir", "penyihir"], ["Penyihir Biru", "sage"], ["Kurcaci", "kurcaci"], ["Tetua", "tetua"]];
export const gambarRuang = (level) => `/img/level${String(level).padStart(2, "0")}.jpg`;
export const gambarKarakter = (i) => `/img/${(KARAKTER[i] || KARAKTER[1])[1]}.png`;
