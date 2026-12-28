import { useEffect, useState } from "react";
import { api } from "./api.js";

export function Diamonds({ amount }) {
  return <span className="diamonds"><img src="/img/i_diamond.png" alt="" />{amount} berlian</span>;
}

export function StudentDiamonds({ children }) {
  const [rewards, setRewards] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    api("/rewards").then(data => {
      if (active) setRewards(data);
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, [reload]);

  async function change(path, body) {
    setPending(true);
    setError("");
    try {
      setRewards(await api(path, "POST", body));
    } catch (err) {
      setError(err.message);
      setReload(n => n + 1);
    } finally {
      setPending(false);
    }
  }

  return <>
    {error && <p className="error" role="alert">{error}</p>}
    {rewards ? children(rewards, pending, change) : (
      error ? <button type="button" onClick={() => { setError(""); setReload(n => n + 1); }}>Coba lagi</button>
        : <p role="status">Memuat hadiah…</p>
    )}
  </>;
}

export function DiamondMissions() {
  return <StudentDiamonds>{({ balance, missions }, pending, change) => (
    <section className="kartu diamond-missions">
      <p className="diamond-balance" role="status">Saldo <Diamonds amount={balance} /></p>
      {missions.every(({ target }) => target === 0) && <p>Misi tersedia saat kelas memiliki soal aktif.</p>}
      {missions.map(({ id, label, progress, target, reward, complete, claimed }) => (
        <div key={id} className="diamond-mission">
          <div className="baris"><b>{label}</b><Diamonds amount={reward} /></div>
          {target > 0 && <><span>{progress} / {target}</span><progress aria-label={label} value={progress} max={target} /></>}
          {claimed ? <span className="mission-claimed">Sudah diambil</span> : complete && (
            <button type="button" className="utama" disabled={pending} aria-label={`Ambil hadiah ${label}`}
              onClick={() => change("/rewards/claim", { id })}>
              Ambil hadiah
            </button>
          )}
        </div>
      ))}
    </section>
  )}</StudentDiamonds>;
}
