import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Companion from "./Companion.jsx";
import { RUANG, gambarRuang, gambarKarakter } from "./tema.js";

export default function Game({ companion, level, karakter, adaLanjut, selesai }) {
  const [intro, setIntro] = useState(true);
  const [soal, setSoal] = useState(null);
  const [no, setNo] = useState(0);
  const [susunan, setSusunan] = useState([]);
  const [isian, setIsian] = useState("");
  const [status, setStatus] = useState(null); // keadaan soal dari server
  const [hasil, setHasil] = useState(null);
  const [detik, setDetik] = useState(0);
  const [error, setError] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [seret, setSeret] = useState(null);
  const awal = useRef(null);
  const baruDigeser = useRef(false);
  const bunyiBenar = useRef(null);
  const bunyiPecahanBenar = useRef(null);
  const bunyiSalah = useRef(null);
  const bunyiGeser = useRef(null);
  const progresSebelumnya = useRef(null);

  const reset = () => { setSusunan([]); setIsian(""); setStatus(null); setHasil(null); setDetik(0); setError(""); setSeret(null); awal.current = null; };

  useEffect(() => {
    window.scrollTo(0, 0);
    setSoal(null); reset();
    api(`/levels/${level}/questions`).then((d) => {
      setSoal(d.questions);
      const i = d.questions.findIndex((q) => !q.selesai);
      setNo(i < 0 ? 0 : i);
    }).catch((e) => setError(e.message));
  }, [level]);

  const q = soal?.[no];
  const totalTahap = soal ? Math.ceil(soal.length / 2) : 5;
  const tahap = Math.min(Math.floor(no / 2) + 1, totalTahap);
  const giliran = (no % 2) + 1;
  const soalTahap = soal ? Math.min(2, soal.length - (tahap - 1) * 2) : 2;
  const awalBabakGoblin = Math.max(0, (soal?.length ?? 10) - 2);
  const babakGoblin = no >= awalBabakGoblin;
  const posisi = 12 + (tahap - 1) * (60 / Math.max(1, totalTahap - 1));

  useEffect(() => {
    const sekarang = { level, tahap, adaSoal: Boolean(soal) };
    const dulu = progresSebelumnya.current;
    if (dulu?.adaSoal && sekarang.adaSoal && dulu.level === level && dulu.tahap !== tahap) {
      if (!bunyiGeser.current) bunyiGeser.current = new Audio("/audio/u_6e5q34wi4n-whoosh-313320.wav");
      bunyiGeser.current.currentTime = 0;
      bunyiGeser.current.play().catch(() => {});
    }
    progresSebelumnya.current = sekarang;
  }, [level, tahap, status?.selesai, babakGoblin, no, soal]);

  // Waktu soal mulai dihitung begitu soal terbuka.
  useEffect(() => {
    if (!q || intro) return undefined;
    let aktif = true;
    api(`/questions/${q.id}/start`, "POST", {}).then((r) => {
      if (!aktif) return;
      if (r.question) setSoal((items) => items.map((item) => item.id === q.id ? r.question : item));
      setStatus(r); setDetik(r.detik);
      if (r.tersusun) setSusunan(r.susunan);
    }).catch((e) => setError(e.message));
    return () => { aktif = false; };
  }, [q?.id, intro]);

  useEffect(() => {
    if (!status || status.selesai) return undefined;
    const t = setInterval(() => setDetik((d) => d + 1), 1000);
    return () => clearInterval(t);
  }, [status?.selesai, Boolean(status)]);

  if (!soal) {
    return <main className="game"><Companion pet={companion} /><p role="alert">{error || "Memuat soal..."}</p><button onClick={() => selesai()}>Kembali ke peta</button></main>;
  }
  const terakhir = no === soal.length - 1;
  const belum = soal.findIndex((s, i) => i !== no && !s.selesai);
  const posisiHero = posisi;
  const count = soal.filter(item => item.selesai).length;
  const hint = status?.tersusun ? "Baca kalimatnya lagi. Apa yang harus diisi?" :
    "Cari bagian awal cerita. Cocokkan angkanya dengan misi.";

  // susunan selalu sepanjang jumlah slot; null = kosong
  const isiSlot = Array.from({ length: q.slot }, (_, k) => susunan[k] ?? null);
  const lengkap = isiSlot.every((c) => c !== null);

  // Pindahkan kartu ke slot tujuan (null = kembali ke tumpukan). Antar-slot saling bertukar.
  function pindah(kartu, ke) {
    if (ke !== null && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
      document.querySelector(`[data-slot="${ke}"]`)?.animate(
        [{ transform:"scale(.98)" }, { transform:"scale(1)" }], 180);
    }
    setSusunan((lama) => {
      const s = Array.from({ length: q.slot }, (_, k) => lama[k] ?? null);
      const dari = s.indexOf(kartu);
      if (dari >= 0) s[dari] = ke === null ? null : s[ke];
      if (ke !== null) s[ke] = kartu;
      return s;
    });
    setError("");
  }

  // Seret dengan pointer events supaya jalan untuk mouse maupun layar sentuh.
  const target = (x, y) => document.elementFromPoint(x, y)?.closest("[data-slot], [data-tumpukan]");
  const seretKartu = (kartu) => ({
    onPointerDown: (e) => {
      if (e.button > 0 || kartu === null || status.tersusun) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      awal.current = { kartu, x: e.clientX, y: e.clientY, geser: false };
      baruDigeser.current = false;
    },
    onPointerMove: (e) => {
      const a = awal.current;
      if (!a || (!a.geser && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 8)) return;
      a.geser = true;
      if (e.clientY < 70) window.scrollBy(0, -14);
      if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const t = target(e.clientX, e.clientY);
      setSeret({ kartu: a.kartu, x: e.clientX, y: e.clientY, atas: t?.dataset.slot !== undefined ? Number(t.dataset.slot) : null });
    },
    onPointerUp: (e) => {
      const a = awal.current;
      awal.current = null;
      setSeret(null);
      if (!a?.geser) return;
      baruDigeser.current = true; // abaikan klik yang menyusul setelah geser
      const t = target(e.clientX, e.clientY);
      if (t) pindah(a.kartu, t.dataset.slot !== undefined ? Number(t.dataset.slot) : null);
    },
    onPointerCancel: () => { awal.current = null; setSeret(null); },
  });
  // Klik / tombol Enter tetap bisa dipakai sebagai cadangan.
  const klik = (aksi) => (e) => {
    if (baruDigeser.current && e.detail > 0) { baruDigeser.current = false; return; }
    aksi();
  };

  async function periksa(e) {
    e?.preventDefault();
    if (!status.tersusun && !lengkap) return setError("Isi semua kotak dulu.");
    if (status.tersusun && !isian.trim()) return setError("Isi jawabanmu dulu.");
    setSibuk(true); setError("");
    try {
      const r = await api(`/questions/${q.id}/answer`, "POST", status.tersusun ? { isian } : { susunan: isiSlot });
      setHasil(r);
      if (r.benar) {
        const audio = status.tersusun ? bunyiPecahanBenar : bunyiBenar;
        if (!audio.current) audio.current = new Audio(status.tersusun
          ? "/audio/puyopuyomegafan1234-winner-game-sound-404167.wav"
          : "/audio/mpircek-c-371145.wav");
        audio.current.currentTime = 0;
        audio.current.play().catch(() => {});
      } else {
        if (!bunyiSalah.current) bunyiSalah.current = new Audio("/audio/universfield-wrong-answer-126515.wav");
        bunyiSalah.current.currentTime = 0;
        bunyiSalah.current.play().catch(() => {});
      }
      setStatus((s) => ({ ...s, tersusun: r.tersusun, selesai: r.selesai, salah: r.salah, hasil: r.hasil }));
      if (r.selesai) setSoal((s) => s.map((x) => (x.id === q.id ? { ...x, selesai: true } : x)));
    } catch (err) { setError(err.message); }
    setSibuk(false);
  }
  const ke = (i) => { window.scrollTo(0,0); reset(); setNo(i); };

  return (
    <main className="game">
      <header className="baris">
        <button onClick={() => selesai()}>Kembali ke peta</button>
        <h1>Level {level}: {RUANG[level - 1][0]}</h1>
        <b>Tahap {tahap} / {totalTahap} · Soal {giliran} dari {soalTahap}</b>
      </header>
      <div className="journey-progress">
        <progress value={count} max={soal.length} aria-label="Soal selesai"/>
        <b>{count}/{soal.length} soal</b>
      </div>
      <div className="panggung">
        <img className="latar" src={gambarRuang(level)} alt="" />
        {Array.from({ length: totalTahap }, (_, i) => <i key={i} className={`permata${i + 1 <= tahap ? " dilewati" : ""}`} style={{ left: `${12 + i * (60 / Math.max(1, totalTahap - 1))}%` }} />)}
        <img className="hero" src={gambarKarakter(karakter)} alt="Tokohmu" style={{ left: `${posisiHero}%` }} />
        {babakGoblin && !(terakhir && status?.selesai) && <img className="goblin" src="/img/goblin.png" alt="Goblin penjaga" />}
      </div>

      {intro && <section className="kartu welcome">
        <Companion pet={companion} happy hint="Ketuk aku saat bermain untuk mendapat petunjuk."/>
        <div><h2>Selamat datang di {RUANG[level-1][0]}!</h2>
          <p>Misi kita kali ini: {RUANG[level-1][1].toLowerCase()}. Ayo susun cerita bersama!</p>
        </div>
        <button className="utama" onClick={() => setIntro(false)}>Mulai soal</button>
      </section>}
      {!intro && !status && <p role="status">{error || (babakGoblin ? "Goblin menghadang..." : "Membuka soal...")}</p>}

      {status && (
        <section className="kartu">
          <div className="baris">
            <h2>{babakGoblin ? "Tantangan Goblin" : `Latihan Tahap ${tahap}`}</h2>
            {!status.selesai && <span>Waktu {detik} dtk · Percobaan ke-{status.salah + 1}{status.streakAktif ? " · Streak x1,2 aktif" : ""}</span>}
          </div>
          <div className="mission">
            <Companion key={q.id} pet={companion} hint={hint} happy={hasil?.benar} thinking={hasil && !hasil.benar}/>
            <strong className="model">{q.model}</strong>
          </div>
          {!status.tersusun && <p>Ketuk atau geser kartu sesuai urutan cerita.</p>}
          {isiSlot.map((c, k) => (
            <button key={k} type="button" data-slot={k} data-isi={c !== null && !status.tersusun} disabled={status.tersusun}
              className={`slot${seret?.atas === k ? " atas" : ""}${seret && seret.kartu === c ? " diangkat" : ""}`}
              {...seretKartu(c)} onClick={klik(() => c !== null && pindah(c, null))}>
              <b>{k + 1}</b> {c !== null ? q.cards[c] : status.selesai ? "" : "Taruh kartu di sini"}
            </button>
          ))}
          {!status.tersusun && (
            <>
              <div className="deretan" data-tumpukan>
                {q.cards.map((c, i) => !isiSlot.includes(i) && (
                  <button key={i} type="button" className={`soal${seret?.kartu === i ? " diangkat" : ""}`} {...seretKartu(i)}
                    onClick={klik(() => { const k = isiSlot.indexOf(null); if (k >= 0) pindah(i, k); })}>{c}</button>
                ))}
              </div>
              <div className="baris">
                <button className="utama" onClick={periksa} disabled={sibuk}>Periksa susunan</button>
                <button onClick={() => setSusunan([])}>Ulangi susunan</button>
              </div>
              {seret && createPortal(<div className="bayangan" style={{ left: seret.x, top: seret.y }}>{q.cards[seret.kartu]}</div>, document.body)}
            </>
          )}
          {status.tersusun && !status.selesai && (
            <form className="baris" onSubmit={periksa}>
              <label className="field">Isi bagian yang kosong (__)
                <input value={isian} onChange={(e) => setIsian(e.target.value)} maxLength={60} autoFocus placeholder="contoh: 1/2" />
              </label>
              <button className="utama" disabled={sibuk}>Periksa jawaban</button>
            </form>
          )}
          {error && <p role="alert" className="error">{error}</p>}
          {hasil && !error && (hasil.benar ? <p role="status" className="benar">{hasil.pesan}</p> :
            <div className="retry" role="status">
              <Companion pet={companion} thinking hint={hint}/>
              <div><b>Coba lagi!</b> {hasil.pesan}<p>{hint}</p></div>
              <button onClick={e => {
                e.currentTarget.closest("section").querySelector("input, .slot")?.focus();
                setHasil(null);
              }}>Coba lagi</button>
            </div>)}
          {status.selesai && (
            <>
              {belum < 0 && (terakhir || hasil?.poin > 0) &&
                <Celebration level={level} pet={companion}/>}
              <p>{babakGoblin && terakhir ? "Goblin menyingkir!" : babakGoblin ? "Serangan tepat!" : "Soal berhasil!"} Jawaban: <b>{status.hasil}</b></p>
              {hasil?.dasar && (
                <p>({hasil.dasar} + bonus waktu {hasil.waktu}) × bobot {hasil.bobot} × streak {hasil.pengali} = <b>{hasil.poin} poin</b>. Beruntun: {hasil.streak}</p>
              )}
              <div className="baris">
                {!terakhir && <button className="utama" onClick={() => ke(no + 1)}>Soal berikutnya</button>}
                {terakhir && belum >= 0 && <button className="utama" onClick={() => ke(belum)}>Kerjakan soal yang terlewat</button>}
                {terakhir && belum < 0 && (
                  <button className="utama" onClick={() => selesai(adaLanjut ? level + 1 : null)}>
                    {adaLanjut ? `Lanjut ke Level ${level + 1}` : "Selesai"}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}

function Celebration({level, pet}) {
  const [stars, setStars] = useState(null);
  const [attempt, retry] = useState(0);
  const panel = useRef(null);
  useEffect(() => {
    let active = true;
    panel.current.scrollIntoView({block:"center"});
    api("/levels").then(({levels}) => {
      const room = levels.find(room => room.level === level);
      if (active) setStars(room?.bintang ?? -1);
    }).catch(() => { if (active) setStars(-1); });
    return () => { active = false; };
  }, [level, attempt]);
  return <div className="celebration" role="status" ref={panel}>
    <Companion pet={pet} happy hint="Buka peta untuk melihat perjalananmu!"/>
    <h2>Level {level} tuntas!</h2>
    {stars === null ? "Menghitung bintang…" : stars < 0 ?
      <button onClick={() => {setStars(null); retry(attempt+1);}}>Muat ulang bintang</button> :
      <strong aria-label={stars+" dari 3 bintang"}>{"★".repeat(stars)}{"☆".repeat(3-stars)}</strong>}
  </div>;
}
