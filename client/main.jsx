import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./Login.jsx";
import Siswa from "./Siswa.jsx";
import Guru from "./Guru.jsx";
import "./style.css";
import "./dashboard.css";

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => { api("/me").then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);
  useEffect(() => {
    const bunyiKlik = new Audio("/audio/mixkit-select-click-1109.wav");
    const bunyiGeser = new Audio("/audio/mixkit-paper-slide-1530.wav");
    bunyiKlik.preload = "auto";
    bunyiGeser.preload = "auto";
    const saatKlik = (event) => {
      if (!(event.target instanceof Element)) return;
      const kontrol = event.target.closest("button:not(:disabled), a, [role='button'], input[type='checkbox']:not(:disabled), summary");
      if (!kontrol) return;
      const klik = bunyiKlik.cloneNode();
      klik.play().catch(() => {});
      if (kontrol.matches(".navigasi-siswa")) {
        const geser = bunyiGeser.cloneNode();
        geser.play().catch(() => {});
      }
    };
    document.addEventListener("click", saatKlik);
    return () => document.removeEventListener("click", saatKlik);
  }, []);
  const keluar = async () => { await api("/auth/logout", "POST", {}).catch(() => {}); setUser(null); };
  if (user === undefined) return <p className="memuat">Memuat...</p>;
  if (!user) return <Login onSuccess={setUser} />;
  return user.role === "guru"
    ? <Guru user={user} keluar={keluar} />
    : <Siswa user={user} setUser={setUser} keluar={keluar} />;
}

createRoot(document.getElementById("root")).render(<App />);
