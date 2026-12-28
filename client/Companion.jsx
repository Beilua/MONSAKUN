// merender animasi teman dan aksesori serta menampilkan petunjuk sesuai keadaan permainan
import { useState } from "react";
import { accessoryImage, useStudentPlay } from "./StudentPlay.jsx";
import { PETS } from "../shared/companions.js";

// menyimpan posisi sudut kiri atas aksesori untuk setiap bingkai animasi teman
const placements = {
  cat: [[8, 0], [3, 6], [3, -1], [3, -2], [2, 10]],
  chicken: [[8, 0], [3, 4], [3, -2], [3, -2], [2, 9]],
  hamster: [[8, 4], [3, 8], [3, 3], [3, 2], [2, 11]],
};
const accessoryBounds = {
  "pita-merah": [0, 8, 10],
  "kacamata-bulat": [1, 7, 10],
  "topi-pustakawan": [2, 7, 9],
  "bando-bintang": [3, 7, 9],
  "syal-hijau": [4, 6, 9],
};

// menumpuk gambar aksesori pada posisi yang mengikuti bingkai animasi teman
export function Sprite({ pet = PETS[0], happy = false }) {
  const equipped = useStudentPlay()?.equipped;
  const image = pet.id + (happy ? "-happy" : "");
  let overlay;
  if (equipped) {
    const [slot, paddingX, paddingY] = accessoryBounds[equipped];
    const [x, y] = placements[pet.id][slot];
    overlay = <img className="worn-accessory" src={accessoryImage(equipped)} alt=""
      style={{ left: (x - paddingX) * 3, top: (y - paddingY) * 3 }} />;
  }
  return <span role="img" aria-label={pet.label} className="pet-sprite"
    data-pet={pet.id} data-happy={happy}
    style={{ backgroundImage: `url(/img/dashboard/mameya/${image}.png)` }}>
    {overlay}
  </span>;
}

export default function Companion({ pet = PETS[0], happy, thinking, hint = "Buka Peta dan pilih ruangan yang bersinar!" }) {
  const [open, setOpen] = useState(false);
  return <button type="button" className={"guide" + (happy || open ? " pleased" : thinking ? " thinking" : "")}
    aria-label={"Petunjuk dari " + pet.label} aria-expanded={open}
    onClick={() => setOpen(!open)} onBlur={() => setOpen(false)}
    onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>
    <Sprite pet={pet} happy={happy || open}/>
    {open && <span className="speech" role="status">{hint}</span>}
  </button>;
}
