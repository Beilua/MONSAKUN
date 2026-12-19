import { useState } from "react";
import { PETS } from "../shared/companions.js";

export function Sprite({ pet = PETS[0], happy = false }) {
  const image = pet.id + (happy ? "-happy" : "");
  return <span role="img" aria-label={pet.label} className="pet-sprite"
    style={{ backgroundImage: `url(/img/dashboard/mameya/${image}.png)` }} />;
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
