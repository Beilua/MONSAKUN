import { useEffect, useRef, useState } from "react";
import { Sprite } from "./Companion.jsx";

export const tourSteps = [
  { page: "beranda", target: ".home-pets", title: "Pilih temanmu",
    text: "Pilih Kucing, Ayam, atau Hamster. Ketuk temanmu saat bermain untuk membuka petunjuk." },
  { page: "peta", target: ".map-title", title: "Jelajahi perpustakaan",
    text: "Pilih ruangan yang terbuka. Selesaikan soal untuk membuka ruangan berikutnya." },
  { page: "beranda", target: ".home-quest .pixel-button", title: "Mulai latihan pecahan",
    text: "Pilih Mulai level. Susun kartu menjadi cerita, lalu isi pecahan yang kosong." },
];

export default function StudentTour({ step, pet, next, close }) {
  const { title, text } = tourSteps[step];
  const heading = useRef(null);
  const [speechStatus, setSpeechStatus] = useState("");
  const canSpeak = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

  useEffect(() => {
    heading.current.focus();
    return () => window.speechSynthesis?.cancel();
  }, []);

  function read() {
    setSpeechStatus("");
    window.speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.lang = "id-ID";
    line.rate = 0.9;
    line.voice = window.speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase() === "id-id") ?? null;
    line.onerror = ({error}) => {
      if (error !== "canceled" && error !== "interrupted") setSpeechStatus("Suara belum tersedia.");
    };
    window.speechSynthesis.speak(line);
  }

  return <section className="kartu student-tour" aria-labelledby="tour-title"
    onKeyDown={event => { if (event.key === "Escape") close(); }}>
    <div className="tour-message">
      <Sprite pet={pet} happy />
      <div>
        <h2 id="tour-title" tabIndex={-1} ref={heading}>{title}</h2>
        <p>{text}</p>
      </div>
    </div>
    <div className="baris">
      {canSpeak && <button type="button" onClick={read}>Bacakan petunjuk</button>}
      <button type="button" onClick={() => close()}>Lewati</button>
      <button type="button" className="utama" onClick={next}>{step === tourSteps.length - 1 ? "Siap!" : "Lanjut"}</button>
    </div>
    {speechStatus && <p role="status">{speechStatus}</p>}
  </section>;
}
