import { useEffect, useId, useRef, useState } from "react";
import { api } from "./api.js";
import { Sprite } from "./Companion.jsx";
import "./survey.css";

const faces = ["😞", "🙁", "😐", "🙂", "😄"];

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
    <section className="kartu survey-card survey-form" aria-labelledby={title}>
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

export function StudentSurveyPage({ status, error, companion, onSubmit }) {
  if (!status) {
    return <p role="status">{error || "Memuat survei…"}</p>;
  }
  const available = status.required ?? status.early;
  return (
    <>
      {available && <StudentSurvey key={available.id} survey={available} companion={companion} onSubmit={onSubmit} />}
      {status.upcoming.length > 0 && (
        <section className="kartu survey-card survey-list" aria-labelledby="survey-list-title">
          <h2 id="survey-list-title">Survei berikutnya</h2>
          <ul>
            {status.upcoming.map((id) => (
              <li key={id}>
                <strong>{id === "final" ? "Akhir petualangan" : `${id} soal selesai`}</strong>
                <span>{id === "final" ? "Tersedia setelah Level 5 tuntas" : `Tersedia setelah menyelesaikan ${id} soal`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!available && !status.upcoming.length && (
        <p className="kartu survey-card" role="status">Tidak ada survei tersisa.</p>
      )}
    </>
  );
}
