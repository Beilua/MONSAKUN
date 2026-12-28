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

const StudentPlay = createContext(null);
export const useStudentPlay = () => useContext(StudentPlay);

// CONTEXT SISWA: bagikan status tutorial dan aksesori antar-komponen tanpa props berantai.
export function StudentPlayProvider({ studentId, children }) {
  // Kunci diberi ID siswa supaya preferensi satu akun tidak bercampur dengan akun lain.
  const prefix = `monsakun.student.${studentId}.`;
  const keys = ["tour", "equipped", ...accessories.map(({id}) => id)];
  const [saved, setSaved] = useState(() => Object.fromEntries(keys.map(key => [key, read(prefix + key)])));

  useEffect(() => {
    function sync(event) {
      if (event.key === null || event.key.startsWith(prefix)) {
        setSaved(current => Object.fromEntries(Object.keys(current).map(key => [key, read(prefix + key)])));
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [prefix]);

  // Simpan preferensi lokal lalu langsung perbarui state agar UI ikut berubah.
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, value);
    } catch { /* Keep the reward usable until the student leaves this session. */ }
    setSaved(current => ({ ...current, [key]: value }));
  }

  const equipped = accessories.find(({id}) => saved.equipped === id && saved[id])?.id;
  return <StudentPlay.Provider value={{ saved, equipped, write }}>{children}</StudentPlay.Provider>;
}
