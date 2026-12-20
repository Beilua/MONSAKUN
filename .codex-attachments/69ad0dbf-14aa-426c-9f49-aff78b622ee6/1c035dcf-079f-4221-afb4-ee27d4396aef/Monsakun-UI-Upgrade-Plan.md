# Monsakun UI Upgrade Plan: Cute, Illustrated, Game-like

Handoff document for an implementing agent. Read fully before changing code.

## 1. Context

- Monsakun is a React web app for **primary school students** (Indonesian UI, Bahasa Indonesia copy).
- Two visual variants exist: "Current" (flat brown/cream) and "Pixel art" (teal/green, pixel illustrations). The **pixel-art variant is the preferred direction**; build on it.
- Known screens: Beranda (home), Peta Level (level map), level/puzzle screen (staged practice, drag cards into slots, "Periksa susunan" / "Ulangi susunan"), Koleksi, Biodata, Ringkasan, Misi, Papan Skor, Catatan, Cara bermain.
- Players pick a pet companion: Kucing (cat), Ayam (chicken), Hamster.
- Levels so far: Level 1 Aula Bulan Purnama, Level 2 Ruang Lilin, Level 3 Menara Senja, Level 4 Akar Kuno, Level 5 Hutan Kabut.

**Before starting:** inspect the repo (framework setup, routing, state management, styling approach, existing components, asset folders). Adapt this plan to what exists. Do not rewrite working logic (scoring, level content, answer checking); change presentation and interaction layers.

## 2. Goals

1. Cuter and friendlier for roughly ages 6-12.
2. More illustrated: art carries the experience, text is secondary.
3. More game-like: companion, rewards, feedback, progression.
4. More interactive: drag, tap, animate, sound, reactions.

## 3. Design Principles

- **Pet is the star.** The chosen pet appears on every main screen and reacts to what the child does.
- **Less text, bigger targets.** Short copy, icons with labels, touch targets of at least 48px.
- **Never punish.** Wrong answers get a gentle "Coba lagi!" plus a hint, never a harsh red X.
- **Juice everything.** Every tap and success has visual and (optional) audio feedback.
- **Warm and bright.** Candy-ish palette; use dark teal only for accents. Avoid spooky or grey-heavy looks.
- **Accessible.** Respect `prefers-reduced-motion`, provide a mute toggle, keep contrast adequate, keep keyboard/screen-reader access for buttons.

## 4. Suggested Libraries

Check what is already installed; prefer existing dependencies. Candidates:

- Animation: `framer-motion` (springs, layout, whileTap/whileHover)
- Drag and drop: `@dnd-kit/core` (or pointer events)
- Confetti: `canvas-confetti`
- Sound: `use-sound` or `howler`
- Lottie: `lottie-react` (celebration animations)
- State: `zustand` (global game state), persisted to `localStorage`
- Fonts: Fredoka, Baloo 2 or Nunito (headings/body); keep a pixel font only for small labels

Pixel art rendering: use `image-rendering: pixelated` on sprites and pixel backgrounds.

## 5. Implementation Checklist

Work in phases. Each phase should leave the app working. Commit per phase.

### Phase 0: Foundation

- [ ] Audit repo; note component structure, styling method, state handling.
- [ ] Add a design-token file (colors, radii, shadows, spacing, font sizes) for a brighter palette.
- [ ] Load rounded fonts; apply to headings and body, keep pixel font for small labels only.
- [ ] Create shared `Button` component: thick outline, rounded corners, 3D "press down" on active, min height 48px.
- [ ] Add `zustand` store (or extend existing) for: selected pet, stars, coins, unlocked levels, inventory/collection, streak, settings (muted, reduced motion). Persist to `localStorage`.
- [ ] Add a global settings toggle for sound (default on, but no audio before first user tap).
- [ ] Add a `useReducedMotion` helper and use it in all animations.

### Phase 1: Pet companion

- [ ] Build `<Pet mood="idle|happy|sad|thinking|cheer" size />` using sprite sheets or frame-swapped images for all 3 pets.
- [ ] Idle animation (blink/bob).
- [ ] Place the pet on Beranda, the level screen and the result screen.
- [ ] Pet reacts: `happy/cheer` on correct, `thinking`/`sad` (gentle) on wrong, `thinking` while waiting.
- [ ] Tap the pet: small jump, sound, speech bubble with a random tip.
- [ ] Home screen mini-interaction (pet it / feed it) with a short reaction animation.

### Phase 2: Navigation and layout

- [ ] Replace the dense text sidebar with a large icon navigation (bottom bar on mobile; 4-5 items: Beranda, Peta, Koleksi, Profil, and a "more" menu for the rest).
- [ ] Increase base font sizes and shorten labels; add icons to every nav item.
- [ ] Make the home screen an illustrated scene where objects are the menu (for example, bookshelf = levels, chest = Koleksi, signboard = Profil). Implement as accessible `<button>`s positioned over the illustration with labels/aria-labels.
- [ ] Keep layouts responsive (phone and desktop) and test at small widths.

### Phase 3: Level map (Peta Level)

- [ ] Draw the path between nodes with an SVG path.
- [ ] Animate the pet character walking along the path to the tapped (unlocked) level before navigating.
- [ ] Locked levels: replace grey images with clouds, fog or a sleeping animal and a lock icon; tapping gives a friendly "belum terbuka" bounce.
- [ ] Unlock animation: cloud parts, node pops in with sparkles.
- [ ] Show stars (0-3) under each completed node.
- [ ] Final area/level can have a friendly "boss" illustration.

### Phase 4: Puzzle screen interactions

- [ ] Drag-and-drop cards into slots with magnetic snap and a small bounce on landing; wiggle when dropped wrongly.
- [ ] `touch-action: none` on draggable elements so scrolling does not fight dragging; support touch and mouse.
- [ ] Interactive scene illustration: tapping objects reveals a clue or reads that sentence aloud.
- [ ] "Periksa susunan" button pulses when all slots are filled.
- [ ] Hint system: pet offers hints; first hint free; further hints may cost coins (tunable).
- [ ] Progress indicator as a path or bar with a small character riding the end; fills with a bounce.
- [ ] Wrong answer feedback: gentle message, pet reaction, never a harsh red X.

### Phase 5: Juice (feedback and polish)

- [ ] Confetti on level complete.
- [ ] Star/coin counter in the HUD; stars fly from the result screen to the HUD and the counter ticks up.
- [ ] Sound effects: tap, snap, correct, wrong (soft), level complete, chest open. Mute toggle works everywhere.
- [ ] Haptics on supported phones (`navigator.vibrate(20)`) for snaps and success; guard for support.
- [ ] Page and screen transitions (short, springy).
- [ ] Lottie or sprite celebration animation on results.

### Phase 6: Rewards and progression

- [ ] Result screen with 1-3 stars based on performance.
- [ ] Chest-opening sequence after each level: tap to open, shake, reveal a random sticker/accessory.
- [ ] Koleksi grid: unlocked items tappable with a small animation; locked items shown as silhouettes.
- [ ] Equip accessories on the pet by dragging or tapping from Koleksi; persist the choice.
- [ ] Daily streak flame on the home screen (stored in `localStorage`, grows with consecutive days).
- [ ] Update Misi (missions) to use the same reward items where it makes sense.

### Phase 7: Story and guidance

- [ ] `<Dialogue>` component: speech bubble, typewriter effect, tap to continue/skip.
- [ ] Each level has an intro from a character; puzzle text reads as that character speaking.
- [ ] Read-aloud button on every instruction using Web Speech API (`speechSynthesis`, prefer `id-ID` voice, fail gracefully if unavailable).
- [ ] First-run interactive tutorial: pet points at elements with a spotlight overlay; show only once (store a flag).

### Phase 8: QA and accessibility

- [ ] Test on a phone-sized viewport and a desktop viewport.
- [ ] Verify drag and drop with touch and mouse; verify no scroll conflicts.
- [ ] `prefers-reduced-motion`: disable or simplify animations, confetti and screen shake.
- [ ] Audio: no autoplay before a user gesture; mute persists across reloads.
- [ ] Keyboard focus visible on all buttons; aria-labels on icon-only buttons and scene hotspots.
- [ ] Performance check: sprite sheets and images optimized; no jank during animation on a mid-range phone.
- [ ] Confirm existing game logic still works (scoring, unlocking, level content).

## 6. Art and Assets

- Free pixel packs: Kenney.nl, itch.io, OpenGameArt. **Check each licence** and record attribution in a `CREDITS.md`.
- Keep a consistent pixel scale across all sprites and backgrounds.
- Use sprite sheets for the pet; use static illustrated scenes for backgrounds and level art.
- Store assets in an organized folder (for example `assets/pets`, `assets/ui`, `assets/scenes`, `assets/audio`).

## 7. Acceptance Criteria

- The chosen pet is visible and reacts on home, level and result screens.
- Navigation uses large icon buttons, no dense text sidebar.
- Puzzle cards drag and snap with feedback on touch devices.
- Completing a level shows confetti, stars, and a chest reward; items appear in Koleksi.
- Locked levels look friendly, not grey/spooky.
- Sound can be muted; reduced-motion preference is respected.
- All text-heavy instructions have a read-aloud option.
- No regression in existing level content or scoring.

## 8. Open Questions (ask the user if not resolved)

- Target grade range (affects text length, difficulty of interactions).
- Stay with pixel art or move to a softer, rounder cartoon style.
- Whether sound assets will be supplied or sourced from free libraries.
