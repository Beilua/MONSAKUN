import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { Pagination, Podium } from "./Siswa.jsx";

const SISWA_KOSONG = { username: "", nama: "", password: "" };
const SOAL_KOSONG = { level: 1, nomor: 11, topik: "", model: "", jawaban: "", terima: "", cards: "", solutions: "1,2,3" };

// Dashboard guru untuk data siswa, bank soal, peringkat, dan rekap survei.
export default function Guru({ user, keluar }) {
  // Tab aktif dan data yang ditampilkan; pagination membatasi hasil per halaman.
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
  const [pesan, setPesan] = useState("");
  const [konfirmasiKeluar, setKonfirmasiKeluar] = useState(false);
  const studentRequest = useRef(0);
  const questionRequest = useRef(0);

  const gagal = (e) => (e.status === 401 ? keluar() : setPesan(e.message));
  // Ambil daftar siswa sesuai pencarian dan halaman yang sedang dibuka.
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
  // Ambil soal berdasarkan level dan halaman; data lama diabaikan jika pilihan berubah.
  const muatSoal = useCallback(async () => {
    const request = ++questionRequest.current;
    try {
      const result = await api(`/admin/questions?level=${level}&page=${questionPage}`);
      if (request !== questionRequest.current) return;
      if (!result.questions.length && questionPage > 1) setQuestionPage(questionPage - 1);
      setQuestions(result.questions);
      setQuestionMore(result.more);
      setLoadedQuestionLevel(level);
    } catch (error) { if (request === questionRequest.current) gagal(error); }
  }, [level, questionPage]);
  useEffect(() => { if (tab === "siswa" || tab === "skor") muatSiswa(); }, [muatSiswa, tab]);
  useEffect(() => { if (tab === "soal") muatSoal(); }, [muatSoal, tab]);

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

  // Ubah teks soal menjadi array, lalu POST data baru atau PUT data yang diedit.
  async function simpan(e) {
    e.preventDefault();
    const jenis = tab === "siswa" ? "students" : "questions";
    let body = form;
    if (tab === "soal") {
      body = {
        ...form,
        terima: form.terima.split("\n").map((s) => s.trim()).filter(Boolean),
        cards: form.cards.split("\n").map((s) => s.trim()).filter(Boolean),
        // guru menulis nomor kartu mulai dari 1
        solutions: form.solutions.split("\n").filter((s) => s.trim()).map((s) => s.split(",").map((n) => Number(n) - 1)),
      };
    }
    try {
      await api(`/admin/${jenis}${form.id ? `/${form.id}` : ""}`, form.id ? "PUT" : "POST", body);
      setForm(null); setPesan("Data tersimpan.");
      tab === "siswa" ? muatSiswa() : muatSoal();
    } catch (err) { gagal(err); }
  }
  // Hapus siswa atau arsipkan soal setelah pengguna menyetujui dialog.
  async function hapus(jenis, id, nama) {
    const confirm = jenis === "students" ? `Hapus ${nama}? Data nilainya ikut terhapus.` : `Arsipkan ${nama}?`;
    if (!window.confirm(confirm)) return;
    try { await api(`/admin/${jenis}/${id}`, "DELETE"); jenis === "students" ? muatSiswa() : muatSoal(); }
    catch (err) { gagal(err); }
  }
  // Ambil seluruh halaman siswa dan susun sebagai file CSV untuk diunduh.
  async function unduh() {
    const semua = [];
    try {
      for (let page = 1; ; page++) {
        const result = await api(`/admin/students?search=${encodeURIComponent(cari)}&page=${page}`);
        semua.push(...result.students);
        if (!result.more) break;
      }
    } catch (error) { gagal(error); return; }
    const aman = (v) => `"${String(v ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const csv = [["Peringkat", "NIS", "Nama", "Kelas", "Rata-rata", "Total poin", "Soal selesai", "Salah"],
      ...semua.map((s) => [s.peringkat, s.username, s.nama, s.kelas, s.rata, s.skor, s.selesai, s.salah])]
      .map((r) => r.map(aman).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = "nilai-monsakun.csv";
    a.click();
  }

  return (
    <div className="dasbor">
      <nav className="sisi" aria-label="Menu guru">
        <div className="papan"><small>Ruang</small><b>Guru</b><small>Monsakun</small></div>
        {[["siswa", "Data Siswa"], ["soal", "Bank Soal"], ["skor", "Peringkat"], ["survei", "Hasil Survei"]].map(([k, l]) => (
          <button key={k} className="navigasi-guru" aria-current={tab === k ? "page" : undefined} onClick={() => { setTab(k); setForm(null); setPesan(""); setCari(""); setStudentPage(1); }}>{l}</button>
        ))}
        <button onClick={() => setKonfirmasiKeluar(true)}>Keluar</button>
      </nav>
      <main className="isi">
        <div key={tab} className="konten lebar konten-guru">
          <p role="status">{pesan}</p>

          {form && (
            <form className="kartu" onSubmit={simpan}>
              <h2>{form.id ? "Ubah" : "Tambah"} {tab === "siswa" ? "siswa" : "soal"}</h2>
              {tab === "siswa" ? (
                <div className="grid">
                  {input("username", "NIS", { required: true })}{input("nama", "Nama", { required: true })}
                  <label className="field">Kelas<input value={user.kelas} readOnly /></label>
                  {input("password", form.id ? "Sandi baru (boleh kosong)" : "Kata sandi (min. 6)", { type: "password", autoComplete: "new-password" })}
                </div>
              ) : (
                <>
                  <div className="grid">
                    {input("level", "Level (1-5)", { type: "number", min: 1, max: 5 })}{input("nomor", "Nomor", { type: "number", min: 1 })}
                    {input("model", "Misi untuk siswa", { required: true })}{input("jawaban", "Jawaban (ditampilkan)", { required: true })}{input("topik", "Topik")}
                  </div>
                  <label className="field">Kartu kalimat (satu baris satu kartu, sertakan pengecoh)<textarea rows={7} value={form.cards} onChange={ubah("cards")} /></label>
                  <label className="field">Isian __ yang diterima, satu baris satu jawaban<textarea rows={3} value={form.terima} onChange={ubah("terima")} /></label>
                  <label className="field">Kunci susunan: nomor kartu berurutan, satu baris satu susunan benar (contoh 1,2,3)<textarea rows={4} value={form.solutions} onChange={ubah("solutions")} /></label>
                </>
              )}
              <div className="baris"><button className="utama">Simpan</button><button type="button" onClick={() => setForm(null)}>Batal</button></div>
            </form>
          )}

          {tab === "siswa" && (
            <section className="kartu">
              <div className="baris">
                <input aria-label="Cari siswa" placeholder="Cari nama atau NIS" value={cari} onChange={(e) => { setCari(e.target.value); setStudentPage(1); }} />
                <button onClick={() => setForm(SISWA_KOSONG)}>Tambah siswa</button>
                <button onClick={unduh}>Unduh nilai (CSV)</button>
              </div>
              <div className="gulir"><table>
                <thead><tr><th>#</th><th>NIS</th><th>Nama</th><th>Kelas</th><th>Rata-rata</th><th>Total</th><th>Selesai</th><th>Salah</th><th>Aksi</th></tr></thead>
                <tbody>{students.map((s) => (
                  <tr key={s.id}><td>{s.peringkat ?? "-"}</td><td>{s.username}</td><td>{s.nama}</td><td>{s.kelas}</td><td>{s.rata}</td><td>{s.skor}</td><td>{s.selesai}</td><td>{s.salah}</td>
                    <td><button onClick={() => setForm({ ...s, password: "" })}>Ubah</button> <button onClick={() => hapus("students", s.id, s.nama)}>Hapus</button></td></tr>
                ))}</tbody>
              </table></div>
              <Pagination page={studentPage} more={studentMore} change={setStudentPage} />
            </section>
          )}

          {tab === "soal" && (
            <section className="kartu">
              <div className="baris">
                <div className="pilih-level" role="group" aria-label="Pilih level soal">
                  <b>Level</b>
                  {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => <button key={n} type="button"
                    aria-pressed={level === n} onClick={() => {
                      setLevel(n); setQuestionPage(1); setLoadedQuestionLevel(null); setForm(null);
                    }}>{n}</button>)}
                </div>
                <button disabled={loadedQuestionLevel !== level}
                  onClick={() => setForm({ ...SOAL_KOSONG, level, nomor: questionMore ? "" : Math.max(0, ...questions.map((q) => q.nomor)) + 1 })}>Tambah soal</button>
              </div>
              <div className="gulir"><table>
                <thead><tr><th>No</th><th>Misi</th><th>Jawaban</th><th>Kartu</th><th>Salah</th><th>Aksi</th></tr></thead>
                <tbody>{questions.filter((q) => q.level === level).map((q) => (
                  <tr key={q.id}><td>{q.nomor}</td><td>{q.model}</td><td>{q.jawaban}</td>
                    <td><ol>{q.cards.map((c, i) => <li key={i}>{c}</li>)}</ol></td><td>{q.salah}</td>
                    <td><button onClick={() => setForm({ ...q, terima: q.terima.join("\n"), cards: q.cards.join("\n"), solutions: q.solutions.map((s) => s.map((i) => i + 1).join(",")).join("\n") })}>Ubah</button>{" "}
                      <button onClick={() => hapus("questions", q.id, `soal nomor ${q.nomor}`)}>Arsipkan</button></td></tr>
                ))}</tbody>
              </table></div>
              <Pagination page={questionPage} more={questionMore} change={setQuestionPage} />
            </section>
          )}

          {tab === "survei" && (
            <section className="kartu">
              <h2>Hasil Survei Kelas {user.kelas}</h2>
              {!surveys && !pesan && <p>Memuat hasil survei…</p>}
              {surveys?.length === 0 && <p>Belum ada jawaban.</p>}
              {surveys?.map((survey) => (
                <section key={survey.id}>
                  <h3>{survey.id === "early" ? "Sebelum 5 soal" : survey.id === "final" ? "Akhir petualangan" : `${survey.id} soal selesai`}</h3>
                  <p>{survey.question} · {survey.counts.reduce((sum, count) => sum + count, 0)} jawaban</p>
                  <ul>{survey.options.map((option, index) => <li key={option}>{option} — {survey.counts[index]}</li>)}</ul>
                </section>
              ))}
            </section>
          )}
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
