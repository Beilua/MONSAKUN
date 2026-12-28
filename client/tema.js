// mendefinisikan tema tiap ruangan serta posisi ruangan dan karakter pada aset gambar
export const RUANG = [
  ["Aula Bulan Purnama", "Hitung, pola, dan pecahan dasar"],
  ["Ruang Lilin", "Nilai tempat, pembagian, dan piktogram"],
  ["Menara Senja", "Luas, kelipatan, desimal, dan diagram"],
  ["Akar Kuno", "Faktor, volume, dan bangun datar"],
  ["Hutan Kabut", "Soal dua langkah, persen, dan data"],
];
export const KARAKTER = [["Ksatria", "ksatria"], ["Pembawa Obor", "obor"], ["Pemanah", "pemanah"], ["Petualang", "petualang"],
  ["Penyihir", "penyihir"], ["Penyihir Biru", "sage"], ["Kurcaci", "kurcaci"], ["Tetua", "tetua"]];
export const castleArt = "/img/castle.png";
export const castleHeight = 1536;
// menyimpan posisi lantai dan pijakan tangga pada gambar kastel
export const castleFloors = [1506, 1176, 889, 596, 302];

// menghitung potongan vertikal gambar kastel yang dipakai sebagai latar satu ruangan
export function castleRoomBounds(level) {
  const index = level - 1;
  const top = castleFloors[index + 1] ?? 0;
  const bottom = index === 0 ? castleHeight : castleFloors[index];
  return { top, height: bottom - top };
}
export const gambarKarakter = (i) => `/img/${(KARAKTER[i] || KARAKTER[1])[1]}.png`;
