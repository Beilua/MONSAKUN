import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./Login.jsx";
import Siswa from "./Siswa.jsx";
import Guru from "./Guru.jsx";
import "./style.css";

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => { api("/me").then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);
  const keluar = async () => { await api("/auth/logout", "POST", {}).catch(() => {}); setUser(null); };
  if (user === undefined) return <p className="memuat">Memuat...</p>;
  if (!user) return <Login onSuccess={setUser} />;
  return user.role === "guru"
    ? <Guru user={user} keluar={keluar} />
    : <Siswa user={user} setUser={setUser} keluar={keluar} />;
}

createRoot(document.getElementById("root")).render(<App />);
