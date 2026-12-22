import { playCue } from "./sounds.js";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Companion, { Sprite } from "./Companion.jsx";
import StudentSurvey from "./StudentSurvey.jsx";
import { RewardChest } from "./StudentRewards.jsx";
import { RUANG, castleArt, castleHeight, castleRoomBounds, gambarKarakter } from "./tema.js";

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
  const [survey, setSurvey] = useState(null);
  const [sibuk, setSibuk] = useState(false);
  const [drop, setDrop] = useState(null);
  const [seret, setSeret] = useState(null);
  const awal = useRef(null);
  const baruDigeser = useRef(false);
  const progresSebelumnya = useRef(null);

  const reset = () => { setSusunan([]); setIsian(""); setStatus(null); setHasil(null); setDetik(0); setError(""); setSeret(null); setDrop(null); awal.current = null; };

  useEffect(() => {
    window.scrollTo(0, 0);
    setSoal(null); reset();
    api(`/levels/${level}/questions`).then((d) => {
      setSoal(d.questions);
      setSurvey(d.survey ?? null);
      const i = d.questions.findIndex((q) => !q.selesai);
      setNo(i < 0 ? 0 : i);
    }).catch((e) => setError(e.message));
  }, [level]);

  useEffect(() => {
    if (!drop) return;
    const timeout = setTimeout(() => setDrop(null), 550);
    return () => clearTimeout(timeout);
  }, [drop]);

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
      playCue("stage");
    }
    progresSebelumnya.current = sekarang;
  }, [level, tahap, status?.selesai, babakGoblin, no, soal]);

  // Waktu soal mulai dihitung begitu soal terbuka.
  useEffect(() => {
    if (!q || intro || (survey && !status?.selesai)) return undefined;
    let aktif = true;
    api(`/questions/${q.id}/start`, "POST", {}).then((r) => {
      if (!aktif) return;
      if (r.question) setSoal((items) => items.map((item) => item.id === q.id ? r.question : item));
      setStatus(r); setDetik(r.detik);
      if (r.tersusun) setSusunan(r.susunan);
    }).catch((e) => {
      if (!aktif) return;
      if (e.survey) setSurvey(e.survey);
      else setError(e.message);
    });
    return () => { aktif = false; };
  }, [q?.id, intro, Boolean(survey && !status?.selesai)]);

  useEffect(() => {
    if (!status || status.selesai) return undefined;
    const t = setInterval(() => setDetik((d) => d + 1), 1000);
    return () => clearInterval(t);
  }, [status?.selesai, Boolean(status)]);

  const questionReady = Boolean(status);
  useEffect(() => {
    if (questionReady) document.querySelector(".question-heading")?.focus();
  }, [questionReady, q?.id]);

  function surveySaved(next) {
    setSurvey(next.required);
    if (!next.required && status?.selesai) {
      requestAnimationFrame(() => document.querySelector(".game-next button")?.focus());
    }
  }

  const surveyCard = survey && <StudentSurvey key={survey.id} survey={survey} companion={companion} onSubmit={surveySaved} />;
  if (survey && !status?.selesai) return <main className="game">{surveyCard}</main>;

  if (!soal) {
    return <main className="game"><Companion pet={companion} /><p role="alert">{error || "Memuat soal..."}</p><button onClick={() => selesai()}>Kembali ke peta</button></main>;
  }
  const terakhir = no === soal.length - 1;
  const belum = soal.findIndex((s, i) => i !== no && !s.selesai);
  const room = castleRoomBounds(level);
  const hint = status?.tersusun ? "Baca kalimatnya lagi. Apa yang harus diisi?" :
    "Cari bagian awal cerita. Cocokkan angkanya dengan misi.";

  // susunan selalu sepanjang jumlah slot; null = kosong
  const isiSlot = Array.from({ length: q.slot }, (_, k) => susunan[k] ?? null);
  const lengkap = isiSlot.every((c) => c !== null);

  // Pindahkan kartu ke slot tujuan (null = kembali ke tumpukan). Antar-slot saling bertukar.
  function pindah(kartu, ke) {
    const from = isiSlot.indexOf(kartu);
    if ((from < 0 ? null : from) !== ke) {
      playCue("card");
      setDrop(ke === null ? null : { slot: ke });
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
    aksi(e);
  };

  async function periksa(e) {
    e?.preventDefault();
    if (sibuk) return;
    if (!status.tersusun && !lengkap) return setError("Isi semua kotak dulu.");
    if (status.tersusun && !isian.trim()) return setError(q.pilihan ? "Pilih jawabanmu dulu." : "Isi jawabanmu dulu.");
    setSibuk(true); setError("");
    try {
      const r = await api(`/questions/${q.id}/answer`, "POST", status.tersusun ? { isian } : { susunan: isiSlot });
      setHasil(r);
      if (!r.benar) playCue("retry");
      else if (!status.tersusun) playCue("arranged");
      else playCue(belum < 0 ? "complete" : "correct");
      setStatus((s) => ({ ...s, tersusun: r.tersusun, selesai: r.selesai, salah: r.salah, hasil: r.hasil }));
      if (r.survey) setSurvey(r.survey);
      if (r.selesai) setSoal((s) => s.map((x) => (x.id === q.id ? { ...x, selesai: true } : x)));
    } catch (err) {
      if (err.survey) setSurvey(err.survey);
      else setError(err.message);
    }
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
        <progress value={no + 1} max={soal.length} aria-label="Posisi soal dalam level"/>
        <b>Soal {no + 1}/{soal.length}</b>
      </div>
      <div className="panggung" data-room={level}>
        <img className="latar castle-room" src={castleArt} alt=""
          style={{ top: `${-room.top / room.height * 100}%`, height: `${castleHeight / room.height * 100}%` }} />
        <div className="room-shade" aria-hidden="true" />
        {Array.from({ length: totalTahap }, (_, i) => <i key={i} className={`permata${i + 1 <= tahap ? " dilewati" : ""}`} style={{ left: `${12 + i * (60 / Math.max(1, totalTahap - 1))}%` }} />)}
        <img className="hero" src={gambarKarakter(karakter)} alt="Tokohmu" style={{ left: `${posisi}%` }} />
        {babakGoblin && !(terakhir && status?.selesai) && <img className="goblin" src="/img/goblin.png" alt="Goblin penjaga" />}
      </div>

      {intro && <section className="kartu welcome">
        <Companion pet={companion} happy hint="Ketuk aku saat bermain untuk mendapat petunjuk."/>
        <div><h2>Selamat datang di {RUANG[level-1][0]}!</h2>
          <p>Misi kita kali ini: {RUANG[level-1][1].toLowerCase()}. Ayo susun cerita bersama!</p>
        </div>
        <button className="utama" onClick={() => setIntro(false)} autoFocus>Mulai soal</button>
      </section>}
      {!intro && !status && <p role="status">{error || (babakGoblin ? "Goblin menghadang..." : "Membuka soal...")}</p>}

      {status && (
        <section className="kartu">
          <div className="baris">
            <h2 className="question-heading" tabIndex={-1}>{babakGoblin ? "Tantangan Goblin" : `Latihan Tahap ${tahap}`}</h2>
            {!status.selesai && <span>Waktu {detik} dtk · Percobaan ke-{status.salah + 1}{status.streakAktif ? " · Streak x1,2 aktif" : ""}</span>}
          </div>
          <div className="mission">
            <div className="puzzle" data-assembled={status.tersusun}>
              <strong className="model">{q.model}</strong>
              {!status.tersusun && <p>Susun satu cerita yang benar. Ada lebih dari satu cara.</p>}
              {isiSlot.map((c, k) => (
                <button key={k} type="button" data-slot={k} data-isi={c !== null && !status.tersusun} disabled={status.tersusun}
                  data-drop={drop?.slot === k}
                  className={`slot${seret?.atas === k ? " atas" : ""}${seret && seret.kartu === c ? " diangkat" : ""}`}
                  {...seretKartu(c)} onClick={klik(() => { if (c !== null) pindah(c, null); })}>
                  <b>{k + 1}</b> {c !== null ? q.cards[c] : status.selesai ? "" : "Taruh kartu di sini"}
                </button>
              ))}
              {!status.tersusun && (
                <>
                  <div className="deretan" data-tumpukan>
                    {q.cards.map((c, i) => !isiSlot.includes(i) && (
                      <button key={i} type="button" className={`soal${seret?.kartu === i ? " diangkat" : ""}`} {...seretKartu(i)}
                        onClick={klik(e => {
                          const k = isiSlot.indexOf(null);
                          if (k < 0) return;
                          const section = e.currentTarget.closest(".puzzle");
                          pindah(i, k);
                          if (e.detail === 0) requestAnimationFrame(() => {
                            section.querySelector(k === isiSlot.lastIndexOf(null) ? "[data-answer]" : ".soal")?.focus();
                          });
                        })}>{c}</button>
                    ))}
                  </div>
                  <div className="baris">
                    <button data-answer className="utama" onClick={periksa} disabled={sibuk}>Periksa susunan</button>
                    <button onClick={() => setSusunan([])}>Ulangi susunan</button>
                  </div>
                  {seret && createPortal(<div className="bayangan" style={{ left: seret.x, top: seret.y }}>{q.cards[seret.kartu]}</div>, document.body)}
                </>
              )}
              {status.tersusun && !status.selesai && (
                <form className="answer-form" onSubmit={periksa}>
                  {q.pilihan ? (
                    <fieldset className="answer-options">
                      <legend>Pilih jawaban untuk bagian yang kosong (__)</legend>
                      {q.pilihan.map((pilihan) => (
                        <label key={pilihan}>
                          <input type="radio" name="pilihan" value={pilihan} checked={isian === pilihan}
                            onChange={() => setIsian(pilihan)} disabled={sibuk} />
                          <span>{pilihan}</span>
                        </label>
                      ))}
                    </fieldset>
                  ) : <label className="field">Isi bagian yang kosong (__)
                    <input value={isian} onChange={(e) => setIsian(e.target.value)} maxLength={60} autoFocus placeholder="contoh: 1/2" />
                  </label>}
                  <button data-answer className="utama" disabled={sibuk}>Periksa jawaban</button>
                </form>
              )}
            </div>
            {!status.selesai && <aside className="puzzle-hint" aria-labelledby="puzzle-hint-title">
              <Companion key={q.id} pet={companion} hint={hint} happy={hasil?.benar} thinking={hasil && !hasil.benar}/>
              <div><h3 id="puzzle-hint-title">Petunjuk temanmu</h3><p>{hint}</p></div>
            </aside>}
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          {hasil && !error && (hasil.benar ? <>
            <p role="status" className="benar">{hasil.pesan}</p>
            <SuccessPop key={`${q.id}-${hasil.selesai}`} solved={hasil.selesai} levelComplete={belum < 0} points={hasil.poin}/>
          </> :
            <div className="retry" role="status">
              <div><b>Coba lagi!</b> {hasil.pesan}</div>
              <button onClick={e => {
                e.currentTarget.closest("section").querySelector("input, .slot")?.focus();
                setHasil(null);
              }}>Coba lagi</button>
            </div>)}
          {status.selesai && (
            <>
              {belum < 0 && (terakhir || hasil?.poin > 0) &&
                <Celebration level={level} pet={companion} earned={Boolean(hasil?.poin)}/>}
              <p>{babakGoblin && terakhir ? "Goblin menyingkir!" : babakGoblin ? "Serangan tepat!" : "Soal berhasil!"} Jawaban: <b>{status.hasil}</b></p>
              {!hasil && q.umpan_balik && <p className="benar">{q.umpan_balik}</p>}
              {hasil?.dasar && (
                <p>({hasil.dasar} + bonus waktu {hasil.waktu}) × bobot {hasil.bobot} × streak {hasil.pengali} = <b>{hasil.poin} poin</b>. Beruntun: {hasil.streak}</p>
              )}
              {surveyCard || <div className="baris game-next">
                {!terakhir && <button className="utama" onClick={() => ke(no + 1)}>Soal berikutnya</button>}
                {terakhir && belum >= 0 && <button className="utama" onClick={() => ke(belum)}>Kerjakan soal yang terlewat</button>}
                {terakhir && belum < 0 && (
                  <button className="utama" onClick={() => selesai(adaLanjut ? level + 1 : null)}>
                    {adaLanjut ? `Lanjut ke Level ${level + 1}` : "Selesai"}
                  </button>
                )}
              </div>}
            </>
          )}
        </section>
      )}
    </main>
  );
}

const confetti = Array.from({ length: 18 }, (_, i) => ({
  "--piece-x": `${((i * 61) % 230) - 115}px`,
  "--piece-y": `${-24 - (i * 29) % 90}px`,
  "--piece-angle": `${i * 47}deg`,
  backgroundColor: ["#d45c63", "#dc9d24", "#509875"][i % 3],
}));

function SuccessPop({ solved, levelComplete, points }) {
  return createPortal(<div className={`success-pop${solved ? " solved" : ""}`} aria-hidden="true">
    <i className="success-spark" />
    <div>
      <strong>{solved ? "Hebat! Jawaban benar!" : "Susunan tepat!"}</strong>
      {solved && points > 0 && <span>+{points} poin</span>}
    </div>
    <i className="success-spark" />
    {solved && !levelComplete && <div className="answer-confetti">
      {confetti.map((style, i) => <i key={i} style={style}/>)}
    </div>}
  </div>, document.body);
}

function Celebration({level, pet, earned}) {
  const [room, setRoom] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const panel = useRef(null);
  useEffect(() => {
    let active = true;
    panel.current.scrollIntoView({block:"center"});
    api("/levels").then(({levels}) => {
      if (!active) return;
      const completed = levels.find(room => room.level === level && room.bintang && room.done === room.total);
      if (completed) setRoom(completed);
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [level, attempt]);
  return <section className="celebration" ref={panel} aria-label="Hadiah level">
    {room && earned && <div className="reward-confetti" aria-hidden="true">
      {confetti.map((style, i) => <i key={i} style={style}/>)}
    </div>}
    <Sprite pet={pet} happy />
    <div className="reward-stars" role="status">
      <h2>Level {level} tuntas!</h2>
      {room ? <strong aria-label={room.bintang + " dari 3 bintang"}>{"★".repeat(room.bintang)}{"☆".repeat(3 - room.bintang)}</strong> :
        !failed && "Menghitung bintang…"}
    </div>
    {failed && <button onClick={() => { setFailed(false); retry(attempt + 1); }}>Muat ulang bintang</button>}
    {room && <RewardChest room={room}/>}
  </section>;
}
