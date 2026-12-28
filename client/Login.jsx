// menampilkan formulir masuk siswa dan guru serta pendaftaran mandiri siswa jika tersedia
import { useEffect, useState } from "react";
import { api } from "./api.js";

// menangani kegagalan akses penyimpanan peramban yang dapat terjadi di mode privat
const store = {
  get: (role) => { try { return localStorage.getItem(`loginTersimpan-${role}`) || ""; } catch { return ""; } },
  set: (role, v) => { try { v ? localStorage.setItem(`loginTersimpan-${role}`, v) : localStorage.removeItem(`loginTersimpan-${role}`); } catch { /* abaikan */ } },
};

export default function Login({ onSuccess }) {
  const [mode, setMode] = useState("login");
  const [config, setConfig] = useState({ buka: true, butuhKode: false });
  useEffect(() => { api("/auth/config").then(setConfig).catch(() => {}); }, []);
  const daftar = mode === "daftar";

  return (
    <div className="login-page">
      <header className="login-bar"><h1>PERPUSTAKAAN MONSAKUN</h1></header>
      <main className="login-main">
        <div className="tabs pindah">
          <button type="button" aria-pressed={!daftar} onClick={() => setMode("login")}>Login</button>
          <button type="button" aria-pressed={daftar} onClick={() => setMode("daftar")}>Registrasi</button>
        </div>
        <div className={daftar ? "auth daftar" : "auth"}>
          <FormLogin aktif={!daftar} onSuccess={onSuccess} />
          <FormDaftar aktif={daftar} config={config} onSuccess={onSuccess} />
          <aside className="geser">
            <img className="login-library" src="/img/dashboard/reading-room.png" alt="" />
            <h2>{daftar ? "Sudah punya akun?" : "Halo, Petualang!"}</h2>
            <p>{daftar ? "Masuk dan lanjutkan petualanganmu." : "Belum punya akun? Daftar dulu untuk membuka pintu perpustakaan."}</p>
            <button type="button" onClick={() => setMode(daftar ? "login" : "daftar")}>{daftar ? "Ke halaman Login" : "Buat akun baru"}</button>
          </aside>
        </div>
      </main>
      <footer className="login-footer">© 2026 Perpustakaan Monsakun</footer>
    </div>
  );
}

function Isian({ label, value, onChange, ...lain }) {
  return (
    <div className="isian">
      <input placeholder={label} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} required {...lain} />
    </div>
  );
}

// mengirim identitas dan kata sandi sesuai peran yang dipilih
function FormLogin({ aktif, onSuccess }) {
  const [role, setRole] = useState("siswa");
  const [id, setId] = useState(() => store.get("siswa"));
  const [password, setPassword] = useState("");
  const [ingat, setIngat] = useState(() => store.get("siswa") !== "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function kirim(e) {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const { user } = await api("/auth/login", "POST", { role, id: id.trim(), password });
      store.set(role, ingat ? id.trim() : "");
      onSuccess(user);
    } catch (err) { setError(err.message); setLoading(false); }
  }

  return (
    <form onSubmit={kirim} data-aktif={aktif} aria-label="Login">
      <h2>Login</h2>
      <div className="tabs">
        {["siswa", "guru"].map((r) => (
          <button key={r} type="button" aria-pressed={role === r} onClick={() => {
            if (r === role) return;
            const saved = store.get(r);
            setRole(r); setId(saved); setIngat(Boolean(saved)); setPassword(""); setError("");
          }}>{r === "siswa" ? "Siswa" : "Guru / Admin"}</button>
        ))}
      </div>
      <Isian label={role === "siswa" ? "Nama" : "Username guru"} value={id} onChange={setId} autoComplete="username" />
      <Isian label="Kata sandi" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
      <div className="baris">
        <label><input type="checkbox" checked={ingat} onChange={(e) => setIngat(e.target.checked)} /> Ingat saya</label>
        <button type="button" className="link" onClick={() => setError(role === "guru" ? "Hubungi pengelola MONSAKUN untuk mengatur ulang kata sandi guru." : "Minta guru untuk mengatur ulang kata sandimu.")}>Lupa kata sandi?</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="masuk" disabled={loading}>{loading ? "Memeriksa..." : "Masuk"}</button>
    </form>
  );
}

// mengirim nama kata sandi dan kode kelas jika pendaftaran mensyaratkannya
function FormDaftar({ aktif, config, onSuccess }) {
  const [f, setF] = useState({ nama: "", password: "", ulang: "", kode: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const ubah = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  async function kirim(e) {
    e.preventDefault();
    if (f.password !== f.ulang) return setError("Ulangan kata sandi belum sama.");
    setError(""); setLoading(true);
    try {
      const { user } = await api("/auth/register", "POST", f);
      onSuccess(user, true);
    } catch (err) { setError(err.message); setLoading(false); }
  }

  return (
    <form onSubmit={kirim} data-aktif={aktif} aria-label="Registrasi">
      <h2>Registrasi</h2>
      {!config.buka ? <p>Registrasi belum dibuka. Hubungi guru kelasmu.</p> : (
        <>
          <Isian label="Nama (dipakai untuk login)" value={f.nama} onChange={ubah("nama")} maxLength={80} autoComplete="username" />
          <Isian label="Kata sandi baru (min. 6)" type="password" value={f.password} onChange={ubah("password")} minLength={6} autoComplete="new-password" />
          <Isian label="Ulangi kata sandi" type="password" value={f.ulang} onChange={ubah("ulang")} autoComplete="new-password" />
          {config.butuhKode && <Isian label="Kode kelas dari guru" value={f.kode} onChange={ubah("kode")} />}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="masuk" disabled={loading}>{loading ? "Mendaftar..." : "Daftar"}</button>
        </>
      )}
    </form>
  );
}
