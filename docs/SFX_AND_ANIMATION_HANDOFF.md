# Couch Chaos: sound effect & animation handoff

This file is the single brief for anyone (ChatGPT, a sound designer, a motion designer) changing how Couch Chaos **sounds** and **moves**. It lists every sound effect and every animation, when each one fires, and the timings that are locked to game code.

Couch Chaos is an **original** family party game: the TV shows the game, players use their phones. Everything here must stay original. Do not imitate the sounds, jingles, music, catchphrases or animation style of any existing game, TV show or brand.

---

## How to use this with ChatGPT

1. Paste this whole file into ChatGPT.
2. Ask for what you want, naming the sound or animation exactly as listed below, for example:
   - `Redesign sound: ding, boing` (make them more cartoony)
   - `Redesign animation: podium-spot` (bigger, bouncier entrance)
   - `New sound: whoosh2 for when a drawing appears` (needs a code hook too, so say so)
3. ChatGPT answers in the **response format** at the end of this file: drop-in code for `src/lib/sfx.ts` (sounds) or `src/styles/global.css` (animations).
4. Paste it in, then audition:
   - **Sounds:** run `npm run dev`, open `#/assets`, and tap the sound's ▶ button on the **Sound effects** board.
   - **Animations:** open the TV with `?dev=1&fast=1&only=<game>`, add bots, and watch that screen (`fast` speeds up answering timers only; reveals keep their real timing).
5. Push to `main`; the site redeploys itself.

---

## Sound

### Sound style guide

- **Feel:** bright, bouncy, toy-like, 1970s game-show energy. Friendly even when you lose ("wah-wah", never a harsh buzzer).
- **Short:** most sounds under 0.5 s; reveals and the fanfare can run up to about 2 s. Nothing loops.
- **Comfortable volume:** families play these at living-room volume, often with kids. Keep each tone's peak `gain` at or below **0.3** (ticks much lower, about 0.06–0.1). The lobby's Sound slider scales everything on top of that.
- **Nothing scary or startling:** no screams, sirens, explosions, or sudden loud attacks.
- **Original:** no recognizable melodies or signature sounds from anything else.
- **TV only:** sounds play on the TV. Phones stay silent (a room full of phones beeping is chaos of the wrong kind).

### How sounds are made

There are **no audio files**. Every sound is synthesized live with the Web Audio API in **`src/lib/sfx.ts`**, from two building blocks:

```ts
// A pitched note. t0 = start time (seconds, already "now"), dur = seconds, freq = Hz.
s.tone(t0, dur, freq, {
  type?: 'sine' | 'triangle' | 'square' | 'sawtooth', // default 'sine'
  to?: number,       // slide the pitch to this Hz by the end
  gain?: number,     // peak loudness, default 0.25 (keep ≤ 0.3)
  attack?: number,   // fade-in seconds, default 0.006
  vibrato?: number,  // wobble depth in Hz (7 Hz rate)
});

// Filtered white noise (whooshes, drums, shakers).
s.noise(t0, dur, {
  gain?: number,     // default 0.3
  from?: number,     // band-pass center Hz at the start, default 1200
  to?: number,       // ...sweeping to this Hz by the end
  q?: number,        // filter width (higher = narrower/whistlier), default 1.2
});
```

Every tone fades out exponentially to silence by `t0 + dur`, so there are no clicks. Note helpers already defined: `C5, E5, G5, C6, G4, E6` (and `NOTE(n)` = n semitones from A4 = 440 Hz).

Each sound is one entry in the `SOUNDS` map:

```ts
ding: (s, t) => {
  s.tone(t, 1.2, C6, { gain: 0.28 });
  s.tone(t, 0.9, E6, { gain: 0.12 });
  s.tone(t + 0.12, 1.2, G5 * 2, { gain: 0.14 });
},
```

To redesign a sound, replace its entry. Keep the **name** (the game calls sounds by name). Adding a new sound means adding its name to the `SoundName` type, an entry in `SOUNDS`, and a call to `sfx.play('name')` where it should fire (usually in `src/host/useHostSfx.ts`).

### Sound catalog

| Name | Plays when | Length | Current sound | Should feel like |
|---|---|---|---|---|
| `pop` | A player joins the lobby; also previews the Sound slider | 0.14 s | Sine sliding 520 → 980 Hz | A cheerful bubble pop: "someone's here!" |
| `blip` | A player locks in an answer (each time the ✓ appears on the TV) | 0.16 s | Two quick triangle notes, 880 then 1320 Hz | A small, satisfying "got it" |
| `tick` | Each of the last 5 seconds of answering, at 5 and 4 left | 0.05 s | Very quiet square click, 1050 Hz | A clock ticking, barely there |
| `tickUrgent` | Each of the last 3 seconds (3, 2, 1) | 0.07 s | Slightly louder square click, 1400 Hz | The same tick, a bit more urgent |
| `go` | Answering starts (every play stage: guessing, writing, voting, drawing) | 0.32 s | Triangle C5 → G5 | "Go!": a quick upward nudge |
| `whoosh` | A round's title card appears | 0.6 s | Noise swept 300 → 3500 Hz | The title card swooping in |
| `jingle` | 0.35 s into the round title card | 0.8 s | Triangle arpeggio C5 E5 G5 C6 | A short, happy "here we go" fanfarette |
| `drumroll` | Before an answer is revealed (Hot Take) and at the finale | 2.0 s | 40 low noise hits, 50 ms apart, getting louder | Building suspense |
| `ding` | The correct answer is revealed (needle lands, real answer card flips) | 1.3 s | Sine bell: C6 + E6, then a G6 shimmer | A bright "correct!" bell |
| `boing` | A fake answer is revealed that fooled someone, once per fooled card | 0.8 s | Two drooping triangle notes with vibrato | A playful "wah-wah, gotcha" |
| `chaching` | The scoreboard appears, as the scores count up | 1.05 s | Six rising square blips, then a C6 bell | Points pouring in, cash-register style |
| `fanfare` | The finale podium, as 1st place lands | 2.0 s | Sawtooth G4 C5 E5 G5, then a held C-major chord | A triumphant winner moment |

### When each screen makes sound

Times are from the moment the screen appears. All of these live in `src/host/useHostSfx.ts`.

| Screen | Sounds |
|---|---|
| Lobby | `pop` per new player |
| Round title card | `whoosh` at 0 s, `jingle` at 0.35 s |
| Answering (any game, any stage) | `go` at 0 s · `blip` per lock-in · `tick` at 5 and 4 s left · `tickUrgent` at 3, 2, 1 s left |
| Hot Take reveal | `drumroll` at 1.2 s · `ding` at 3.4 s (when the needle lands) |
| Fake Out / Doodle Dash reveal | `boing` at 1.9 s + 3.2 s × n for the n-th fooled card (n = 0, 1, …) · `ding` at 1.8 s + 3.2 s × (number of fooled cards) |
| Scores | `chaching` at 0.4 s |
| Finale | `drumroll` at 0 s · `fanfare` at 1.1 s |

Leaving a screen cancels any of its sounds that haven't played yet.

---

## Animation

### Animation style guide

- **Bouncy and physical:** things overshoot and settle, like stickers slapped onto a board. The house easing for entrances is `cubic-bezier(0.3, 1.6, 0.5, 1)` (more overshoot: `1.8`; gentler: `1.4`).
- **Quick:** entrances take 0.3–0.7 s. Nothing should make players wait to read.
- **Idle life:** characters gently bob (`idle-bob`) so the screen never feels frozen.
- **Stagger lists:** rows and cards come in one after another, 0.08 s apart.
- **Readable from the couch:** the TV is designed at 1920×1080 and scaled to fit, so animation distances are in those pixels.
- **Safe:** nothing flashes more than 3 times a second. `prefers-reduced-motion` turns the confetti off; keep it that way for anything big and busy.
- **Code renders all text:** animations move the art and text elements, never pictures of text.

### How animations are made

Almost all motion is **CSS** in **`src/styles/global.css`**: `@keyframes` blocks, applied with the `animation` property on a class. A few things set timing from code:

- **Stagger delays** are inline `animation-delay` styles (cards, score rows, podium spots, voter avatars).
- **Reveal beats** use a CSS variable `--t` (seconds) on each answer card, set from the shared reveal timing (see "Locked timings").
- **JS-driven motion:** number count-ups, the countdown ring, the phone's timer bar and confetti are listed separately below.

### Animation catalog (TV)

| Keyframes | Used on (CSS selector) | Duration · easing · delay | What it shows |
|---|---|---|---|
| `bounce-in` | `.slot.pop`: a lobby player slot right after someone joins | 0.7 s · overshoot 1.6 | The new player's card leaps up into place |
| `idle-bob` | `.slot.filled` (lobby players; even slots run at 3.1 s so they don't move in sync), `.ht-spot-avatar` (spotlight player), `.dd-draw-art` (Doodle Dash drawing screen) | 2.4–2.6 s · ease-in-out · loops | Gentle 8 px float, so characters feel alive |
| `zoom-in` | `.intro` (round title card); `.finale-title` (winner headline) | 0.6 s · overshoot 1.5 / 0.7 s, delay 1.4 s | Title cards punch in from 60 % size |
| `pulse` | `.ring.urgent span`: countdown number at ≤ 5 s | 0.5 s · alternate · loops | The number throbs (up to 115 %) as time runs out |
| `pop` | `.locked-chip.done`: player chip when they lock in | 0.4 s · overshoot 1.8 | A quick 112 % "boop" as the ✓ appears |
| `drop-in` | `.meter-guess` (Hot Take guess avatars), `.podium-spot` (finale) | 0.5 s / 0.6 s · overshoot 1.6 | Drops in from 120 px above |
| `sweep` | `.meter-needle`: Hot Take needle | 2.2 s · `cubic-bezier(0.2, 0.9, 0.3, 1.15)` · delay 1.2 s | Needle swings from 0 to the real answer, slight overshoot |
| `pop-late` | `.meter-needle span` (needle's number, delay 3.2 s), `.meter-points` (+points badges, delay 3.4 s) | 0.4–0.5 s · overshoot 1.8 | Pops from nothing once the needle lands |
| `fade-late` | `.ht-verdict`: "Mia said 7!" line | 0.5 s · delay 3.4 s | Fades in after the needle lands |
| `slide-in` | `.score-row`: scoreboard rows (stagger 0.08 s per row) | 0.5 s · overshoot 1.4 | Rows slide in from the left, one by one |
| `fo-deal` | `.fo-card` (answer cards, stagger 0.08 s); `.dd-art-frame` (Doodle Dash drawing) | 0.45 s / 0.5 s · overshoot 1.6 | Dealt like playing cards: up from 40 px, tilted −4°, from 85 % |
| `fo-focus` | `.fo-rcell .fo-card`: a fake that fooled someone, at its reveal beat | 0.6 s · overshoot 1.8 · delay `--t` | The card wakes up from dim and puffs to 108 % |
| `fo-dim` | `.fo-rcell.ignored .fo-card`: a fake nobody picked | 0.5 s · delay `--t` | Stays dim (55 %) |
| `fo-truth` | `.fo-rcell.truth .fo-card`: the real answer | 0.9 s · overshoot 1.8 · delay `--t` | Big reveal: swells to 116 %, tilts, settles at 106 % (the card turns mint) |
| `fo-in` | `.fo-voters img` (who picked it, staggered from `--t` + 0.4 s, 0.15 s apart), `.fo-stamp` (name/points badge at `--t` + 1.2 s; truth at + 0.9 s; ignored at + 2 s) | 0.35–0.4 s · overshoot 1.8 | Avatars and badges pop in from 40 % |
| `fo-fill` | `.fo-blank-ans`: the answer filling the fact's blank | 0.6 s · overshoot 1.8 · delay = truth beat | The real word pops into the ____ |
| `fo-sparkle` | `.fo-sparkle`: sparkle art on the real answer card | 1.6 s · ease-in-out · delay `--t` + 0.3 s | Twinkles in, spinning from −40° |
| `step-in` | `.step-in`: wrapper around every in-game TV screen | 0.4 s · ease | Each new screen fades in from 102 % |
| `confetti-fall` | `.confetti-bit`: finale confetti (90 pieces, starting 1.2 s in) | 3.4–5.6 s each · linear · loops | Confetti art falls 1300 px, drifting ±100 px and spinning ±450° |
| `pulse-soft` | `.host-sound`: "Click to turn on sound" hint | 2 s · loops | Slow fade, so it's noticed but not nagging |

### Animation catalog (phones)

| Keyframes | Used on | Duration · easing | What it shows |
|---|---|---|---|
| `ph-step-in` | `.ph-step`: wrapper around every in-game phone screen | 0.3 s · ease | Each new screen rises 14 px and fades in |
| `idle-bob` | `.ph-me-avatar`: your character in the lobby | 2.6 s · loops | Your character floats while you wait |
| `confetti-fall` | `.phone .confetti`: on the winner's phone at the finale (40 small pieces, from 0.5 s) | as above | Winner celebration |

### Motion driven by code

| What | Where | Behavior |
|---|---|---|
| Score count-up | `src/components/CountUp.tsx`, used on the scoreboard | Counts from the old score to the new one over 1.4 s, ease-out cubic; row n starts at 0.5 s + 0.08 s × n |
| Countdown ring (TV) | `.ring` in `src/components/Countdown.tsx` | Stroke drains smoothly (0.1 s linear steps); turns pink and pulses at ≤ 5 s |
| Timer bar (phones) | `.cbar` in `src/components/Countdown.tsx` | Shrinks smoothly (0.1 s linear steps); turns pink in the last 5 s |
| Lock-in chip | `.locked-chip` | Opacity/scale transition 0.2 s, plus `pop` |
| Buttons | `.btn` | Press-down: moves 4 px and the shadow shrinks (0.08 s) |
| Confetti | `src/components/Confetti.tsx` | Each piece gets a random column, size (60–140 % of base), delay, duration (75–125 %), spin and drift |

---

## Locked timings (sound and motion move together)

These numbers are shared between CSS, the sound cues and the game engine. Change one side and the others must follow, or the ding will land before the needle (or the reveal screen will move on mid-animation).

| Moment | CSS | Sound (`useHostSfx.ts`) | Engine |
|---|---|---|---|
| Hot Take needle lands | `.meter-needle`: delay 1.2 s + 2.2 s sweep = **3.4 s**; `.meter-points` and `.ht-verdict` at 3.4 s | `drumroll` 1.2 s, `ding` 3.4 s | Reveal lasts 10 s (`revealMs` in `src/game/hottake/host.ts`) |
| Fake Out / Doodle Dash reveal beats | `--t` per card: **1.5 s + 3.2 s × n** for the n-th fooled fake; the truth's `--t` = 1.5 s + 3.2 s × (number fooled) | `boing` at each fooled card's `--t` + 0.4 s; `ding` at the truth's `--t` + 0.3 s | `BLUFF_REVEAL = { leadMs: 1500, perFakeMs: 3200, truthMs: 6500 }` in `src/game/shared/bluff.ts` sets both `--t` and the reveal length (Doodle Dash adds 1 s) |
| Doodle Dash artist bonus badge | `.dd-artist-points`: truth beat + 1 s (+ the stamp's 1.2 s) | none | same as above |
| Finale | Podium spots: 3rd at 0 s, 2nd at 0.5 s, 1st at 1.0 s; `.finale-title` 1.4 s; confetti from 1.2 s | `drumroll` 0 s, `fanfare` 1.1 s | Finale has no timer |
| Scoreboard | Rows stagger 0.08 s; count-ups start at 0.5 s | `chaching` 0.4 s | Scores screen lasts 9 s |
| Round title card | `.intro` zoom 0.6 s | `whoosh` 0 s, `jingle` 0.35 s | Title card lasts 7 s |

---

## Response format (for ChatGPT)

Answer with only the changes, as drop-in code blocks, each labelled with the file it goes in.

**Sounds** go in `src/lib/sfx.ts`. Replace whole entries of the `SOUNDS` map:

```ts
// src/lib/sfx.ts: replace these entries in SOUNDS
ding: (s, t) => { /* tone()/noise() calls only */ },
boing: (s, t) => { /* ... */ },
```

Rules: use only `s.tone(...)` and `s.noise(...)` (and the note helpers); no audio files, no new libraries; keep peak gains ≤ 0.3; keep the sound within its "Length" above unless asked; keep the name.

**Animations** go in `src/styles/global.css`. Replace whole `@keyframes` blocks and/or the `animation` line of the selectors listed above:

```css
/* src/styles/global.css: replace */
@keyframes drop-in {
  from { transform: translateY(-160px) rotate(-6deg); opacity: 0; }
  60% { transform: translateY(10px) rotate(2deg); }
}
.podium-spot { animation: drop-in 0.8s cubic-bezier(0.3, 1.6, 0.5, 1) both; }
```

Rules: keep class names and keyframe names; prefer `transform` and `opacity` (smooth on TVs and phones); don't change any value in **Locked timings** unless asked, and if you do, list every other place that has to change with it; flag anything new that needs a code change (a new trigger, a new element) in one line at the end.
