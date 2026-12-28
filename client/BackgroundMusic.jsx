// memutar musik latar berulang setelah interaksi pengguna dan menyediakan tombol untuk mengatur suara
import { useEffect, useRef, useState } from "react";

const preference = "monsakun.music-muted";

export default function BackgroundMusic() {
  const audioRef = useRef(null);
  const [muted, setMuted] = useState(() => localStorage.getItem(preference) === "true");

  useEffect(() => {
    if (muted) return;
    const audio = audioRef.current;
    audio.volume = 0.12;

    // memulai musik setelah masukan pengguna agar sesuai dengan aturan putar otomatis peramban
    const startMusic = (event) => {
      if (event.target instanceof Element && event.target.closest(".musik-latar")) return;
      if (audio.paused) audio.play().catch(() => {});
    };
    document.addEventListener("click", startMusic);
    return () => document.removeEventListener("click", startMusic);
  }, [muted]);

  function toggleMusic() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    localStorage.setItem(preference, String(nextMuted));
    const audio = audioRef.current;
    if (nextMuted) audio.pause();
    else {
      audio.volume = 0.12;
      audio.play().catch(() => {});
    }
  }

  return (
    <>
      <audio ref={audioRef} src="/audio/pineapple-under-the-sea.mp3" preload="none" loop />
      <button type="button" className="musik-latar" aria-label="Musik latar" aria-pressed={!muted} onClick={toggleMusic}>
        Musik {muted ? "nonaktif" : "aktif"}
      </button>
    </>
  );
}
