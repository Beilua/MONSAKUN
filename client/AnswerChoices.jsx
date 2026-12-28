// menampilkan pilihan jawaban dalam satu kelompok radio agar siswa hanya dapat memilih satu jawaban
export default function AnswerChoices({ options, value, onChange, disabled }) {
  return (
    <fieldset className="answer-options" disabled={disabled}>
      <legend>Pilih jawaban untuk bagian yang kosong (__)</legend>
      {options.map((option) => (
        <label key={option}>
          <input type="radio" name="pilihan" value={option} checked={value === option}
            onChange={() => onChange(option)} />
          <span>{option}</span>
        </label>
      ))}
    </fieldset>
  );
}
