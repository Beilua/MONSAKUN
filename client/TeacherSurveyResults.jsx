// menampilkan ringkasan pilihan survei kelas dalam diagram lingkaran dan daftar persentase
import "./survey.css";

const colors = ["#7046ad", "#bc527c", "#c37520", "#32805e", "#327eab", "#59629a"];
const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });

function SurveyResult({ survey }) {
  const total = survey.counts.reduce((sum, count) => sum + count, 0);
  const title = survey.id === "early" ? "Sebelum 5 soal"
    : survey.id === "final" ? "Akhir petualangan" : `${survey.id} soal selesai`;
  const options = survey.options.map((label, index) => ({
    label,
    count: survey.counts[index],
    color: colors[index],
  }));
  let responses = 0;
  // mengubah jumlah suara menjadi rentang sudut untuk setiap bagian diagram
  const slices = total ? options.filter(({ count }) => count > 0).map(({ count, color }) => {
    const start = responses / total;
    responses += count;
    return `${color} ${start}turn ${responses / total}turn`;
  }) : [];

  return (
    <section className="kartu teacher-survey-result" aria-labelledby={`survey-result-${survey.id}`}>
      <h3 id={`survey-result-${survey.id}`}>{title}</h3>
      <p className="teacher-survey-question">{survey.question}</p>
      <p className="teacher-survey-total">{total ? `${total} jawaban` : "Belum ada jawaban."}</p>
      {total > 0 && (
        <div className="teacher-survey-breakdown">
          <div className="teacher-survey-pie" aria-hidden="true"
            style={{ backgroundImage: `conic-gradient(${slices.join(", ")})` }} />
          <ul className="teacher-survey-legend" aria-label="Rincian jawaban">
            {options.map(({ label, count, color }) => (
              <li key={label}>
                <span className="teacher-survey-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                <span>{label}</span>
                <span className="teacher-survey-share">{count} · {percent.format(count / total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default function TeacherSurveyResults({ surveys, error }) {
  if (!surveys) {
    return error ? null : <p className="kartu" role="status">Memuat hasil survei…</p>;
  }
  if (!surveys.length) {
    return <p className="kartu">Belum ada jawaban.</p>;
  }
  return (
    <div className="teacher-survey-results">
      {surveys.map((survey) => <SurveyResult key={survey.id} survey={survey} />)}
    </div>
  );
}
