// mengatur navigasi dan data dasbor siswa serta menghubungkan permainan dengan peta dan halaman pendukung
import Castle from "./Castle.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Companion from "./Companion.jsx";
import PuzzleCards from "./PuzzleCards.jsx";
import { playCue } from "./sounds.js";
import AnswerChoices from "./AnswerChoices.jsx";
import { PETS, companionState } from "../shared/companions.js";
import Game from "./Game.jsx";
import { StudentSurveyPage } from "./StudentSurvey.jsx";
import { DiamondMissions, Diamonds, StudentDiamonds } from "./StudentDiamonds.jsx";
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

// menyajikan navigasi dasbor termasuk menu tambahan untuk layar sempit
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

export default function Siswa({ user, setUser, keluar, showOnboarding }) {
  const [tour, setTour] = useState(() => showOnboarding ? 0 : null);
  // simpan halaman aktif ringkasan progres dan keadaan papan peringkat pada dasbor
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
  // pisahkan teman yang tersimpan dari pilihan yang masih menunggu konfirmasi
  const [petState, setPetState] = useState(() => companionState(user));
  const [pendingPet, setPendingPet] = useState(null);
  const [savingPet, setSavingPet] = useState(false);
  const [petError, setPetError] = useState("");
  const companion = PETS.find((pet) => pet.id === petState.id);
  const refresh = useRef(0);

  useEffect(() => {
    // pasang pendengar tombol escape hanya selama konfirmasi keluar tampil
    if (!konfirmasiKeluar) return;
    const tutupDenganEscape = (e) => { if (e.key === "Escape") setKonfirmasiKeluar(false); };
    window.addEventListener("keydown", tutupDenganEscape);
    return () => window.removeEventListener("keydown", tutupDenganEscape);
  }, [konfirmasiKeluar]);

  // memuat ulang level dan informasi teman serta membatalkan hasil permintaan yang sudah usang
  const muat = useCallback(() => {
    const request = ++refresh.current;
    // minta ringkasan level dan papan peringkat secara bersamaan agar tampilan siap dalam satu pembaruan
    Promise.all([api("/levels"), api(`/leaderboard?page=${rankingPage}`)])
      .then(([a, b]) => {
        // abaikan respons jika pemuatan baru sudah dimulai
        if (request !== refresh.current) return;
        setPetState(a.companion); setLevels(a.levels); setSurvey(a.survey); setRanking(b.ranking); setSaya(b.me); setRankingMore(b.more); setError("");
      })
      .catch((e) => {
        if (request === refresh.current) e.status === 401 ? keluar() : setError(e.message);
      });
  }, [rankingPage]);
  useEffect(muat, [muat]);

  // menutup tur dan dapat mengembalikan fokus ke tombol pembukanya
  function closeTour(restoreFocus = true) {
    if (tour === null) return;
    setTour(null);
    if (restoreFocus) {
      const selector = tourSteps[tour].target;
      requestAnimationFrame(() => {
        const target = document.querySelector(selector);
        // pilih tombol dalam area yang disorot atau kembali ke tombol navigasi aktif
        const control = target?.matches("button") ? target : target?.querySelector("button:not(:disabled)");
        (control ?? document.querySelector(".navigasi-siswa[aria-current]"))?.focus();
      });
    }
  }

  // membuka halaman sasaran untuk langkah panduan berikutnya
  function advanceTour() {
    if (tour === tourSteps.length - 1) return closeTour();
    window.scrollTo(0, 0);
    setTour(tour + 1);
    setPage(tourSteps[tour + 1].page);
  }

  // menetapkan level yang akan dimainkan setelah siswa memilih ruang
  function startLevel(level) {
    // arahkan siswa ke survei wajib sebelum membuka permainan
    if (survey?.required) return buka("survei");
    closeTour(false);
    setMain(level);
  }

  // berpindah halaman dasbor dan mengembalikan gulir ke bagian atas
  function buka(halaman) {
    closeTour(false);
    window.scrollTo(0, 0);
    setPage(halaman);
    muat();
  }

  // menyimpan pilihan teman dengan nomor revisi agar perubahan lama tidak menimpa pilihan terbaru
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

  // tampilkan permainan sebagai layar tersendiri dan muat ulang dasbor ketika selesai
  if (main) {
    return <Game key={main} companion={companion} level={main} karakter={user.karakter} adaLanjut={levels.some((l) => l.level === main + 1)}
      selesai={(lanjut) => { muat(); setMain(lanjut || null); if (!lanjut) setPage("peta"); }} />;
  }

  // menyiapkan angka ringkasan dari papan peringkat atau data level yang tersedia
  const skor = saya?.skor ?? levels.reduce((n, l) => n + l.skor, 0);
  const tuntas = levels.filter((l) => l.done === l.total).length;
  const soalSelesai = levels.reduce((n, l) => n + l.done, 0);
  const totalSoal = levels.reduce((n, l) => n + l.total, 0);
  // sarankan level terbuka pertama yang belum selesai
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
          {tour !== null && <StudentTour key={tour} step={tour} pet={companion} next={advanceTour} close={closeTour}>
            {tour === tourSteps.length - 1 && <LatihanKelompok selesai={advanceTour} />}
          </StudentTour>}
          {error && <p className="error" role="alert">{error}</p>}

          {/* beranda merangkum misi berikutnya pilihan teman dan kemajuan siswa */}
          {page === "beranda" && (
            <div className="home-grid">
              {berikut && (
                <section className="home-quest">
                  <div>
                    <p className="home-label"><LibraryIcon name="lantern"/>Level {berikut.level} · Petualangan matematika</p>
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

          {page === "biodata" && <StudentDiamonds>{(rewards, pending, change) =>
            <Biodata user={user} setUser={setUser} rewards={rewards} pending={pending}
              beli={karakter => change("/rewards/characters", { karakter })} />
          }</StudentDiamonds>}

          {/* ringkasan menampilkan progres tiap level dan pencapaian keseluruhan */}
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

          {page === "misi" && <DiamondMissions />}

          {/* lemari dan koleksi menampilkan aksesori serta pencapaian perjalanan */}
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

          {/* papan peringkat membandingkan hasil siswa dalam kelas */}
          {page === "skor" && <>
            <Podium ranking={ranking} firstPage={rankingPage === 1} />
            <Pagination page={rankingPage} more={rankingMore} change={setRankingPage} />
          </>}

          {/* peta menyediakan pintu masuk ke ruangan yang tersedia */}
          {page === "peta" && (
            <Castle levels={levels} pet={companion} start={startLevel} touring={tour !== null} />
          )}

          {/* halaman survei menyediakan akses ke pertanyaan yang belum dijawab */}
          {page === "survei" && <StudentSurveyPage status={survey} error={error} companion={companion}
            onSubmit={(next) => { ++refresh.current; setSurvey(next); }} />}
          {/* catatan menggabungkan panduan latihan dan tombol untuk membuka tur */}
          {page === "catatan" && <Tutorial karakter={user.karakter} />}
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

const SOAL_LATIHAN = { model: "Jumlah pensil dalam 3 kotak", slot: 3, cards: [
  "Hitung 3 + 4.",
  "Ada 3 kotak. Tiap kotak berisi 4 pensil.",
  "Jumlah semua pensil adalah __.",
  "Hitung 4 + 4 + 4.",
  "Hitung 3 × 4.",
] };
// siapkan dua susunan yang dapat diterima pada contoh di halaman catatan
const URUTAN_LATIHAN = [[1, 3, 2], [1, 4, 2]];
const PILIHAN_LATIHAN = ["7", "12", "16"];

// menampilkan langkah bermain dan menyertakan latihan contoh
function Tutorial({ karakter }) {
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
          <div className="contoh-kartu" aria-hidden="true"><span>3 kotak</span><span>4 pensil per kotak</span><span>__</span></div>
          <h3>2. Susun cerita</h3><p>Baca misi. Pilih kartu yang cocok secara berurutan, lalu tekan Periksa susunan. Goblin menunggu di tahap terakhir.</p>
        </li>
        <li>
          <div className="contoh-kartu" aria-hidden="true">{[1, 2, 3].map((i) => <span key={i}>●●●●</span>)}</div>
          <h3>3. Pilih jawaban</h3><p>Tiga kelompok berisi empat pensil menghasilkan 12 pensil. Pilih satu dari tiga jawaban untuk bagian kosong, lalu tekan Periksa jawaban.</p>
        </li>
      </ol>
      {latihan && <LatihanKelompok />}
      {!latihan && <div className="baris"><button className="utama" onClick={() => setLatihan(true)}>Coba latihan</button></div>}
    </section>
  );
}

// memberi kesempatan mencoba susunan kartu dan jawaban langsung di catatan
function LatihanKelompok({ selesai }) {
  const [susunan, setSusunan] = useState([]);
  const [tahap, setTahap] = useState("susun");
  const [isian, setIsian] = useState("");
  const [pesan, setPesan] = useState("");

  const isiSlot = Array.from({ length: SOAL_LATIHAN.slot }, (_, i) => susunan[i] ?? null);

  // nilai susunan latihan dari urutan contoh di komponen
  function periksaSusunan() {
    if (!URUTAN_LATIHAN.some((urutan) => urutan.every((kartu, i) => susunan[i] === kartu))) {
      playCue("retry");
      setPesan("Coba lagi. Mulai dari cerita tiga kotak pensil.");
      return;
    }
    playCue("arranged");
    setTahap("isi");
    setPesan("Susunan tepat! Berapa jumlah pensilnya?");
  }

  // cocokkan jawaban contoh dan tampilkan tanggapan tanpa mencatat progres permainan
  function periksaJawaban(e) {
    e.preventDefault();
    if (!isian) {
      setPesan("Pilih jawabanmu dulu.");
      return;
    }
    if (isian !== "12") {
      playCue("retry");
      setPesan("Coba lagi. Hitung empat pensil untuk setiap kotak.");
      return;
    }
    playCue("correct");
    setTahap("selesai");
    setPesan("Benar! Jumlahnya 12 pensil.");
  }

  return (
    <section className="latihan-kelompok">
      <h3>Latihan kotak pensil</h3>
      <p>Ketuk atau seret tiga kartu ke kotak. Latihan ini bebas poin.</p>
      <PuzzleCards q={SOAL_LATIHAN} isiSlot={isiSlot} setSusunan={setSusunan}
        assembled={tahap !== "susun"} solved={tahap === "selesai"}
        busy={isiSlot.includes(null)} onCheck={periksaSusunan} onMove={() => setPesan("")}>
        {tahap === "isi" && <form className="answer-form" onSubmit={periksaJawaban}>
          <AnswerChoices options={PILIHAN_LATIHAN} value={isian} onChange={setIsian} />
          <button className="utama">Periksa jawaban</button>
        </form>}
      </PuzzleCards>
      <p role="status">{pesan}</p>
      {tahap === "selesai" && (selesai ?
        <button type="button" className="utama" onClick={selesai}>Siap!</button> :
        <button type="button" onClick={() => {
          setSusunan([]); setPesan(""); setIsian(""); setTahap("susun");
        }}>Ulangi latihan</button>)}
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
export function Ikon({ nama }) {
  return <svg className="ikon-menu" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="currentColor" fillRule="evenodd" d={pixels[nama]}/>
  </svg>;
}

// menampilkan profil siswa dan menyimpan perubahan melalui api
function Biodata({ user, setUser, rewards, pending, beli }) {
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
        {input("nama", "Nama")}{input("kelas", "Kelas", false)}
        {input("hobi", "Hobi")}{input("cita", "Cita-cita")}{input("pelajaran", "Pelajaran favorit")}
      </div>
      <div className="baris character-heading">
        <b>Pilih karaktermu</b>
        <span className="diamond-balance" role="status">Saldo <Diamonds amount={rewards.balance} /></span>
      </div>
      <div className="pilih diamond-characters">
        {KARAKTER.map(([nama], i) => rewards.owned.includes(i) ? (
          <button key={nama} type="button" aria-pressed={f.karakter === i} onClick={() => setF({ ...f, karakter: i })}>
            <img src={gambarKarakter(i)} alt="" />{nama}
          </button>
        ) : (
          <button key={nama} type="button" className="character-locked"
            disabled={pending || rewards.balance < rewards.price} onClick={() => beli(i)}
            aria-label={`Beli ${nama}, ${rewards.price} berlian, terkunci`}>
            <img src={gambarKarakter(i)} alt="" />
            {nama}<span>{rewards.balance >= rewards.price ? "Beli karakter" : "Terkunci"}</span><Diamonds amount={rewards.price} />
          </button>
        ))}
      </div>
      <button className="utama">Simpan biodata</button>
      <p role="status">{pesan}</p>
    </form>
  );
}

// menampilkan pengendali pindah halaman pada daftar yang dibagi server
export function Pagination({ page, more, change }) {
  if (page === 1 && !more) return null;
  return <nav aria-label="Halaman hasil">
    <button disabled={page === 1} onClick={() => change(page - 1)}>Sebelumnya</button>
    <span> Halaman {page} </span>
    <button disabled={!more} onClick={() => change(page + 1)}>Berikutnya</button>
  </nav>;
}

// menampilkan posisi teratas pada halaman pertama dan daftar peringkat siswa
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
