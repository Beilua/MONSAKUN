// menampilkan peti hadiah dan lemari aksesori berdasarkan pencapaian level siswa
import { useRef } from "react";
import { Sprite } from "./Companion.jsx";
import { accessories, accessoryImage, useStudentPlay } from "./StudentPlay.jsx";

// menampilkan peti dan menjalankan pengambilan hadiah untuk ruangan yang memenuhi syarat
export function RewardChest({ room, onClaim }) {
  const prize = useRef(null);
  const { saved, write } = useStudentPlay();
  const item = accessories[room?.level - 1];
  if (!item || !room.bintang || room.done !== room.total) return null;

  if (saved[item.id]) return <p className="chest-prize" role="status" tabIndex={-1} ref={prize}>
    <img src={accessoryImage(item.id)} alt="" />
    {item.name} tersimpan di Koleksi.
  </p>;

  return <button type="button" className="utama" onClick={() => {
    write(item.id, "1");
    requestAnimationFrame(() => onClaim ? onClaim(item.id) : prize.current?.focus());
  }}
    aria-label={`Buka peti Level ${room.level}`}>Buka peti</button>;
}

// menghubungkan peti setiap ruangan dengan aksesori yang sudah didapat dan dipakai
export function Wardrobe({ pet, levels }) {
  const { saved, equipped, write } = useStudentPlay();
  const slots = useRef(new Map());
  const ready = levels.filter(room => room.bintang && room.done === room.total &&
    accessories[room.level - 1] && !saved[accessories[room.level - 1].id]);

  return <section className="kartu wardrobe">
    <h2>Aksesori temanmu</h2>
    <Sprite pet={pet} />
    <p>Tuntaskan level untuk membuka peti. Pilih aksesori untuk memakai atau melepasnya.</p>
    <ul className="accessory-slots">
      {accessories.map(({id, name}, index) => <li key={id}>
        <button type="button" ref={node => {
          if (node) slots.current.set(id, node);
          else slots.current.delete(id);
        }} disabled={!saved[id]} aria-pressed={equipped === id}
          onClick={() => write("equipped", equipped === id ? null : id)}>
          <img src={accessoryImage(id)} alt="" />
          <span>{name}</span>
          {!saved[id] && <small>Terkunci · Level {index + 1}</small>}
        </button>
      </li>)}
    </ul>
    {ready.length > 0 && <ul className="pending-chests">
      {ready.map(room => <li key={room.level}>Level {room.level} <RewardChest room={room} onClaim={id => slots.current.get(id)?.focus()}/></li>)}
    </ul>}
  </section>;
}
