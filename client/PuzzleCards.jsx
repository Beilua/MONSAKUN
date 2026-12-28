import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { playCue } from "./sounds.js";

export default function PuzzleCards({ q, isiSlot, setSusunan, assembled, solved, busy, onCheck, onMove, children }) {
  const root = useRef(null);
  const [drop, setDrop] = useState(null);
  const [seret, setSeret] = useState(null);
  const awal = useRef(null);
  const baruDigeser = useRef(false);
  useEffect(() => {
    // hapus tanda penempatan setelah efek visual selesai
    if (!drop) return;
    const timeout = setTimeout(() => setDrop(null), 550);
    return () => clearTimeout(timeout);
  }, [drop]);

  // memindahkan kartu ke slot atau ke tumpukan dan menukar kartu bila kedua slot terisi
  function pindah(kartu, ke) {
    const from = isiSlot.indexOf(kartu);
    if ((from < 0 ? null : from) !== ke) {
      playCue("card");
      setDrop(ke === null ? null : { slot: ke });
    }
    setSusunan((lama) => {
      const s = Array.from({ length: q.slot }, (_, k) => lama[k] ?? null);
      const dari = s.indexOf(kartu);
      // isi slot asal dengan kartu dari tujuan atau kosongkan bila kartu dikembalikan
      if (dari >= 0) s[dari] = ke === null ? null : s[ke];
      if (ke !== null) s[ke] = kartu;
      return s;
    });
    onMove?.();
  }

  // menangani seret melalui peristiwa penunjuk agar berfungsi pada tetikus dan layar sentuh
  // cari slot atau tumpukan pada posisi penunjuk di layar
  const target = (x, y) => root.current.ownerDocument.elementFromPoint(x, y)?.closest("[data-slot], [data-tumpukan]");
  const seretKartu = (kartu) => ({
    onPointerDown: (e) => {
      if (e.button > 0 || kartu === null || assembled) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      awal.current = { kartu, x: e.clientX, y: e.clientY, geser: false };
      baruDigeser.current = false;
    },
    onPointerMove: (e) => {
      const a = awal.current;
      // bedakan gerakan geser dari klik dengan ambang perpindahan delapan piksel
      if (!a || (!a.geser && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 8)) return;
      a.geser = true;
      // gulir halaman dekat tepi layar agar slot di luar layar tetap dapat dijangkau
      const scroller = root.current.closest("dialog");
      const bounds = scroller?.getBoundingClientRect();
      if (e.clientY < (bounds?.top ?? 0) + 70) (scroller ?? window).scrollBy(0, -14);
      if (e.clientY > (bounds?.bottom ?? window.innerHeight) - 70) (scroller ?? window).scrollBy(0, 14);
      const t = target(e.clientX, e.clientY);
      setSeret({ kartu: a.kartu, x: e.clientX, y: e.clientY, atas: t?.dataset.slot !== undefined ? Number(t.dataset.slot) : null });
    },
    onPointerUp: (e) => {
      const a = awal.current;
      awal.current = null;
      setSeret(null);
      if (!a?.geser) return;
      baruDigeser.current = true; // abaikan klik yang menyusul setelah geser
      const t = target(e.clientX, e.clientY);
      if (t) pindah(a.kartu, t.dataset.slot !== undefined ? Number(t.dataset.slot) : null);
    },
    onPointerCancel: () => { awal.current = null; setSeret(null); },
  });
  // mendukung klik dan tombol enter sebagai cara lain untuk memindahkan kartu
  const klik = (aksi) => (e) => {
    if (baruDigeser.current && e.detail > 0) { baruDigeser.current = false; return; }
    aksi(e);
  };

  return (
    <div ref={root} className="puzzle" data-assembled={assembled}>
      <strong className="model">{q.model}</strong>
      {!assembled && <p>Susun satu cerita yang benar. Ada lebih dari satu cara.</p>}
      {isiSlot.map((c, k) => (
        <button key={k} type="button" data-slot={k} data-isi={c !== null && !assembled} disabled={assembled}
          data-drop={drop?.slot === k}
          className={`slot${seret?.atas === k ? " atas" : ""}${seret && seret.kartu === c ? " diangkat" : ""}`}
          {...seretKartu(c)} onClick={klik(() => { if (c !== null) pindah(c, null); })}>
          <b>{k + 1}</b> {c !== null ? q.cards[c] : solved ? "" : "Taruh kartu di sini"}
        </button>
      ))}
      {!assembled && (
        <>
          <div className="deretan" data-tumpukan>
            {q.cards.map((c, i) => !isiSlot.includes(i) && (
              <button key={i} type="button" className={`soal${seret?.kartu === i ? " diangkat" : ""}`} {...seretKartu(i)}
                onClick={klik(e => {
                  const k = isiSlot.indexOf(null);
                  if (k < 0) return;
                  const section = e.currentTarget.closest(".puzzle");
                  pindah(i, k);
                  if (e.detail === 0) requestAnimationFrame(() => {
                    section.querySelector(k === isiSlot.lastIndexOf(null) ? "[data-answer]" : ".soal")?.focus();
                  });
                })}>{c}</button>
            ))}
          </div>
          <div className="baris">
            <button data-answer className="utama" onClick={onCheck} disabled={busy}>Periksa susunan</button>
            <button onClick={() => { setSusunan([]); onMove?.(); }}>Ulangi susunan</button>
          </div>
          {seret && createPortal(<div className="bayangan" style={{ left: seret.x, top: seret.y }}>{q.cards[seret.kartu]}</div>, root.current.closest("dialog") ?? document.body)}
        </>
      )}
      {children}
    </div>
  );
}
