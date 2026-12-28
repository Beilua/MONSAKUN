import { playCue } from "./sounds.js";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { api } from "./api.js";
import BackgroundMusic from "./BackgroundMusic.jsx";
import Login from "./Login.jsx";
import Siswa from "./Siswa.jsx";
import { StudentPlayProvider } from "./StudentPlay.jsx";
import Guru from "./Guru.jsx";
import "./style.css";
import "./dashboard.css";
import "./journey.css";

// PUSAT APLIKASI: cek sesi, lalu tampilkan Login, dashboard Siswa, atau dashboard Guru.
function App() {
  // undefined = sesi sedang diperiksa, null = belum login, objek = pengguna aktif.
  const [user, setUser] = useState(undefined);
  // Saat aplikasi dibuka, cek apakah pengguna masih memiliki sesi aktif.
  useEffect(() => { api("/me").then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);
  // Efek suara global untuk klik dan navigasi; listener dibersihkan saat App dilepas.
  useEffect(() => {
    const saatKlik = (event) => {
      if (!(event.target instanceof Element)) return;
      const kontrol = event.target.closest("button:not(:disabled), a, [role='button'], input[type='checkbox']:not(:disabled), summary");
      if (!kontrol) return;
      if (kontrol.matches("[data-answer], .soal, .slot, .musik-latar")) return;
      if (kontrol.matches(".navigasi-siswa, .navigasi-guru")) playCue("navigate");
      else playCue("click");
    };
    document.addEventListener("click", saatKlik);
    return () => document.removeEventListener("click", saatKlik);
  }, []);
  // Minta server mengakhiri sesi, lalu kembalikan tampilan ke halaman login.
  const keluar = async () => { await api("/auth/logout", "POST", {}).catch(() => {}); setUser(null); };
  if (user === undefined) return <p className="memuat">Memuat...</p>;
  if (!user) return <Login onSuccess={setUser} />;
  // Guru dan siswa memakai dashboard serta alur interaksi yang berbeda.
  return user.role === "guru"
    ? <Guru user={user} keluar={keluar} />
    : <StudentPlayProvider key={user.id} studentId={user.id}>
        <Siswa user={user} setUser={setUser} keluar={keluar} />
      </StudentPlayProvider>;
}

createRoot(document.getElementById("root")).render(<>
  <App />
  <BackgroundMusic />
</>);
