import { useEffect, useId, useRef, useState } from "react";
import { api } from "./api.js";
import { Sprite } from "./Companion.jsx";
import "./survey.css";

const faces = ["😞", "🙁", "😐", "🙂", "😄"];

// Form survei siswa; jawaban dikirim ke server setelah pilihan dipilih.
export default function StudentSurvey({ survey, companion, onSubmit }) {
  const [answer, setAnswer] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef(null);
  const title = useId();
  const optional = survey.id === "early";

  useEffect(() => {
    if (!optional) heading.current?.focus();
  }, [optional]);

  // Cegah kirim ganda, lalu tampilkan error jika penyimpanan gagal.
  async function send(event) {
    event.preventDefault();
    if (answer === null || saving) return;
    setSaving(true);
    setError("");
    try {
      onSubmit(await api(`/surveys/${survey.id}`, "POST", { answer }));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <section className="kartu survey-card" aria-labelledby={title}>
      <header>
        {companion ? <Sprite pet={companion} happy /> : <img src="/img/i_books.png" alt="" />}
        <div>
          <h2 id={title} tabIndex={-1} ref={heading}>Suara Petualang</h2>
          <p>{optional ? "Ceritakan kendalamu kalau kamu mau." :
            survey.id === "final" ? "Satu pertanyaan sebelum menutup petualanganmu." :
              `${survey.id} soal selesai! Jawab satu pertanyaan untuk lanjut.`}</p>
        </div>
      </header>
      <form onSubmit={send}>
        <fieldset disabled={saving}>
          <legend>{survey.question}</legend>
          <div className="survey-options">
            {survey.options.map((option, index) => (
              <label key={option}>
                <input type="radio" name={title} required checked={answer === index} onChange={() => setAnswer(index)} />
                {survey.options.at(-1) === "Seru sekali" && <span aria-hidden="true">{faces[index]}</span>}
                {option}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="utama" disabled={answer === null || saving}>{saving ? "Menyimpan…" : "Kirim jawaban"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
