// Nama ruang, karakter, dan posisi level dipakai bersama oleh komponen visual.
export const RUANG = [
  ["Aula Bulan Purnama", "Lambang dan pecahan senilai"], ["Ruang Lilin", "Menyederhanakan dan membandingkan"],
  ["Menara Senja", "Membandingkan pecahan lanjutan"], ["Akar Kuno", "Mengurutkan, menjumlah, mengurang"],
  ["Hutan Kabut", "Soal cerita dan penalaran"],
];
export const KARAKTER = [["Ksatria", "ksatria"], ["Pembawa Obor", "obor"], ["Pemanah", "pemanah"], ["Petualang", "petualang"],
  ["Penyihir", "penyihir"], ["Penyihir Biru", "sage"], ["Kurcaci", "kurcaci"], ["Tetua", "tetua"]];
export const castleArt = "/img/castle.png";
export const castleHeight = 1536;
// Floorboards and stair landings in the 1024 × 1536 map.
export const castleFloors = [1506, 1176, 889, 596, 302];

export function castleRoomBounds(level) {
  // Ubah nomor level menjadi posisi dan tinggi lantainya pada gambar kastil.
  const index = level - 1;
  const top = castleFloors[index + 1] ?? 0;
  const bottom = index === 0 ? castleHeight : castleFloors[index];
  return { top, height: bottom - top };
}
export const gambarKarakter = (i) => `/img/${(KARAKTER[i] || KARAKTER[1])[1]}.png`;
