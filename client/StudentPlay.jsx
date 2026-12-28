// menyimpan aksesori dan status pemakaiannya di peramban secara terpisah untuk setiap siswa
import { createContext, useContext, useEffect, useState } from "react";

export const accessories = [
  { id: "pita-merah", name: "Pita Merah" },
  { id: "kacamata-bulat", name: "Kacamata Bulat" },
  { id: "topi-pustakawan", name: "Topi Pustakawan" },
  { id: "bando-bintang", name: "Bando Bintang" },
  { id: "syal-hijau", name: "Syal Hijau" },
];

export const accessoryImage = id => `/img/dashboard/accessories/${id}.png`;

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// membagikan status koleksi kepada komponen siswa melalui konteks react
const StudentPlay = createContext(null);
export const useStudentPlay = () => useContext(StudentPlay);

export function StudentPlayProvider({ studentId, children }) {
  // pisahkan status aksesori berdasarkan identitas siswa di peramban yang sama
  const prefix = `monsakun.student.${studentId}.`;
  const keys = ["equipped", ...accessories.map(({id}) => id)];
  const [saved, setSaved] = useState(() => Object.fromEntries(keys.map(key => [key, read(prefix + key)])));

  useEffect(() => {
    // muat ulang koleksi jika tab lain mengubah data siswa atau mengosongkan penyimpanan
    function sync(event) {
      if (event.key === null || event.key.startsWith(prefix)) {
        setSaved(current => Object.fromEntries(Object.keys(current).map(key => [key, read(prefix + key)])));
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [prefix]);

  // menyimpan perubahan koleksi ke keadaan antarmuka dan penyimpanan peramban
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, value);
    } catch { /* pertahankan hadiah dalam sesi aktif bila penyimpanan peramban gagal */ }
    setSaved(current => ({ ...current, [key]: value }));
  }

  // pakai aksesori hanya jika aksesori itu tercatat sebagai hadiah yang sudah didapat
  const equipped = accessories.find(({id}) => saved.equipped === id && saved[id])?.id;
  return <StudentPlay.Provider value={{ saved, equipped, write }}>{children}</StudentPlay.Provider>;
}
