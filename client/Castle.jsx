import { useEffect, useRef, useState } from "react";
import { Sprite } from "./Companion.jsx";
import { RUANG } from "./tema.js";

// Floorboards and stair landings in the 1024 × 1536 castle illustration.
const floors = [1506, 1176, 889, 596, 302];
const percent = y => y / 1536 * 100 + "%";
function route(from, to) {
  const steps = [];
  for (let i = Math.min(from, to); i < Math.max(from, to); i++) {
    const right = i % 2 === 0;
    steps.push([right ? 80 : 20, floors[i]], [right ? 96 : 4, floors[i + 1] + 120],
      [right ? 96 : 4, floors[i + 1]]);
  }
  if (from > to) steps.reverse();
  return [[50, floors[from]], ...steps, [50, floors[to]]];
}

export default function Castle({ levels, pet, start, touring }) {
  const current = Math.max(0, levels.findLastIndex(l => l.terbuka));
  const [locked, setLocked] = useState(null);
  const [walking, setWalking] = useState(false);
  const here = useRef(null), walker = useRef(null), animation = useRef(null);
  useEffect(() => {
    if (!touring) here.current?.scrollIntoView({ block: "nearest" });
    return () => animation.current?.cancel();
  }, [current, levels.length]);
  useEffect(() => {
    if (locked === null) return;
    const id = setTimeout(() => setLocked(null), 3000);
    return () => clearTimeout(id);
  }, [locked]);

  function visit(room, i) {
    if (walking) return;
    if (!room.terbuka) return setLocked(i);
    if (matchMedia("(prefers-reduced-motion:reduce)").matches || !walker.current.animate) return start(room.level);
    setWalking(true);
    const frames = route(current, i).map(([x,y]) => ({left:x+"%", top:percent(y)}));
    animation.current = walker.current.animate(frames, { duration:350 + 620*Math.abs(current-i), fill:"forwards" });
    animation.current.onfinish = () => start(room.level);
  }

  if (!levels.length) return null;
  return <section className="castle" aria-label="Peta perpustakaan">
    <img src="/img/castle.png" alt="" />
    {levels.map((room, i) => {
      const top = floors[i+1] || 0;
      const active = i === current;
      const complete = room.total > 0 && room.done === room.total;
      return <button key={room.level} ref={active ? here : null}
        style={{top:percent(top),height:percent((i === 0 ? 1536 : floors[i])-top)}}
        className="floor" aria-current={active ? "step" : undefined}
        data-locked={!room.terbuka} aria-disabled={walking} onClick={() => visit(room,i)}
        aria-label={`Level ${room.level}, ${RUANG[i][0]}, ${RUANG[i][1]}, ${!room.terbuka ? "terkunci" : complete ? room.bintang+" bintang" : room.done+" dari "+room.total+" soal"}`}>
        <span className="plaque">
          {!room.terbuka && <i className="padlock" aria-hidden="true"/>}
          <b>{RUANG[i][0]}</b>
          {complete && <span>{"★".repeat(room.bintang)+"☆".repeat(3-room.bintang)}</span>}
          {active && !complete && <span>{room.done}/{room.total} soal</span>}
        </span>
        {locked === i && <span role="status">Tuntaskan level {room.level-1} dulu, yuk!</span>}
      </button>;
    })}
    <span className={walking ? "walker moving" : "walker"} ref={walker} style={{top:percent(floors[current])}}>
      <Sprite pet={pet} happy={walking}/>
    </span>
  </section>;
}
