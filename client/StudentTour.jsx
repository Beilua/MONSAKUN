// memandu siswa mengenali halaman dengan menyorot elemen antarmuka pada setiap langkah
import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState } from "react";
import { Sprite } from "./Companion.jsx";

// menyimpan urutan langkah dan elemen sasaran yang disorot
export const tourSteps = [
  { page: "beranda", target: ".pet-choices", title: "Pilih temanmu",
    text: "Pilih Kucing, Ayam, atau Hamster. Ketuk temanmu saat bermain untuk membuka petunjuk." },
  { page: "peta", target: ".castle .floor[aria-current=step]", title: "Jelajahi perpustakaan",
    text: "Pilih ruangan yang terbuka. Selesaikan soal untuk membuka ruangan berikutnya." },
  { page: "beranda", target: ".home-quest .pixel-button", title: "Mulai latihan matematika",
    text: "Pilih Mulai level. Susun kartu menjadi cerita, lalu pilih satu dari tiga jawaban untuk mengisi bagian yang kosong." },
];

export default function StudentTour({ step, pet, next, close }) {
  const { title, text, target } = tourSteps[step];
  const dialog = useRef(null);
  const heading = useRef(null);
  const shade = useRef(null);
  const [speechStatus, setSpeechStatus] = useState("");
  const canSpeak = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

  useLayoutEffect(() => {
    const panel = dialog.current;
    const spotlight = shade.current;
    const dashboard = panel.closest(".beranda-piksel");
    let previousTarget;
    panel.showModal();
    heading.current.focus({ preventScroll: true });

    // mengukur elemen sasaran agar sorotan mengikuti ukuran dan posisi terbaru
    function update(recenter = false) {
      const element = dashboard.querySelector(target);
      const available = panel.getBoundingClientRect().top - 8;
      const boundsBefore = element?.getBoundingClientRect();
      const cropped = boundsBefore && (boundsBefore.top < 8 || boundsBefore.bottom > available);
      if (element && (previousTarget !== element || (recenter && cropped))) {
        previousTarget = element;
        const bounds = element.getBoundingClientRect();
        const top = Math.max(8, (available - bounds.height) / 2);
        window.scrollBy({top: bounds.top - top, behavior: "instant"});
      }
      const bounds = element?.getBoundingClientRect();
      spotlight.toggleAttribute("data-spotlight", Boolean(bounds));
      if (!bounds) return;
      const inset = 4;
      Object.assign(spotlight.style, {
        left: `${bounds.left - inset}px`,
        top: `${bounds.top - inset}px`,
        width: `${bounds.width + inset * 2}px`,
        height: `${bounds.height + inset * 2}px`,
      });
    }

    const onScroll = () => update();
    const observer = new ResizeObserver(() => update(true));
    observer.observe(panel);
    observer.observe(dashboard.querySelector(".konten"));
    observer.observe(document.documentElement);
    window.addEventListener("scroll", onScroll, {passive:true});
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.speechSynthesis?.cancel();
      panel.close();
    };
  }, [target]);

  // menggunakan sintesis suara peramban untuk membacakan panduan dalam bahasa indonesia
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

  return <>
    {createPortal(<div ref={shade} className="tour-shade" aria-hidden="true"/>, document.body)}
    <dialog ref={dialog} className="kartu student-tour" aria-labelledby="tour-title" aria-describedby="tour-text"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="tour-message">
        <Sprite pet={pet} happy />
        <div>
          <h2 id="tour-title" tabIndex={-1} ref={heading}>{title}</h2>
          <p id="tour-text">{text}</p>
        </div>
      </div>
      <div className="tour-actions">
        {canSpeak && <button type="button" onClick={read}>Bacakan petunjuk</button>}
        <button type="button" onClick={() => close()}>Lewati</button>
        <button type="button" className="utama" onClick={next}>{step === tourSteps.length - 1 ? "Siap!" : "Lanjut"}</button>
      </div>
      {speechStatus && <p role="status">{speechStatus}</p>}
    </dialog>
  </>;
}
