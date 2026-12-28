// Pemetaan jenis interaksi ke efek suara yang boleh diputar.
const cues = {
  click: ["click-1", "click-2"],
  navigate: ["footstep-1"],
  card: ["jump-1", "jump-2"],
  stage: ["checkpoint-1"],
  arranged: ["coin-1", "coin-2"],
  correct: ["powerup-1", "powerup-2"],
  retry: ["damage-1", "damage-2"],
  complete: ["level-complete-1"],
};

const lastClip = new Map();
let active;
let lastInteraction = -Infinity;

// Putar efek suara acak dan hindari suara klik bertumpuk terlalu cepat.
export function playCue(cue) {
  const interaction = ["click", "navigate", "card"].includes(cue);
  const now = performance.now();
  if (interaction && now - lastInteraction < 100) return;
  if (interaction) lastInteraction = now;

  const choices = cues[cue];
  const candidates = choices.filter(name => name !== lastClip.get(cue));
  const clip = candidates[Math.floor(Math.random() * candidates.length)] ?? choices[0];
  lastClip.set(cue, clip);
  active?.pause();
  active = new Audio(`/audio/pixel/${clip}.mp3`);
  active.volume = cue === "click" ? 0.08 : interaction ? 0.09 : cue === "retry" ? 0.11 : 0.17;
  active.preservesPitch = false;
  active.playbackRate = 0.96 + Math.random() * 0.08;
  active.play().catch(() => {});
}
