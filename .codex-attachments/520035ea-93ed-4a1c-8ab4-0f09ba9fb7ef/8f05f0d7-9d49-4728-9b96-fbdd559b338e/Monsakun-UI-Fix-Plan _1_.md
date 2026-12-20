# Monsakun UI Fix Plan

Standalone brief. Read fully before changing code. This is a fix pass on an existing implementation, not a redesign from scratch.

## 1. Context

Monsakun is a React web app for primary school students (ages roughly 6-12). All UI copy is in Bahasa Indonesia.

Screens that exist: login, register, Beranda (home), Peta Level (level map), level/puzzle screen, level result screen, Koleksi, Biodata, Ringkasan, Misi, Papan Skor, Catatan, Cara bermain.

There are two roles. Students log in via the "Siswa" tab. Teachers log in via the "Guru / Admin" tab and get a separate dashboard (sidebar: Data Siswa, Bank Soal, Peringkat, and more). The teacher side is not covered by the earlier findings and is addressed in Section 2b.

Players choose one of three pet companions: Kucing (cat), Ayam (chicken), Hamster.

Levels: 1 Aula Bulan Purnama, 2 Ruang Lilin, 3 Menara Senja, 4 Akar Kuno, 5 Hutan Kabut.

The app has a pixel-art visual direction, and the pixel-art variant is the preferred one. Some screens still use an older cream-and-brown palette.

**Before starting:** inspect the repo. Note the framework setup, routing, state management, styling approach, component folders, and asset folders. Keep existing scoring, answer checking, unlocking logic, and level content unchanged. Change presentation and interaction only.

## 2. Findings From Visual Review

These come from screenshots of the current build. Verify each in code before changing it.

### Puzzle / level screen (highest priority)

- It is the core gameplay screen and the least game-like.
- Drag slots look like empty dashed boxes with small text. A child cannot easily tell what to do.
- The top bar, stage labels, and progress track are very small.
- The pet is small and appears not to react.
- The instruction text is long.
- The palette is cream and brown, which does not match the teal home screen.

### Home (Beranda)

- The "Petualanganmu sejauh ini" card shows 0 / 0 / 0, which feels empty for a new player.
- The large teal hero is the dominant colour. The palette needs one consistent decision.
- The navigation labels and card text are small.

### Login and register

- These are mostly fine.
- Input fields, placeholders, and the Masuk button are small and low contrast.
- The screens have no character presence.

### Level result

- This is the strongest screen. Keep its structure.
- The footnote text at the bottom ("Goblin menyiapkan...") is too small and dense.
- The stars are small.

### Not yet verified

- Peta Level (map), Koleksi, Misi, the chest-opening animation, drag-and-snap behaviour, and sound. Check these in code and flag anything broken or missing.

### Biodata (student profile form)

- Labels, inputs, and the save button are small. Input heights are uneven.
- The avatar picker (8 characters in a grid) is a good idea but its tiles are small and the selected state is subtle.
- Uses the teal header bar, which is a third palette variant to reconcile.

### Catatan / Cara bermain

- Three illustrated steps are a good format, but the step text is small and dense.
- "Poin dan peringkat" is a wall of small text. It should be icon-led (star, combo, streak, rank) with short lines.
- The "Cara bermain" card has a large empty area and a small "Coba latihan" button.

### Koleksi

- Strong direction: the pet preview with the "Aksesori temanmu" slots is clear and game-like.
- Accessory slots and item labels are small. Locked items are shown as dark silhouettes, which works, but the names under them are hard to read.
- Koleksi is one of the strongest candidates to reuse as the reward loop.

### Tutorial coachmark (Beranda)

- A tutorial overlay exists ("Pilih teman yang ... Lewati / Lanjut"). This is a good start.
- The dimmed background and the coachmark text are small. The pet should point clearly at the element being explained.

### Ranking and level detail (dark panel)

- A dark panel shows a level with a single student row, a score badge, and a pet. The text is very small and the layout is unclear.
- Simplify to a clear rank list with avatar, name, and score.

## 2b. Findings From the Teacher Dashboard

The teacher dashboard (Guru Baru) is a separate role with its own layout. It is currently a dense admin interface.

- **Bank Soal (question bank):** a table with many rows, dense text, and small "Edit"/"Hapus" buttons. Hard to scan and hard to tap.
- **Sidebar:** dark brown panel with small text. This is a third palette alongside the cream and teal used elsewhere.
- **Level filter pills and pagination:** small and tightly packed.
- **Tambah soal button:** small. The primary action should be the most visible element on the page.
- **Data Siswa and Peringkat:** unclear layout from the thumbnails; verify in code.

Guidance:

- Teachers need density, but still need readable text and clear primary actions. Keep the layout denser than the student UI, but use the same palette, font, and button component.
- Split table actions into a clear primary button and secondary icon actions with labels or tooltips.
- Make the sidebar use the shared palette and larger nav items.

## 3. Goals

1. One consistent palette and visual language across all screens.
2. Readable text and large touch targets for ages 6-12.
3. The puzzle screen clearly shows what to do and feels responsive.
4. The pet is visible and reacts on main screens.
5. Empty states feel welcoming, not empty.

## 4. Design Rules

- **Palette:** pick the pixel-art palette as the base. Use bright, warm colours for surfaces. Keep dark teal as an accent only.
- **Text:** minimum body size around 16px on mobile, 18px for instructions. Headings larger. Shorter copy. Add a read-aloud button for instructions.
- **Targets:** minimum 48px for any tappable element.
- **Feedback:** wrong answers get a gentle "Coba lagi!" and a hint, never a harsh red X.
- **Contrast:** check text and placeholder contrast against backgrounds (WCAG AA as a baseline).
- **Motion:** respect `prefers-reduced-motion`. Provide a sound mute toggle. Do not play audio before the first user tap.

## 5. Asset Needs

Current assets cover the library backdrop, the three pets, a goblin, and a chest. The game needs more.

| Category | What is needed | Suggested free source |
|---|---|---|
| UI kit | Panels, large buttons (normal and pressed), progress bars, star and coin icons, nav icons | Kenney Pixel UI Pack, Kenney UI Pack (CC0) |
| Map | Tiles, path, locked-state clouds or fog, walking character (4+ frames) | Kenney Tiny Town, Tiny Dungeon (CC0) |
| Level scenes | One background each for Ruang Lilin, Menara Senja, Akar Kuno, Hutan Kabut | Itch.io pixel background packs (check licence), OpenGameArt |
| Pets | Happy, sad, and thinking poses for all three pets | Itch.io free pixel creature packs (check licence) |
| Accessories | A few hats and scarves for the Koleksi system | Itch.io free pixel item packs |
| Effects | Sparkles, confetti pixels, star bursts | Kenney Particle Pack (CC0) |
| Font | Pixel font for headings only | Pixelify Sans or Silkscreen (Google Fonts, OFL) |
| Sound | Tap, snap, correct, wrong, level complete, chest open | Kenney audio packs (CC0), Freesound.org (filter CC0) |

**Licence rules:**
- Prefer CC0 assets, which need no attribution.
- For any other licence, record author, licence, and source URL in `CREDITS.md`.
- Confirm the licence permits use in a school or commercial deployment before adding an asset.
- Do not use assets with unclear licences.

## 6. Implementation Checklist

Work in phases. Each phase must leave the app working. Commit per phase.

### Phase 0: Audit and foundation

- [ ] Audit the repo: framework, routing, state, styling, component and asset structure.
- [ ] Confirm the current state of Peta Level, Koleksi, Misi, sound, and drag-and-snap. Note anything broken.
- [ ] Create a design-token file (colours, radii, shadows, spacing, font sizes) based on the pixel-art palette.
- [ ] Apply rounded body font and pixel heading font.
- [ ] Create or update a shared `Button` component: thick outline, 48px minimum height, pressed state.
- [ ] Ensure global settings exist: sound mute (default on, no audio before first tap), reduced motion.

### Phase 1: Puzzle screen (highest priority)

- [ ] Redesign drag slots: larger, numbered or iconed, clear border, glow when a card hovers.
- [ ] Make cards larger with readable text.
- [ ] Move the pet to a more prominent spot with a speech bubble for hints and reactions.
- [ ] Pet reacts: happy on correct, gentle thinking on wrong, idle while waiting.
- [ ] Shorten the instruction line; add a read-aloud button.
- [ ] Enlarge stage indicators and the progress track; make progress a clear visual (path or bar with a small character).
- [ ] Apply the unified palette to the whole screen, including the top bar.
- [ ] Wrong-answer feedback: gentle message, no red X.
- [ ] Keep all scoring and answer-checking logic unchanged.

### Phase 2: Home screen

- [ ] Replace the 0 / 0 / 0 stats card with a welcoming empty state: a first goal, starter reward, or "Mulai petualanganmu!" prompt.
- [ ] Reduce the dominant teal hero to an accent; apply the unified palette.
- [ ] Enlarge navigation labels and card text.
- [ ] Keep the pet selector visible and clearly tappable.
- [ ] Verify the bottom nav works on phone and desktop widths.

### Phase 3: Login and register

- [ ] Enlarge input fields, placeholders, and the Masuk / Daftar buttons.
- [ ] Check placeholder and label contrast; fix anything below WCAG AA.
- [ ] Add a small pet or character in the panel for charm.
- [ ] Keep the register slide-over animation; respect reduced motion.

### Phase 4: Level result

- [ ] Keep the current structure.
- [ ] Enlarge the stars and make the earned count obvious.
- [ ] Increase the size of the footnote text, or shorten it.
- [ ] Confirm the chest button leads into the reward sequence.

### Phase 5: Assets

- [ ] Add the UI kit to the asset folder and replace placeholder or cream-palette UI elements.
- [ ] Add level-specific backgrounds for levels 2-5.
- [ ] Add pet poses (happy, sad, thinking) for all three pets.
- [ ] Add effect sprites and replace static celebration with a short animation.
- [ ] Add the pixel heading font; check it is legible at small sizes.
- [ ] Add sound effects; wire them to events with a mute toggle.
- [ ] Create or update `CREDITS.md` for all non-CC0 assets.

### Phase 6: Map, Koleksi, Misi (verify and fix)

- [ ] Peta Level: path between nodes, locked states friendly (clouds or fog, not grey), stars under completed levels.
- [ ] Koleksi: grid with tappable unlocked items and silhouettes for locked ones.
- [ ] Misi: use the same visual language as home.
- [ ] Fix any broken navigation or missing states found in Phase 0.

### Phase 6A: Biodata, Catatan, and Cara bermain

- [ ] Biodata: enlarge labels and inputs; equal input heights; larger avatar tiles with a clear selected state (border and pet-style bounce).
- [ ] Biodata: use the unified header, not the separate teal bar.
- [ ] Catatan / Cara bermain: keep the three illustrated steps; enlarge step text and shorten copy.
- [ ] Catatan "Poin dan peringkat": replace the text wall with icon-led rows (star, combo, streak, rank).
- [ ] Cara bermain: fill the empty space with the illustrated steps or a pet; make "Coba latihan" the clear primary action.

### Phase 6B: Koleksi and tutorial coachmark

- [ ] Koleksi: enlarge accessory slots and item labels; make locked item names readable.
- [ ] Koleksi: wire unlocked items to the reward loop from Phase 6 (chest reveals).
- [ ] Tutorial: enlarge coachmark text; add a pet pointer to the target element; keep "Lewati" and "Lanjut" as large buttons.
- [ ] Tutorial: show once (store a flag) and make it skippable.

### Phase 6C: Teacher dashboard

- [ ] Use the shared palette, font, and Button component in the sidebar and content area.
- [ ] Enlarge sidebar nav items and labels; add icons.
- [ ] Bank Soal: make "Tambah soal" the primary button; make row actions clear (labelled or with tooltips); keep the table dense but readable (minimum 14px text).
- [ ] Level filter pills and pagination: larger hit areas.
- [ ] Peringkat: simplify the dark panel into a rank list with avatar, name, and score.
- [ ] Verify teacher-only routes are protected and that students cannot reach them.
- [ ] Keep all teacher data logic unchanged.

### Phase 7: QA and accessibility

- [ ] Test at phone and desktop widths.
- [ ] Test drag-and-drop with touch and mouse; confirm no scroll conflict (`touch-action: none` on draggable elements).
- [ ] Verify all tap targets are at least 48px.
- [ ] Verify `prefers-reduced-motion` disables or simplifies animations.
- [ ] Verify sound is muted on first load until user interaction, and the mute setting persists.
- [ ] Verify keyboard focus is visible and icon-only buttons have aria-labels.
- [ ] Check text contrast across screens.
- [ ] Confirm existing game logic is unchanged: scoring, unlocking, and level content.

## 7. Acceptance Criteria

- All screens share one palette and visual language.
- Puzzle screen clearly shows what to do, with large slots and readable text.
- The pet is visible and reacts on home, puzzle, and result screens.
- Home empty state feels welcoming.
- Text and tap targets are readable and usable for ages 6-12.
- Sound can be muted and is never played before a user tap.
- Reduced-motion preference is respected.
- No regression in scoring, unlocking, or level content.
- Biodata, Catatan, and Koleksi are readable and use the unified palette.
- The tutorial coachmark is readable and shows once.
- The teacher dashboard uses the shared palette, has a clear primary action on Bank Soal, and is hidden from students.

## 8. Open Questions

Ask the user if these are unresolved:

- Target grade range (affects text length and interaction difficulty).
- Stay with pixel art, or move to a softer cartoon style for some screens.
- Are sound assets supplied, or should the agent source CC0 audio?
- Should the agent add any new screens or features beyond this fix pass?
- How dense should the teacher dashboard be? Keep it compact for efficiency, or make it as large as the student UI?
- Should the teacher dashboard get its own visual theme, or share the student palette?
