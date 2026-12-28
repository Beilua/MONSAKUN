// menampilkan formulir suara petualang di permainan dan daftar survei di halaman tersendiri
import { useEffect, useId, useRef, useState } from "react";
import { api } from "./api.js";
import { Sprite } from "./Companion.jsx";
import "./survey.css";

const faces = ["😞", "🙁", "😐", "🙂", "😄"];

export default function StudentSurvey({ survey, companion, onSubmit, fromGameplay = true }) {
  const [answer, setAnswer] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef(null);
  const title = useId();
  const optional = survey.id === "early";

  useEffect(() => {
    if (!optional) heading.current?.focus();
  }, [optional]);

  // mengirim satu opsi terpilih dan menampilkan kesalahan bila penyimpanan gagal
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
            !fromGameplay ? (survey.id === "final" ? "Akhir petualangan" : `Survei untuk ${survey.id} soal`) :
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

// memilih survei dari daftar atau membuka survei yang disarankan oleh status server
export function StudentSurveyPage({ status, error, companion, onSubmit }) {
  const [selected, setSelected] = useState(null);
  if (!status) {
    return <p role="status">{error || "Memuat survei…"}</p>;
  }
  const open = status.remaining.find((survey) => survey.id === selected) ?? status.required ?? status.early;
  if (!status.remaining.length) {
    return <p className="kartu survey-card" role="status">Tidak ada survei tersisa.</p>;
  }
  return (
    <>
      <section className="kartu survey-card survey-list" aria-labelledby="survey-list-title">
        <h2 id="survey-list-title">Survei tersisa</h2>
        <ul>
          {status.remaining.map((survey) => (
            <li key={survey.id}>
              <button type="button" aria-expanded={open?.id === survey.id}
                onClick={() => setSelected(survey.id)}>
                {survey.id === "early" ? "Kendala bermain (opsional)" :
                  survey.id === "final" ? "Akhir petualangan" : `${survey.id} soal selesai`}
              </button>
              {open?.id === survey.id && (
                <StudentSurvey key={survey.id} survey={survey} companion={companion} fromGameplay={false}
                  onSubmit={(next) => { setSelected(null); onSubmit(next); }} />
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
