// menyimpan daftar teman dan aturan bintang yang dipakai bersama oleh antarmuka dan server
export const PETS = [
  { id: "cat", label: "Kucing" },
  { id: "chicken", label: "Ayam" },
  { id: "hamster", label: "Hamster" },
];

export function levelStars({ done, total, base }) {
  if (!total || done !== total) return 0;
  if (base >= 90 * total) return 3;
  return base >= 70 * total ? 2 : 1;
}

export function companionState(user) {
  const revision = user.mascot_revision ?? 0;
  const earned = (user.mascot_stars ?? []).reduce((sum, stars) => sum + stars, 0);
  return { id: user.mascot ?? null, revision, switches: earned - Math.max(0, revision - 1) };
}
