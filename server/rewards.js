import { randomUUID } from "node:crypto";
import { levelStars } from "../shared/companions.js";
import { Err, wajib } from "./request.js";

export const STARTER_CHARACTER = 1;
const CHARACTER_PRICE = 10;

export function ownedCharacters(user) {
  return user.owned_characters ?? [STARTER_CHARACTER];
}

function missionRewards({ levels, solved }, user) {
  const total = levels.reduce((sum, level) => sum + level.total, 0);
  const done = levels.reduce((sum, level) => sum + level.done, 0);
  const cleared = levels.filter((level) => level.done === level.total).length;
  const stars = levels.reduce((sum, level) => sum + levelStars(level), 0);
  const firstTarget = Math.min(10, total);
  const secondTarget = Math.min(20, total);
  const levelTarget = Math.min(3, levels.length);
  const starTarget = Math.min(5, levels.length);
  return [
    ["first-questions", `Selesaikan ${firstTarget || 10} soal pertama`, solved, firstTarget, 10],
    ["more-questions", `Selesaikan ${secondTarget || 20} soal`, solved, secondTarget, 10],
    ["clear-levels", `Tuntaskan ${levelTarget || 3} level`, cleared, levelTarget, 15],
    ["earn-stars", `Kumpulkan ${starTarget || 5} bintang`, stars, starTarget, 15],
    ["all-questions", "Selesaikan semua soal", done, total, 20],
  ].map(([id, label, progress, target, reward]) => ({
    id, label, progress: Math.min(progress, target), target, reward,
    complete: target > 0 && progress >= target, claimed: (user.reward_claims ?? []).includes(id),
  }));
}

function rewardView(user, state) {
  return {
    balance: user.diamond_balance ?? 0,
    owned: ownedCharacters(user),
    price: CHARACTER_PRICE,
    missions: missionRewards(state, user),
  };
}

export function rewardRoutes(route, store) {
  route("GET", "/api/rewards", "siswa", async ({ user }) =>
    rewardView(user, await store.gameState(user)));

  // Update the balance and claim or ownership together, guarded by the last reward revision.
  async function changeRewards(user, apply) {
    let current = user;
    for (let attempt = 0; attempt < 4; attempt++) {
      const state = await store.gameState(current);
      const rewards = rewardView(current, state);
      const changes = apply(rewards, current);
      if (!changes) return rewards;
      const updated = await store.updateUser({
        id: current.id, role: "siswa", kelas: current.kelas, reward_revision: current.reward_revision,
      }, { ...changes, reward_revision: randomUUID() });
      if (updated) return rewardView(updated, state);
      [current] = await store.list("users", { id: current.id, role: "siswa" });
      wajib(current?.password === user.password && current.kelas === user.kelas, "Silakan masuk dulu.", 401);
    }
    throw new Err(409, "Hadiah berubah. Coba lagi.");
  }

  route("POST", "/api/rewards/claim", "siswa", ({ user, body }) =>
    changeRewards(user, ({ missions, balance }, current) => {
      const mission = missions.find(({ id }) => id === body.id);
      wajib(mission, "Misi tidak ditemukan.", 404);
      if (mission.claimed) return null;
      wajib(mission.complete, "Misi belum selesai.", 409);
      return {
        diamond_balance: balance + mission.reward,
        reward_claims: [...(current.reward_claims ?? []), mission.id],
      };
    }));

  route("POST", "/api/rewards/characters", "siswa", ({ user, body }) => {
    const character = body.karakter;
    wajib(Number.isInteger(character) && character >= 0 && character < 8, "Karakter tidak valid.");
    return changeRewards(user, ({ owned, balance, price }) => {
      if (owned.includes(character)) return null;
      wajib(balance >= price, "Berlian belum cukup.", 409);
      return { diamond_balance: balance - price, owned_characters: [...owned, character] };
    });
  });
}
