# Master Prompt: Playful Pixel-Art UI for Monsakun (Student Quiz Web App)

**Role & Objective:**
You are a senior UI/UX designer and frontend architect specializing in playful, gamified, pixel-art web applications. Design the interface for **Monsakun**, an interactive, student-friendly quiz web app. Combine the tactile, encouraging, and bite-sized UX of apps like **Duolingo** with a charming, modern **16-bit pixel art** aesthetic (think cozy indie games like *Stardew Valley*, *Pokémon*, or *Habitica*).

---

## 1. Visual Style & Pixel Art Direction
* **Art Style:** Crisp, modern pixel art with clean outlines and expressive, charming sprites/mascots. Always preserve sharp pixel edges (`image-rendering: pixelated;`)—never blur or anti-alias sprites.
* **Color Palette:** Cheerful, vibrant, high-contrast colors (e.g., emerald greens, sunny golds, sky blues, warm corals) set against soft, warm parchment, light cream, or clean pastel backgrounds so the screen feels inviting and easy on the eyes during study sessions.
* **Typography:** Pair a readable pixel display font for headers, scores, badges, and buttons (e.g., *Press Start 2P*, *Silkscreen*, or *Pixelify Sans*) with a clean, legible rounded sans-serif or high-readability pixel body font (e.g., *VT323* or *Fredoka* / *Nunito*) for actual quiz questions and answer choices so students can read quickly without eye strain.

## 2. Tactile Pixel UI Components & Layout
* **3D-Style Pixel Buttons:** Use chunky, flat-faced buttons with thick, solid bottom borders or stepped pixel drop shadows (`box-shadow: 0 4px 0 #darker-shade`) that visibly press down by 2–4px on click/hover—giving that unmistakable Duolingo "clicky" feel in a retro style.
* **Pixel Borders & Cards:** Replace smooth rounded corners with crisp **stepped pixel borders** (using CSS `clip-path`, `border-image`, or stacked `box-shadow` tricks). Use cozy RPG dialogue-box framing for quiz prompts and mascot speech bubbles.
* **Touch Targets:** Keep all answer cards, buttons, and icons oversized and generously spaced (minimum `48px–56px` height) for effortless clicking on desktop or tapping on tablets/phones.
* **Navigation & HUD:** Keep navigation minimal and game-like:
  * **Top Status Bar:** A chunky pixel progress bar for the current quiz, plus compact RPG-style HUD icons (e.g., hearts/lives, streak flame, coins/XP).
  * **Bottom/Side Nav:** Simple icon-driven tabs (Play/Map, Profile/Stats, Shop/Badges).

## 3. Core Gamification & Quiz Mechanics (Monsakun Flow)
* **Single-Focus Quiz Screens:** Present one question or problem-building step at a time inside a centered, uncluttered layout so students stay focused.
* **Progression Map:** Display lessons, stages, or quiz sets as an interactive, winding **overworld pixel map** with distinct level nodes (locked, active/bouncing, completed/starred, bonus chest) rather than plain text lists.
* **Immediate Feedback & Micro-Interactions:** Every answer must trigger crisp, unmistakable feedback:
  * **Correct:** Instant green flash, floating `+XP` pixel text, tiny screen bounce or confetti burst, and a cheering mascot sprite animation.
  * **Incorrect:** Gentle horizontal shake animation, warm coral/red highlight, and an encouraging, non-punishing mascot hint box with a clear **"Try Again" / "Next"** button.

## 4. Output Constraints
* Prioritize **student readability and visual joy** over clutter—avoid overly dark, noisy, or cramped retro screens.
* Ensure strong color contrast for accessibility.
* Include brief notes on CSS pixel-art techniques (like `image-rendering: pixelated` or stepped box shadows), hover/active button states, and mascot sprite reactions for each screen or component you design.