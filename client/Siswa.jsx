import Castle from "./Castle.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Companion from "./Companion.jsx";
import { PETS, companionState } from "../shared/companions.js";
import Game from "./Game.jsx";
import StudentSurvey from "./StudentSurvey.jsx";
import { useStudentPlay } from "./StudentPlay.jsx";
import { Wardrobe } from "./StudentRewards.jsx";
import StudentTour, { tourSteps } from "./StudentTour.jsx";
import { RUANG, KARAKTER, gambarKarakter } from "./tema.js";
import { BATAS_DETIK, BONUS_WAKTU } from "../shared/scoring.js";

const PAGE_ART = { biodata: "candle", ringkasan: "books", misi: "moon", koleksi: "pumpkin", skor: "moon", peta: "candle", catatan: "books", survei: "books" };

const MENU = [
  ["beranda", "Beranda", "Siap melanjutkan petualangan?"], ["biodata", "Biodata", "Lengkapi datamu dan pilih karakter."],
  ["ringkasan", "Ringkasan", "Rekap bintang, level, dan skormu."], ["misi", "Misi", "Selesaikan tantangan satu per satu."],
  ["koleksi", "Koleksi", "Benda yang sudah kamu kumpulkan."], ["skor", "Papan Skor", "Peringkat berdasarkan nilai rata-rata."],
  ["peta", "Peta Level", "Pilih ruangan yang sudah terbuka."], ["catatan", "Catatan", "Panduan bermain."],
  ["survei", "Survei", "Bagikan pengalamanmu bermain."],
];

const primary = ["beranda", "peta", "koleksi", "biodata"];

function LibraryIcon({ name }) {
  return <i className={"library-icon " + name} aria-hidden="true"/>;
}

function Sidebar({ page, buka, logout }) {
  const [more, setMore] = useState(!primary.includes(page));
  const toggle = useRef(null);
  const link = (id) => (
    <button key={id} className="navigasi-siswa" aria-current={page === id ? "page" : undefined}
      onClick={() => {
        setMore(!primary.includes(id) && !matchMedia("(max-width:740px)").matches);
        buka(id);
      }}>
      <Ikon nama={id}/>{id === "biodata" ? "Profil" : id === "peta" ? "Peta" : MENU.find(([k]) => k === id)[1]}
    </button>
  );
  return (
    <nav className="sisi" aria-label="Menu utama" onKeyDown={e => {
      if (e.key === "Escape" && more) { setMore(false); toggle.current.focus(); }
    }}>
      <div className="papan"><small>Selamat datang di</small><b>Perpustakaan</b><small>Monsakun</small></div>
      {primary.map(link)}
      <button className="navigasi-siswa" ref={toggle} aria-expanded={more} aria-controls="submenu"
        data-active={!primary.includes(page)} onClick={() => setMore(!more)}>
        <Ikon nama="lainnya"/>Lainnya
      </button>
      <div id="submenu" hidden={!more}>
        {["ringkasan", "misi", "skor", "catatan", "survei"].map(link)}
        <button onClick={logout}><Ikon nama="keluar"/>Keluar</button>
      </div>
      <div className="tips"><b>Tips hari ini</b>Baca model matematikanya dulu, baru pilih kartu.</div>
    </nav>
  );
}

// Dashboard siswa: navigasi, progres belajar, peta, koleksi, dan permainan.
export default function Siswa({ user, setUser, keluar }) {
  const { saved, write } = useStudentPlay();
  // State utama dashboard: halaman aktif, level, survei, papan skor, dan error.
  const [tour, setTour] = useState(() => saved.tour ? null : 0);
  const [page, setPage] = useState("beranda");
  const [levels, setLevels] = useState([]);
  const [survey, setSurvey] = useState(null);
  const [ranking, setRanking] = useState([]);
  const [saya, setSaya] = useState(null);
  const [rankingPage, setRankingPage] = useState(1);
  const [rankingMore, setRankingMore] = useState(false);
  const [main, setMain] = useState(null);
  const [error, setError] = useState("");
  const [konfirmasiKeluar, setKonfirmasiKeluar] = useState(false);
  const [petState, setPetState] = useState(() => companionState(user));
  const [pendingPet, setPendingPet] = useState(null);
  const [savingPet, setSavingPet] = useState(false);
  const [petError, setPetError] = useState("");
  const companion = PETS.find((pet) => pet.id === petState.id);
  const refresh = useRef(0);

  useEffect(() => {
    if (!konfirmasiKeluar) return;
    const tutupDenganEscape = (e) => { if (e.key === "Escape") setKonfirmasiKeluar(false); };
    window.addEventListener("keydown", tutupDenganEscape);
    return () => window.removeEventListener("keydown", tutupDenganEscape);
  }, [konfirmasiKeluar]);

  // Muat level dan leaderboard bersamaan; nomor request mengabaikan respons yang sudah kedaluwarsa.
  const muat = useCallback(() => {
    const request = ++refresh.current;
    Promise.all([api("/levels"), api(`/leaderboard?page=${rankingPage}`)])
      .then(([a, b]) => {
        if (request !== refresh.current) return;
        setPetState(a.companion); setLevels(a.levels); setSurvey(a.survey); setRanking(b.ranking); setSaya(b.me); setRankingMore(b.more); setError("");
      })
      .catch((e) => {
        if (request === refresh.current) e.status === 401 ? keluar() : setError(e.message);
      });
  }, [rankingPage]);
  useEffect(muat, [muat]);

  function closeTour(restoreFocus = true) {
    if (tour === null) return;
    setTour(null);
    write("tour", "1");
    if (restoreFocus) {
      const selector = tourSteps[tour].target;
      requestAnimationFrame(() => {
        const target = document.querySelector(selector);
        const control = target?.matches("button") ? target : target?.querySelector("button:not(:disabled)");
        (control ?? document.querySelector(".navigasi-siswa[aria-current]"))?.focus();
      });
    }
  }

  function advanceTour() {
    if (tour === tourSteps.length - 1) return closeTour();
    window.scrollTo(0, 0);
    setTour(tour + 1);
    setPage(tourSteps[tour + 1].page);
  }

  // Mulai level kecuali ada survei wajib yang harus diselesaikan lebih dulu.
  function startLevel(level) {
    if (survey?.required) return buka("survei");
    closeTour(false);
    setMain(level);
  }

  function buka(halaman) {
    // Tutup tutorial, pindah menu, kembali ke atas, lalu segarkan data dashboard.
    closeTour(false);
    window.scrollTo(0, 0);
    setPage(halaman);
    muat();
  }

  // Simpan pilihan teman ke server dan perbarui data yang terlihat di dashboard.
  async function savePet(pet) {
    setSavingPet(true);
    setPetError("");
    try {
      const data = await api("/companion", "PUT", { id: pet.id, revision: petState.revision });
      ++refresh.current;
      setPetState(data.companion);
      setPendingPet(null);
      muat();
    } catch (e) {
      setPetError(e.message);
      setPendingPet(null);
      muat();
    } finally {
      setSavingPet(false);
    }
  }

  if (main) {
    return <Game key={main} companion={companion} level={main} karakter={user.karakter} adaLanjut={levels.some((l) => l.level === main + 1)}
      selesai={(lanjut) => { muat(); setMain(lanjut || null); if (!lanjut) setPage("peta"); }} />;
  }

  const skor = saya?.skor ?? levels.reduce((n, l) => n + l.skor, 0);
  const tuntas = levels.filter((l) => l.done === l.total).length;
  const soalSelesai = levels.reduce((n, l) => n + l.done, 0);
  const totalSoal = levels.reduce((n, l) => n + l.total, 0);
  const berikut = levels.find((l) => l.terbuka && l.done < l.total) || levels[0];
  const bintang = levels.reduce((n, l) => n + l.bintang, 0);
  const rata = saya ? saya.rata.toFixed(1) : "0";
  const [, judul, sub] = MENU.find((m) => m[0] === page);

  return (
    <div className="dasbor beranda-piksel" data-page={page} data-tour={tour ?? undefined}>
      <Sidebar page={page} buka={buka} logout={() => setKonfirmasiKeluar(true)} />
      <main className="isi">
        {page === "peta" ? <h1 className="map-title" tabIndex={-1}>{judul}</h1> : <header className={page === "beranda" ? "banner" : "banner chapter-banner"}>
          {PAGE_ART[page] && <img className="chapter-art" src={`/img/i_${PAGE_ART[page]}.png`} alt="" />}
          {page === "beranda" && <LibraryIcon name="books"/>}
          <div className="kotak"><h1>{page === "beranda" ? `Selamat datang, ${user.nama}!` : judul}</h1><div>{sub}</div></div>
          <div className="kotak info">
            {page !== "beranda" && <Companion pet={companion} />}
            <div>Kelas {user.kelas || "-"}<br />Peringkat #{saya?.peringkat ?? "-"}<br />Rata-rata {rata}</div>
            <img src={gambarKarakter(user.karakter)} alt="Karaktermu" />
          </div>
        </header>}
        <div className="konten" key={page}>
          {tour !== null && <StudentTour key={tour} step={tour} pet={companion} next={advanceTour} close={closeTour} />}
          {error && <p className="error" role="alert">{error}</p>}

          {page === "beranda" && (
            <div className="home-grid">
              {berikut && (
                <section className="home-quest">
                  <div>
                    <p className="home-label"><LibraryIcon name="lantern"/>Level {berikut.level} · Petualangan pecahan</p>
                    <h2>{RUANG[berikut.level - 1]?.[0] || `Level ${berikut.level}`}</h2>
                    <progress className="quest-progress" aria-label="Progres level" value={berikut.done} max={berikut.total || 1} />
                    <p>{berikut.done} dari {berikut.total} soal selesai</p>
                    <button className="pixel-button" onClick={() => startLevel(berikut.level)}>
                      {berikut.done ? "Lanjutkan" : "Mulai"} level <span aria-hidden="true">→</span>
                    </button>
                  </div>
                  <div className="reading-room">
                    <Companion pet={companion} />
                  </div>
                </section>
              )}
              <section className="home-pets">
                <h2><LibraryIcon name="paw"/>{companion ? "Teman petualanganmu" : "Pilih temanmu"}</h2>
                <p aria-live="polite">{companion ? `${companion.label} siap menemanimu.` : "Siapa yang mau kamu ajak belajar?"}</p>
                <div className="pet-choices">
                  {PETS.map((pet) => (
                    <button key={pet.id} aria-pressed={companion?.id === pet.id} disabled={savingPet || (companion && companion.id !== pet.id && petState.switches < 1)}
                      onClick={() => { if (!companion) savePet(pet); else if (pet.id !== companion.id) setPendingPet(pet); }}>
                      <span className="pet-sprite" aria-hidden="true" style={{ backgroundImage: `url(/img/dashboard/mameya/${pet.id}.png)` }} />
                      <span>{companion?.id === pet.id && "✓ "}{pet.label}</span>
                    </button>
                  ))}
                </div>
                {companion && <p className="switch-balance">{petState.switches
                  ? `Kesempatan ganti teman: ${petState.switches}`
                  : "Dapatkan bintang baru untuk mengganti teman."}</p>}
                {pendingPet && <div className="switch-confirm">
                  <p>Pakai 1 kesempatan untuk memilih {pendingPet.label}? Bintang levelmu tetap sama.</p>
                  <button disabled={savingPet} onClick={() => savePet(pendingPet)}>Ya, ganti</button>
                  <button disabled={savingPet} onClick={() => setPendingPet(null)}>Batal</button>
                </div>}
                {petError && <p role="alert" className="error">{petError}</p>}
              </section>
              <section className="home-progress">
                <h2>Petualanganmu sejauh ini</h2>
                <dl>{[["Soal selesai", soalSelesai, "scroll"], ["Level tuntas", tuntas, "trophy"], ["Bintang", bintang, "star"]].map(([label, value, icon]) =>
                  <div key={label}><dt>{label}</dt><dd><LibraryIcon name={icon}/>{value}</dd></div>)}</dl>
              </section>
              <nav className="home-links" aria-label="Aksi siswa">
                {[[ "catatan", "Cara bermain"], ["peta", "Pilih level"], ["koleksi", "Lihat koleksi"]].map(([id,label]) =>
                  <button key={id} onClick={() => buka(id)}><LibraryIcon name={id}/>{label}<span aria-hidden="true">→</span></button>)}
              </nav>
            </div>
          )}

          {page === "biodata" && <Biodata user={user} setUser={setUser} />}

          {page === "ringkasan" && (
            <section className="kartu">
              <div className="angka">
                <div>Bintang<b>{bintang} / {levels.length * 3}</b></div>
                <div>Level tuntas<b>{tuntas} / {levels.length}</b></div>
                <div>Soal selesai<b>{soalSelesai} / {totalSoal}</b></div>
                <div>Total poin<b>{skor}</b></div><div>Rata-rata<b>{rata}</b></div>
              </div>
              <table><thead><tr><th>Level</th><th>Soal</th><th>Poin</th><th>Bintang</th></tr></thead>
                <tbody>{levels.map((l) => (
                  <tr key={l.level}><td>{l.level}. {RUANG[l.level - 1][0]}</td><td>{l.done}/{l.total}</td><td>{l.skor}</td><td>{"★".repeat(l.bintang) || "-"}</td></tr>
                ))}</tbody></table>
            </section>
          )}

          {page === "misi" && (
            <section className="kartu">
              {[["Selesaikan 10 soal pertama", saya?.selesai ?? soalSelesai, 10], ["Selesaikan 20 soal", saya?.selesai ?? soalSelesai, 20], ["Tuntaskan 3 level", tuntas, 3],
                ["Kumpulkan 12 bintang", bintang, 12], ["Selesaikan semua soal", soalSelesai, totalSoal || 1]].map(([nama, v, max]) => (
                <div key={nama}>
                  <div className="baris"><b>{nama}</b><span>{Math.min(v, max)} / {max}</span></div>
                  <progress value={Math.min(v, max)} max={max} />
                </div>
              ))}
            </section>
          )}

          {page === "koleksi" && <Wardrobe pet={companion} levels={levels} />}
          {page === "koleksi" && (
            <section className="kartu koleksi">
              {[["Buku", "books"], ["Lilin", "candle"], ["Labu", "pumpkin"], ["Tengkorak", "skull"], ["Bulan", "moon"]].map(([nama, f], i) => (
                <figure key={f} className={tuntas >= i + 1 ? "" : "terkunci"}>
                  <img src={`/img/i_${f}.png`} alt="" /><figcaption>{nama}<br />{tuntas >= i + 1 ? "Didapat" : `Tuntaskan ${i + 1} level`}</figcaption>
                </figure>
              ))}
            </section>
          )}

          {page === "skor" && <>
            <Podium ranking={ranking} firstPage={rankingPage === 1} />
            <Pagination page={rankingPage} more={rankingMore} change={setRankingPage} />
          </>}

          {page === "peta" && (
            <Castle levels={levels} pet={companion} start={startLevel} touring={tour !== null} />
          )}

          {page === "survei" && ((survey?.required || survey?.early) ?
            <StudentSurvey key={(survey.required ?? survey.early).id} survey={survey.required ?? survey.early}
              companion={companion} onSubmit={(next) => { ++refresh.current; setSurvey(next); }} /> :
            <section className="kartu survey-card" role="status">
              {!survey ? error || "Memuat survei…" : survey.earlyAnswered ? "Terima kasih sudah berbagi pengalamanmu!" : "Belum ada survei yang perlu diisi."}
            </section>)}
          {page === "catatan" && <Tutorial karakter={user.karakter} replayTour={() => {
            setTour(0);
            setPage("beranda");
            window.scrollTo(0, 0);
          }} />}
          {page === "catatan" && (
            <section className="kartu">
              <h2>Poin dan peringkat</h2>
              <p><b>Poin per soal.</b> Benar pada percobaan ke-1: 100, ke-2: 80, ke-3: 60, ke-4 dan seterusnya: 40.</p>
              <p><b>Bonus waktu.</b> +{BONUS_WAKTU} jika benar pada percobaan pertama dalam waktu kurang dari {BATAS_DETIK} detik.</p>
              <p><b>Streak.</b> Setelah 3 soal beruntun benar pada percobaan pertama, soal berikutnya dikali 1,2.</p>
              <p><b>Bobot level.</b> Level 1-2 dikali 1, Level 3-4 dikali 1,5, Level 5 dikali 2.</p>
              <p><b>Ranking.</b> Nilai rata-rata = total poin dibagi soal selesai. Semua siswa terdaftar masuk ranking. Jika belum menyelesaikan soal, nilai rata-rata adalah 0.</p>
            </section>
          )}
        </div>
      </main>
      {konfirmasiKeluar && (
        <div className="lapisan-dialog" onMouseDown={(e) => { if (e.target === e.currentTarget) setKonfirmasiKeluar(false); }}>
          <section className="dialog-keluar" role="dialog" aria-modal="true" aria-labelledby="judul-dialog-keluar" aria-describedby="isi-dialog-keluar">
            <div className="dialog-ornamen"><Ikon nama="keluar" /></div>
            <h2 id="judul-dialog-keluar">Yakin ingin keluar?</h2>
            <p id="isi-dialog-keluar">Petualanganmu tersimpan. Kamu bisa masuk lagi kapan saja.</p>
            <div className="dialog-aksi">
              <button autoFocus onClick={() => setKonfirmasiKeluar(false)}>Tetap di sini</button>
              <button className="utama" onClick={keluar}>Ya, keluar</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

// Contoh L1-1. Hanya soal latihan ini yang disertakan di klien.
const KARTU_LATIHAN = [
  "Sebuah semangka dipotong jadi 4 bagian, tapi ukurannya beda-beda.",
  "Dina mengambil 4 bagian.",
  "Bagian semangka yang diambil Dina bernilai pecahan __.",
  "Sebuah semangka dipotong jadi 4 bagian sama besar.",
  "Dina mengambil 1 bagian.",
];
const URUTAN_LATIHAN = [3, 4, 2];

// Halaman catatan berisi petunjuk permainan dan latihan pecahan contoh tanpa poin.
function Tutorial({ karakter, replayTour }) {
  const [latihan, setLatihan] = useState(false);
  return (
    <section className="kartu panduan">
      <header className="pemandu">
        <img src="/img/i_books.png" alt="" />
        <div><h2>Cara bermain</h2><p>Ayo belajar melewati goblin penjaga!</p></div>
      </header>
      <ol className="langkah-panduan">
        <li>
          <div className="adegan-panduan">
            <img src={gambarKarakter(karakter)} alt="" /><span aria-hidden="true">→</span><img src="/img/goblin.png" alt="" />
          </div>
          <h3>1. Lewati lima tahap</h3><p>Kerjakan dua soal di setiap tahap. Soal dimulai dari yang paling mudah dan makin menantang.</p>
        </li>
        <li>
          <div className="contoh-kartu" aria-hidden="true"><span>4 bagian</span><span>Ambil 1</span><span>__</span></div>
          <h3>2. Susun cerita</h3><p>Baca misi. Pilih kartu yang cocok secara berurutan, lalu tekan Periksa susunan. Goblin menunggu di tahap terakhir.</p>
        </li>
        <li>
          <div className="contoh-pecahan" aria-hidden="true"><span />¼</div>
          <h3>3. Isi pecahan</h3><p>Satu dari empat bagian sama besar ditulis 1/4. Isi bagian kosong, lalu tekan Periksa jawaban.</p>
        </li>
      </ol>
      {latihan && <LatihanSemangka />}
      <div className="baris">
        {!latihan && <button className="utama" onClick={() => setLatihan(true)}>Coba latihan</button>}
        <button onClick={replayTour}>Ulangi tur</button>
      </div>
    </section>
  );
}

// Mini latihan lokal untuk mencoba menyusun cerita dan mengisi jawaban 1/4.
function LatihanSemangka() {
  const [susunan, setSusunan] = useState([]);
  const [tahap, setTahap] = useState("susun");
  const [isian, setIsian] = useState("");
  const [pesan, setPesan] = useState("");

  function ubahSusunan(baru) {
    setSusunan(baru);
    setPesan("");
  }

  function periksaSusunan() {
    if (URUTAN_LATIHAN.some((kartu, i) => susunan[i] !== kartu)) {
      setPesan("Coba lagi. Mulai dari semangka yang dipotong sama besar.");
      return;
    }
    setTahap("isi");
    setPesan("Susunan tepat! Berapa bagian yang diambil Dina?");
  }

  function periksaJawaban(e) {
    e.preventDefault();
    if (isian.replace(/\s/g, "") !== "1/4") {
      setPesan("Coba lagi. Tulis banyaknya bagian yang diambil di atas banyaknya bagian seluruhnya.");
      return;
    }
    setTahap("selesai");
    setPesan("Benar! Dina mengambil 1 dari 4 bagian sama besar.");
  }

  return (
    <section className="latihan-semangka">
      <h3>Latihan semangka</h3>
      <p>Susun cerita untuk pecahan 1/4. Latihan ini bebas poin.</p>
      {tahap === "susun" && <p>Pilih tiga kartu. Ketuk kartu dalam susunan untuk melepasnya.</p>}
      <ol className="susunan-latihan">
        {URUTAN_LATIHAN.map((_, i) => <li key={i}>
          {susunan[i] === undefined ? "Pilih kartu…" : tahap === "susun" ?
            <button onClick={() => ubahSusunan(susunan.filter((_, posisi) => posisi !== i))}>{KARTU_LATIHAN[susunan[i]]}</button> :
            KARTU_LATIHAN[susunan[i]]}
        </li>)}
      </ol>
      {tahap === "susun" && <>
        <div className="deretan">
          {KARTU_LATIHAN.map((kartu, i) => !susunan.includes(i) && (
            <button key={i} disabled={susunan.length === 3} onClick={() => ubahSusunan([...susunan, i])}>{kartu}</button>
          ))}
        </div>
        <button className="utama" disabled={susunan.length !== 3} onClick={periksaSusunan}>Periksa susunan</button>
      </>}
      {tahap === "isi" && <form className="baris" onSubmit={periksaJawaban}>
        <label className="field">Isi bagian yang kosong (__)
          <input autoFocus value={isian} maxLength={60} onChange={(e) => setIsian(e.target.value)} />
        </label>
        <button className="utama">Periksa jawaban</button>
      </form>}
      <p role="status">{pesan}</p>
      {tahap === "selesai" && <button onClick={() => {
        ubahSusunan([]); setIsian(""); setTahap("susun");
      }}>Ulangi latihan</button>}
    </section>
  );
}

const pixels = {
  beranda: "M5 0h2v1h1v1h1v1h1v1h1v1h1v2h-2v4H7V7H5v4H2V7H0V5h1V4h1V3h1V2h1V1h1z",
  peta: "M0 2h2V1h2v9H2v1H0zM5 1h2v1h1v9H6v-1H5zM9 2h1V1h2v9h-1v1H9z",
  koleksi: "M1 2h10v1h1v2H0V3h1zM0 6h5v2h2V6h5v5H0z",
  biodata: "M4 0h4v1h1v4H8v1H4V5H3V1h1zM3 7h6v1h2v3H1V8h2z",
  lainnya: "M0 5h3v3H0zM5 5h2v3H5zM9 5h3v3H9z",
  ringkasan: "M0 6h3v5H0zM4 3h3v8H4zM8 0h3v11H8z",
  misi: "M1 0h2v1h7v2H9v1h1v2H3v6H1z",
  skor: "M2 0h8v1h2v4h-2v1H8v1H7v2h2v2H3V9h2V7H4V6H2V5H0V1h2zM1 2v2h1V2zM10 2v2h1V2z",
  catatan: "M0 1h4v1h1v9H4v-1H0zM7 2h1V1h4v9H8v1H7z",
  survei: "M1 1h10v7H5l-3 3V8H1zM3 3v1h6V3zM3 5v1h4V5z",
  keluar: "M0 0h6v2H2v8h4v2H0zM4 5h4V3h1v1h1v1h1v2h-1v1H9v1H8V7H4z",
};
function Ikon({ nama }) {
  return <svg className="ikon-menu" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="currentColor" fillRule="evenodd" d={pixels[nama]}/>
  </svg>;
}

function Biodata({ user, setUser }) {
  const [f, setF] = useState(user);
  const [pesan, setPesan] = useState("");
  async function simpan(e) {
    e.preventDefault();
    try { const d = await api("/me", "PUT", f); setUser(d.user); setPesan("Biodata tersimpan."); }
    catch (err) { setPesan(err.message); }
  }
  const input = (k, label, bisa = true) => (
    <label className="field">{label}
      <input value={f[k] || ""} disabled={!bisa} maxLength={80} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <form className="kartu" onSubmit={simpan}>
      <div className="grid">
        {input("nama", "Nama")}{input("username", "NIS", false)}{input("kelas", "Kelas", false)}
        {input("hobi", "Hobi")}{input("cita", "Cita-cita")}{input("pelajaran", "Pelajaran favorit")}
      </div>
      <b>Pilih karaktermu</b>
      <div className="pilih">
        {KARAKTER.map(([nama], i) => (
          <button key={nama} type="button" aria-pressed={f.karakter === i} onClick={() => setF({ ...f, karakter: i })}>
            <img src={gambarKarakter(i)} alt="" />{nama}
          </button>
        ))}
      </div>
      <button className="utama">Simpan biodata</button>
      <p role="status">{pesan}</p>
    </form>
  );
}

export function Pagination({ page, more, change }) {
  if (page === 1 && !more) return null;
  return <nav aria-label="Halaman hasil">
    <button disabled={page === 1} onClick={() => change(page - 1)}>Sebelumnya</button>
    <span> Halaman {page} </span>
    <button disabled={!more} onClick={() => change(page + 1)}>Berikutnya</button>
  </nav>;
}

export function Podium({ ranking, firstPage = true }) {
  const baris = (r, ket) => (
    <div key={r.id ?? r.peringkat} className={r.saya ? "peringkat saya" : "peringkat"}>
      <span>{r.peringkat ?? "-"}</span><img src={gambarKarakter(r.karakter)} alt="" /><b>{r.nama}</b><span>{ket}</span>
    </div>
  );
  return (
    <section className="juara">
      <h2>Aula Juara</h2>
      {!ranking.length && firstPage && <p>Belum ada siswa terdaftar.</p>}
      {ranking.length > 0 && firstPage && (
        <div className="podium">
          {[1, 0, 2].map((i) => ranking[i] ? (
            <div key={ranking[i].id ?? ranking[i].peringkat}>
              <img src={gambarKarakter(ranking[i].karakter)} alt="" />
              <b>{ranking[i].nama}</b><span>rata-rata {ranking[i].rata}</span>
              <div className={`balok j${i + 1}`}>{i + 1}</div>
            </div>
          ) : <div key={i} />)}
        </div>
      )}
      {ranking.slice(firstPage ? 3 : 0).map((r) => baris(r, `rata-rata ${r.rata}`))}
    </section>
  );
}
