// menyediakan ruang guru untuk mengelola siswa dan bank soal serta meninjau skor dan hasil survei kelas
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { Ikon, Pagination, Podium } from "./Siswa.jsx";
import TeacherSurveyResults from "./TeacherSurveyResults.jsx";

const SISWA_KOSONG = { nama: "", password: "" };
import TeacherProblem from "./TeacherProblem.jsx";

const MENU_GURU = [
  ["siswa", "Data Siswa", "biodata", "books"],
  ["soal", "Bank Soal", "catatan", "books"],
  ["skor", "Peringkat", "skor", "moon"],
  ["survei", "Hasil Survei", "survei", "candle"],
];

export default function Guru({ user, keluar }) {
  const [tab, setTab] = useState("siswa");
  const [students, setStudents] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [surveys, setSurveys] = useState(null);
  const [cari, setCari] = useState("");
  const [level, setLevel] = useState(1);
  const [studentPage, setStudentPage] = useState(1);
  const [questionPage, setQuestionPage] = useState(1);
  const [loadedQuestionLevel, setLoadedQuestionLevel] = useState(null);
  const [studentMore, setStudentMore] = useState(false);
  const [questionMore, setQuestionMore] = useState(false);
  const [form, setForm] = useState(null);
  const [problem, setProblem] = useState(null);
  const [nextNumber, setNextNumber] = useState(null);
  const [questionEpoch, setQuestionEpoch] = useState(0);
  const addProblem = useRef(null);
  const [pesan, setPesan] = useState("");
  const [konfirmasiKeluar, setKonfirmasiKeluar] = useState(false);
  // simpan penanda permintaan terbaru untuk tabel siswa dan tabel soal
  const studentRequest = useRef(0);
  const questionRequest = useRef(0);

  // arahkan keluar ketika sesi habis dan tampilkan pesan untuk kesalahan lainnya
  const gagal = (e) => (e.status === 401 ? keluar() : setPesan(e.message));
  // mengambil halaman data siswa dan mengabaikan respons lama jika sudah ada permintaan yang lebih baru
  const muatSiswa = useCallback(async () => {
    const request = ++studentRequest.current;
    try {
      const result = await api(`/admin/students?search=${encodeURIComponent(cari)}&page=${studentPage}`);
      if (request !== studentRequest.current) return;
      if (!result.students.length && studentPage > 1) setStudentPage(studentPage - 1);
      setStudents(result.students);
      setStudentMore(result.more);
    } catch (error) { if (request === studentRequest.current) gagal(error); }
  }, [cari, studentPage]);
  // mengambil bank soal sesuai level dan halaman yang sedang dipilih
  const muatSoal = useCallback(async () => {
    const request = ++questionRequest.current;
    try {
      const result = await api(`/admin/questions?level=${level}&page=${questionPage}`);
      if (request !== questionRequest.current) return;
      if (!result.questions.length && questionPage > 1) setQuestionPage(questionPage - 1);
      setQuestions(result.questions);
      setNextNumber(result.nextNumber);
      setQuestionMore(result.more);
      setLoadedQuestionLevel(level);
    } catch (error) { if (request === questionRequest.current) gagal(error); }
  }, [level, questionPage]);
  // muat data sesuai tab agar halaman memakai data yang sedang diperlukan
  useEffect(() => { if (tab === "siswa" || tab === "skor") muatSiswa(); }, [muatSiswa, tab]);
  useEffect(() => { if (tab === "soal") muatSoal(); }, [muatSoal, tab, questionEpoch]);

  useEffect(() => {
    if (tab !== "survei") return;
    let active = true;
    api("/admin/surveys").then((result) => {
      if (active) setSurveys(result.surveys);
    }).catch((error) => {
      if (active) gagal(error);
    });
    return () => { active = false; };
  }, [tab]);

  const ubah = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const input = (k, label, extra = {}) => <label className="field">{label}<input value={form[k] ?? ""} onChange={ubah(k)} {...extra} /></label>;

  // menambah atau memperbarui akun siswa lalu memuat ulang tabel
  async function simpan(e) {
    e.preventDefault();
    try {
      await api(`/admin/students${form.id ? `/${form.id}` : ""}`, form.id ? "PUT" : "POST", form);
      setForm(null); setPesan("Data tersimpan.");
      muatSiswa();
    } catch (err) { gagal(err); }
  }

  // menutup keadaan editor yang aktif ketika guru berpindah menu
  function bukaTab(next) {
    if (next === tab) return;
    if (problem && !window.confirm("Keluar dari editor? Perubahan yang belum disimpan akan hilang.")) return;
    setProblem(null); setTab(next); setForm(null); setPesan(""); setCari(""); setStudentPage(1);
  }

  function tutupEditor() {
    setProblem(null);
    requestAnimationFrame(() => addProblem.current?.focus());
  }

  // menyegarkan bank soal setelah editor berhasil menyimpan perubahan
  function selesaiSoal(question, edited) {
    tutupEditor();
    setLevel(question.level);
    setLoadedQuestionLevel(null);
    setQuestionPage(1);
    setQuestionEpoch((value) => value + 1);
    setPesan(edited ? `Perubahan soal ${question.nomor} tersimpan.` : `Soal ${question.nomor} sudah tersedia untuk kelas ${user.kelas}.`);
  }
  // meminta konfirmasi sebelum menghapus siswa atau mengarsipkan soal
  async function hapus(jenis, id, nama) {
    const confirm = jenis === "students" ? `Hapus ${nama}? Data nilainya ikut terhapus.` : `Arsipkan ${nama}?`;
    if (!window.confirm(confirm)) return;
    try { await api(`/admin/${jenis}/${id}`, "DELETE"); jenis === "students" ? muatSiswa() : muatSoal(); }
    catch (err) { gagal(err); }
  }
  // mengambil seluruh halaman data skor untuk diekspor sebagai berkas csv
  async function unduh() {
    const semua = [];
    try {
      for (let page = 1; ; page++) {
        const result = await api(`/admin/students?search=${encodeURIComponent(cari)}&page=${page}`);
        semua.push(...result.students);
        if (!result.more) break;
      }
    } catch (error) { gagal(error); return; }
    // siapkan nilai csv dengan pengutipan dan cegah awalan tertentu dibaca sebagai rumus
    const aman = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const csv = [["Peringkat", "Nama", "Kelas", "Rata-rata", "Total poin", "Soal selesai", "Salah"],
      ...semua.map((s) => [s.peringkat, s.nama, s.kelas, s.rata, s.skor, s.selesai, s.salah])]
      .map((r) => r.map(aman).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = "nilai-monheroes.csv";
    a.click();
  }

  const [, title, , art] = MENU_GURU.find(([id]) => id === tab);

  return (
    <div className="dasbor beranda-piksel ruang-guru">
      <nav className="sisi" aria-label="Menu guru">
        <div className="papan"><small>Ruang</small><b>Guru</b><small>MonHeroes</small></div>
        {MENU_GURU.map(([id, label, icon]) => (
          <button key={id} className="navigasi-guru" aria-current={tab === id ? "page" : undefined}
            onClick={() => bukaTab(id)}><Ikon nama={icon}/>{label}</button>
        ))}
        <button onClick={() => {
          if (!problem || window.confirm("Keluar dari editor? Perubahan yang belum disimpan akan hilang.")) setKonfirmasiKeluar(true);
        }}><Ikon nama="keluar"/>Keluar</button>
      </nav>
      <main className="isi">
        <header className="banner chapter-banner">
          <img className="chapter-art" src={`/img/i_${art}.png`} alt=""/>
          <div className="kotak"><h1>{title}</h1><div>Ruang Guru · Kelas {user.kelas}</div></div>
        </header>
        <div key={tab} className="konten lebar konten-guru">
          {pesan && <p className="status-guru" role="status">{pesan}</p>}
          {problem && <TeacherProblem initial={problem} kelas={user.kelas} onClose={tutupEditor}
            onSave={selesaiSoal} onExpired={keluar}/>}

          {form && (
            <form className="kartu" onSubmit={simpan}>
              <h2>{form.id ? "Ubah siswa" : "Tambah siswa"}</h2>
              <div className="grid">
                {input("nama", "Nama", { required: true, maxLength: 80 })}
                <label className="field">Kelas<input value={user.kelas} readOnly /></label>
                {input("password", form.id ? "Sandi baru (boleh kosong)" : "Kata sandi (min. 6)", { type: "password", autoComplete: "new-password" })}
              </div>
              <div className="baris"><button className="utama">Simpan</button><button type="button" onClick={() => setForm(null)}>Batal</button></div>
            </form>
          )}

          {/* tab siswa menyediakan pencarian dan pengelolaan akun kelas */}
          {tab === "siswa" && (
            <section className="kartu">
              <div className="baris">
                <input aria-label="Cari siswa" placeholder="Cari nama siswa" value={cari} onChange={(e) => { setCari(e.target.value); setStudentPage(1); }} />
                <button onClick={() => setForm(SISWA_KOSONG)}>Tambah siswa</button>
                <button onClick={unduh}>Unduh nilai (CSV)</button>
              </div>
              <div className="gulir"><table>
                <thead><tr><th>#</th><th>Nama</th><th>Kelas</th><th>Rata-rata</th><th>Total</th><th>Selesai</th><th>Salah</th><th>Aksi</th></tr></thead>
                <tbody>{students.map((s) => (
                  <tr key={s.id}><td>{s.peringkat ?? "-"}</td><td>{s.nama}</td><td>{s.kelas}</td><td>{s.rata}</td><td>{s.skor}</td><td>{s.selesai}</td><td>{s.salah}</td>
                    <td><button onClick={() => setForm({ ...s, password: "" })}>Ubah</button> <button onClick={() => hapus("students", s.id, s.nama)}>Hapus</button></td></tr>
                ))}</tbody>
              </table></div>
              <Pagination page={studentPage} more={studentMore} change={setStudentPage} />
            </section>
          )}

          {/* bank soal menampilkan soal per level dengan tindakan ubah dan arsip */}
          {tab === "soal" && !problem && (
            <section className="kartu">
              <div className="baris">
                <div className="pilih-level" role="group" aria-label="Pilih level soal">
                  <b>Level</b>
                  {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => <button key={n} type="button"
                    aria-pressed={level === n} onClick={() => {
                      setLevel(n); setQuestionPage(1); setLoadedQuestionLevel(null); setForm(null);
                    }}>{n}</button>)}
                </div>
                <button className="utama" ref={addProblem} disabled={loadedQuestionLevel !== level}
                  onClick={() => { setPesan(""); setProblem({ level, nomor: nextNumber ?? "", topik: "", model: "", jawaban: "" }); }}>+ Tambah soal</button>
              </div>
              {loadedQuestionLevel !== level && !pesan && <p role="status">Memuat soal…</p>}
              {loadedQuestionLevel === level && !questions.length && <p>Belum ada soal di level ini.</p>}
              {loadedQuestionLevel === level && questions.length > 0 && <div className="gulir"><table>
                <thead><tr><th>No</th><th>Misi</th><th>Jawaban</th><th>Kartu</th><th>Salah</th><th>Aksi</th></tr></thead>
                <tbody>{questions.filter((q) => q.level === level).map((q) => (
                  <tr key={q.id}><td>{q.nomor}</td><td>{q.model}</td><td>{q.jawaban}</td>
                    <td><ol>{q.cards.map((c, i) => <li key={i}>{c}</li>)}</ol></td><td>{q.salah}</td>
                    <td><button onClick={() => { setPesan(""); setProblem(q); }}>Ubah</button>{" "}
                      <button onClick={() => hapus("questions", q.id, `soal nomor ${q.nomor}`)}>Arsipkan</button></td></tr>
                ))}</tbody>
              </table></div>}
              <Pagination page={questionPage} more={questionMore} change={setQuestionPage} />
            </section>
          )}

          {/* tab survei menampilkan distribusi jawaban siswa */}
          {tab === "survei" && (
            <TeacherSurveyResults surveys={surveys} error={pesan} />
          )}
          {/* tab skor menyediakan rekap siswa dan tombol ekspor */}
          {tab === "skor" && <>
            <Podium ranking={students} firstPage={studentPage === 1} />
            <Pagination page={studentPage} more={studentMore} change={setStudentPage} />
          </>}
        </div>
      </main>
      {konfirmasiKeluar && (
        <div className="lapisan-dialog" onMouseDown={(e) => { if (e.target === e.currentTarget) setKonfirmasiKeluar(false); }}>
          <section className="dialog-keluar" role="dialog" aria-modal="true" aria-labelledby="judul-dialog-keluar-guru" aria-describedby="isi-dialog-keluar-guru">
            <div className="dialog-ornamen" aria-hidden="true">↪</div>
            <h2 id="judul-dialog-keluar-guru">Yakin ingin keluar?</h2>
            <p id="isi-dialog-keluar-guru">Kamu bisa masuk lagi kapan saja.</p>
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
