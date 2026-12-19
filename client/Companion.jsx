export default function Companion({ pet, happy = false }) {
  if (!pet) return null;
  const image = pet.id + (happy ? "-happy" : "");
  return <span role="img" aria-label={pet.label} className={happy ? "pet-sprite pet-happy" : "pet-sprite"}
    style={{ backgroundImage: `url(/img/dashboard/mameya/${image}.png)` }} />;
}
