// memandu guru mengisi informasi soal dan menyusun kartu sebelum meninjau serta menerbitkan soal
import { useEffect, useRef, useState } from "react";
import { aturanIsianValid } from "../server/nilai.js";
import { api } from "./api.js";
import AnswerChoices from "./AnswerChoices.jsx";

const steps = ["Detail soal", "Kartu dan jawaban", "Pratinjau"];

// mengubah isian editor menjadi aturan jawaban yang dipahami server
function acceptedRule(answer) {
  return answer.range ? `antara:${answer.lower.trim()}:${answer.upper.trim()}` : answer.text.trim();
}

// membaca aturan jawaban tersimpan kembali ke format formulir
function readAnswer(rule) {
  const [prefix, lower = "", upper = ""] = rule.split(":");
  return { range: prefix === "antara", lower, upper, text: prefix === "antara" ? "" : rule };
}

export default function TeacherProblem({ initial, kelas, onClose, onSave, onExpired }) {
  const [form, setForm] = useState(initial);
  // beri kartu identitas tetap supaya perubahan posisi daftar tidak mengubah rujukan susunan
  const [cards, setCards] = useState(() => (initial.cards ?? ["", "", ""]).map((text, id) => ({ id, text })));
  const [solutions, setSolutions] = useState(initial.solutions ?? [[]]);
  const [answers, setAnswers] = useState(() => (initial.terima ?? [""]).map(readAnswer));
  // gunakan pilihan ganda pada soal baru dan pertahankan jenis jawaban soal lama
  const [answerMode, setAnswerMode] = useState(initial.pilihan || !initial.id ? "choice" : "text");
  const [choices, setChoices] = useState(() => initial.pilihan ?? ["", "", ""]);
  const [correctChoice, setCorrectChoice] = useState(() => initial.pilihan?.indexOf(initial.jawaban) ?? -1);
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewAnswer, setPreviewAnswer] = useState(false);
  const heading = useRef(null);
  const nextCard = useRef(cards.length);
  // nomor permintaan membantu editor mengabaikan saran dari pilihan level yang sudah berubah
  const pendingNumber = useRef(0);
  const multipleChoice = answerMode === "choice";
  const choiceText = choices.map((choice) => choice.trim());
  // ambil jawaban dari opsi terpilih atau dari isian sesuai mode soal
  const correctAnswer = multipleChoice ? choiceText[correctChoice] ?? "" : form.jawaban.trim();

  // pindahkan fokus ke judul langkah agar perpindahan terbaca saat memakai papan ketik
  useEffect(() => { heading.current?.focus(); }, [step]);
  useEffect(() => () => { pendingNumber.current++; }, []);

  const update = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setMessage("");
  };

  // memuat saran nomor soal ketika guru memilih level
  async function selectLevel(value) {
    const level = Number(value);
    const request = ++pendingNumber.current;
    setForm((previous) => ({ ...previous, level, nomor: initial.id ? previous.nomor : "" }));
    setMessage("");
    // pertahankan nomor soal yang sudah ada saat guru mengedit soal
    if (initial.id) return;
    try {
      const data = await api(`/admin/questions?level=${level}&page=1&limit=1`);
      // gunakan saran server selama pilihan level masih sama dan nomor belum diisi
      if (request === pendingNumber.current) {
        setForm((previous) => ({ ...previous, nomor: previous.nomor || (data.nextNumber ?? "") }));
      }
    } catch (error) {
      if (request !== pendingNumber.current) return;
      if (error.status === 401) onExpired();
      else setMessage("Nomor otomatis tidak tersedia. Masukkan nomor soal sendiri.");
    }
  }

  // menghapus kartu dan membersihkan rujukannya dari semua susunan jawaban
  function removeCard(id) {
    setCards(cards.filter((card) => card.id !== id));
    setSolutions(solutions.map((order) => order.filter((key) => key !== id)));
    setMessage("");
  }

  // memilih atau melepas kartu pada salah satu susunan yang diterima
  function toggleCard(index, id) {
    setSolutions(solutions.map((order, i) => {
      if (i !== index) return order;
      return order.includes(id) ? order.filter((key) => key !== id) : [...order, id];
    }));
    setMessage("");
  }

  // perbarui satu aturan jawaban tanpa mengubah aturan lain dalam daftar
  function changeAnswer(index, changes) {
    setAnswers(answers.map((answer, i) => i === index ? { ...answer, ...changes } : answer));
    setMessage("");
  }

  // memvalidasi isian sebelum pindah tahap atau mengirim soal dari tahap pratinjau
  async function advance(event) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    // minta guru mengisi misi sebelum masuk ke penyusunan kartu
    if (step === 0 && !form.model.trim()) {
      setMessage("Tulis misi untuk siswa.");
      return;
    }
    const cardText = cards.map((card) => card.text.trim());
    const accepted = multipleChoice ? [correctAnswer] : answers.map(acceptedRule);
    if (step === 1) {
      // tolak kartu kosong atau berulang agar isi tiap pilihan kartu berbeda
      if (cardText.some((text) => !text) || new Set(cardText).size !== cardText.length) {
        setMessage("Isi semua kartu dengan kalimat yang berbeda.");
        return;
      }
      // samakan panjang semua solusi karena permainan menyediakan satu jumlah slot per soal
      if (solutions.some((order) => order.length < 2 || order.length !== solutions[0].length)) {
        setMessage("Pilih minimal dua kartu untuk setiap susunan. Jumlah kartu harus sama pada semua susunan.");
        return;
      }
      // untuk pilihan ganda wajib ada tiga opsi berbeda dan satu jawaban ditandai benar
      if (multipleChoice && (choiceText.some((choice) => !choice) || new Set(choiceText).size !== 3)) {
        setMessage("Isi tiga pilihan jawaban yang berbeda.");
        return;
      }
      if (multipleChoice && correctChoice < 0) {
        setMessage("Pilih satu jawaban yang benar.");
        return;
      }
      // pastikan jawaban yang ditampilkan dan aturan isian bisa dipahami penilai
      if (!correctAnswer || accepted.some((rule) => rule.length > 60 || !aturanIsianValid(rule))) {
        setMessage("Isi jawaban yang ditampilkan dan periksa semua jawaban yang diterima. Batas pecahan harus berurutan dari kecil ke besar.");
        return;
      }
    }
    // simpan perpindahan sebagai keadaan editor sampai guru mencapai tahap penerbitan
    if (step < 2) {
      setStep(step + 1);
      return;
    }

    setBusy(true);
    try {
      const result = await api(`/admin/questions${initial.id ? `/${initial.id}` : ""}`, initial.id ? "PUT" : "POST", {
        level: form.level, nomor: form.nomor, topik: form.topik, model: form.model,
        jawaban: correctAnswer, terima: accepted, cards: cardText,
        pilihan: multipleChoice ? choiceText : null, umpan_balik: form.umpan_balik ?? "",
        // ubah identitas kartu yang dipakai editor menjadi indeks kartu dalam data api
        solutions: solutions.map((order) => order.map((id) => cards.findIndex((card) => card.id === id))),
      });
      onSave(result.question, Boolean(initial.id));
    } catch (error) {
      if (error.status === 401) onExpired();
      else {
        // kembali ke detail soal agar guru bisa memperbaiki benturan data
        if (error.status === 409) setStep(0);
        setMessage(error.status === 409 ? error.message : error.message || "Soal gagal disimpan. Coba lagi.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="kartu editor-soal" onSubmit={advance} aria-labelledby="judul-editor-soal">
      <ol className="langkah-soal" aria-label="Langkah membuat soal">
        {steps.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined}>{label}</li>)}
      </ol>
      <h2 id="judul-editor-soal" ref={heading} tabIndex={-1}>{steps[step]}</h2>
      {/* tahap pertama menentukan level nomor dan konteks soal */}
      {step === 0 && <>
        <div className="grid">
          <label className="field">Level
            <select value={form.level} onChange={(event) => selectLevel(event.target.value)}>
              {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>Level {level}</option>)}
            </select>
          </label>
          <label className="field">Nomor soal
            <input type="number" min="1" max="2147483647" required value={form.nomor}
              onChange={(event) => { pendingNumber.current++; update("nomor", event.target.value); }}/>
          </label>
          <label className="field">Topik (opsional)
            <input maxLength={80} value={form.topik ?? ""} onChange={(event) => update("topik", event.target.value)}/>
          </label>
        </div>
        <label className="field">Misi untuk siswa
          <textarea rows={2} required maxLength={220} value={form.model}
            onChange={(event) => update("model", event.target.value)}/>
        </label>
      </>}
      {/* tahap kedua merangkai kartu dan menentukan susunan serta jawaban yang diterima */}
      {step === 1 && <>
        <fieldset>
          <legend>Kartu kalimat</legend>
          <p>Tulis minimal tiga kartu. Sertakan pengecoh jika diperlukan.</p>
          {cards.map((card, index) => <div className="editor-row" key={card.id}>
            <label className="field">Kartu {index + 1}
              <textarea rows={2} required maxLength={220} value={card.text}
                onChange={(event) => setCards(cards.map((item) => item.id === card.id ? { ...item, text: event.target.value } : item))}/>
            </label>
            {cards.length > 3 && <button type="button" onClick={() => removeCard(card.id)}>Hapus kartu {index + 1}</button>}
          </div>)}
          <button type="button" onClick={() => setCards([...cards, { id: nextCard.current++, text: "" }])}>+ Tambah kartu</button>
        </fieldset>
        <fieldset>
          <legend>Kunci susunan</legend>
          <p>Pilih kartu sesuai urutan yang benar. Pilih lagi untuk membatalkan.</p>
          {solutions.map((order, index) => <section className="susunan-editor" key={index} aria-label={`Susunan ${index + 1}`}>
            <div className="baris">
              <strong>Susunan {index + 1}</strong>
              {solutions.length > 1 && <button type="button"
                onClick={() => setSolutions(solutions.filter((_item, i) => i !== index))}>Hapus susunan {index + 1}</button>}
            </div>
            <div className="deretan">{cards.map(({ id, text }, cardIndex) => {
              const pos = order.indexOf(id);
              return <button type="button" key={id} aria-pressed={pos !== -1} disabled={!text.trim()}
                onClick={() => toggleCard(index, id)}>
                <b>{pos === -1 ? `Kartu ${cardIndex + 1}` : `Urutan ${pos + 1}`}</b>{text && ` · ${text}`}
              </button>;
            })}</div>
            {order.length > 0 && <ol aria-label={`Urutan jawaban ${index + 1}`}>
              {order.map((id) => <li key={id}>{cards.find((card) => card.id === id)?.text}</li>)}
            </ol>}
          </section>)}
          <button type="button" onClick={() => setSolutions([...solutions, []])}>+ Tambah susunan lain</button>
        </fieldset>
        <label className="field">Jenis jawaban
          <select value={answerMode} onChange={(event) => { setAnswerMode(event.target.value); setMessage(""); }}>
            <option value="choice">Pilihan ganda</option>
            <option value="text">Isian teks</option>
          </select>
        </label>
        {multipleChoice ? <fieldset>
          <legend>Pilihan jawaban</legend>
          <div className="grid">
            {choices.map((choice, index) => <label className="field" key={index}>Pilihan {index + 1}
              <input required maxLength={60} value={choice} onChange={(event) => {
                setChoices(choices.map((text, i) => i === index ? event.target.value : text));
                setMessage("");
              }}/>
            </label>)}
          </div>
          <label className="field">Jawaban benar
            <select required value={correctChoice < 0 ? "" : correctChoice} onChange={(event) => {
              setCorrectChoice(event.target.value === "" ? -1 : Number(event.target.value));
              setMessage("");
            }}>
              <option value="">Pilih jawaban benar</option>
              {choices.map((choice, index) => <option key={index} value={index}>
                Pilihan {index + 1}{choice.trim() && ` · ${choice.trim()}`}
              </option>)}
            </select>
          </label>
        </fieldset> : <fieldset>
          <legend>Jawaban isian</legend>
          <label className="field">Jawaban yang ditampilkan
            <input value={form.jawaban} required maxLength={80} onChange={(event) => update("jawaban", event.target.value)}/>
          </label>
          {answers.map((answer, index) => <div className="editor-row" key={index}>
            <div className="grid">
              <label className="field">Jenis jawaban {index + 1}
                <select value={answer.range ? "range" : "exact"} onChange={(event) => changeAnswer(index, { range: event.target.value === "range" })}>
                  <option value="exact">Jawaban tepat</option><option value="range">Antara dua pecahan</option>
                </select>
              </label>
              {answer.range ? <>
                <label className="field">Batas bawah (tidak termasuk)
                  <input required placeholder="1/4" maxLength={60} value={answer.lower}
                    onChange={(event) => changeAnswer(index, { lower: event.target.value })}/>
                </label>
                <label className="field">Batas atas (tidak termasuk)
                  <input required placeholder="1/2" maxLength={60} value={answer.upper}
                    onChange={(event) => changeAnswer(index, { upper: event.target.value })}/>
                </label>
              </> : <label className="field">Jawaban yang diterima {index + 1}
                <input required maxLength={60} value={answer.text}
                  onChange={(event) => changeAnswer(index, { text: event.target.value })}/>
              </label>}
            </div>
            {answers.length > 1 && <button type="button"
              onClick={() => setAnswers(answers.filter((_item, i) => i !== index))}>Hapus jawaban {index + 1}</button>}
          </div>)}
          <button type="button" onClick={() => setAnswers([...answers, readAnswer("")])}>+ Tambah jawaban lain</button>
        </fieldset>}
        <label className="field">Umpan balik setelah jawaban benar (opsional)
          <textarea rows={3} maxLength={500} value={form.umpan_balik ?? ""}
            onChange={(event) => update("umpan_balik", event.target.value)}/>
        </label>
      </>}
      {/* tahap terakhir memperlihatkan soal sebelum diterbitkan */}
      {step === 2 && <>
        <div className="baris">
          <strong>Kelas {kelas} · Level {form.level} · Soal {form.nomor}</strong>
          <button type="button" aria-pressed={previewAnswer} onClick={() => setPreviewAnswer(!previewAnswer)}>
            {previewAnswer ? "Lihat kartu kosong" : "Lihat contoh susunan"}
          </button>
        </div>
        <div className="puzzle editor-preview">
          <strong className="model">{form.model}</strong>
          {!previewAnswer && <p>Ketuk atau geser kartu sesuai urutan cerita.</p>}
          {solutions[0].map((id, index) => <div key={id} className="slot">
            <b>{index + 1}</b> {previewAnswer ? cards.find((card) => card.id === id)?.text : "Taruh kartu di sini"}
          </div>)}
          {previewAnswer
            ? <div className="answer-form">
                {multipleChoice ? <AnswerChoices options={choiceText} value={correctAnswer} disabled />
                  : <label className="field">Isi bagian yang kosong (__)
                    <input readOnly tabIndex={-1} placeholder="contoh: 1/2"/>
                  </label>}
                <p>Jawaban benar · <strong>{correctAnswer}</strong></p>
                {form.umpan_balik?.trim() && <p className="benar">{form.umpan_balik}</p>}
              </div>
            : <div className="deretan">{cards.map((card) => <span className="soal" key={card.id}>{card.text}</span>)}</div>}
        </div>
        <p>Soal langsung tersedia untuk kelas {kelas} setelah disimpan.</p>
      </>}
      {message && <p className="error" role="alert">{message}</p>}
      <div className="baris editor-actions">
        <button type="button" disabled={busy} onClick={step === 0 ? onClose : () => { setStep(step - 1); setMessage(""); }}>
          {step === 0 ? "Batal" : "Kembali"}
        </button>
        <button className="utama" disabled={busy} type="submit">
          {busy ? "Menyimpan…" : step < 2 ? "Lanjut" : initial.id ? "Simpan perubahan" : "Simpan dan terbitkan"}
        </button>
      </div>
    </form>
  );
}
