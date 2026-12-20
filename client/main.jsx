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

function App() {
  const [user, setUser] = useState(undefined);
  const [showOnboarding, setShowOnboarding] = useState(false);
  useEffect(() => { api("/me").then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);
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
  const keluar = async () => { await api("/auth/logout", "POST", {}).catch(() => {}); setUser(null); };
  if (user === undefined) return <p className="memuat">Memuat...</p>;
  if (!user) return <Login onSuccess={(account, registered = false) => {
    setShowOnboarding(registered);
    setUser(account);
  }} />;
  return user.role === "guru"
    ? <Guru user={user} keluar={keluar} />
    : <StudentPlayProvider key={user.id} studentId={user.id}>
        <Siswa user={user} setUser={setUser} keluar={keluar} showOnboarding={showOnboarding} />
      </StudentPlayProvider>;
}

createRoot(document.getElementById("root")).render(<>
  <App />
  <BackgroundMusic />
</>);
