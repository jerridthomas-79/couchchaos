# Couch Chaos

An original, family-friendly party game for game night. The TV (or any big screen) runs the game; 3–8 players join from their phone browsers by scanning a QR code. No app, no accounts.

**Play:** open **https://jerridthomas-79.github.io/couchchaos/#/host** on the TV, then scan the QR code with each phone.

## How a game goes

1. **Lobby.** The TV shows a 4-letter room code and a QR code. Each player enters a name and picks one of 8 characters. The first player to join is the **VIP** (crown) and taps **Everybody's in → Start** once 3+ players are in.
2. **Four rounds by default** (the VIP can pick 1–10 on their phone in the lobby; the TV's settings bar has the same control). The first round is a random quick game (never Doodle Dash), no game repeats until every game has been played, and never twice in a row. Each round: title card → play → reveal → scores.
3. **Finale.** Podium for the top 3, confetti, fanfare. The VIP can **Play again** (same room, same players, scores reset) or go **Back to lobby**.

### The mini-games

| Game | What happens | Scoring |
|---|---|---|
| **Hot Take Meter** | One player in the spotlight secretly sets a 0–10 answer ("How much does Mia love rollercoasters?"). Everyone else guesses with a slider. 3 prompts, the spotlight rotates. | Closest guess **300** · within 1 **150** · spotlight **+100** per exact guess |
| **Fake Out** | A weird-but-true fact with a word missing. Everyone writes a fake answer, then picks the real one from the shuffled list (your own fake is hidden from you). 2 facts. | Finding the truth **500** · **250** per player your fake fooled |
| **Doodle Dash** | Everyone draws a secret prompt on their phone (60 s, 3 colors, eraser, undo). Then for each drawing, the others write fake titles and vote for the real one. | Real title **400** · artist **200** per correct guess · **150** per vote on your fake |

### TV settings (lobby)

- **Kid Mode** (on by default): only the easier, kid-safe prompts and facts.
- **No repeats:** the TV remembers which prompts it has used (even across reloads) and only reuses them once the whole pool has been played.
- **Phones stay at 1:1 zoom:** pinch and double-tap zoom are blocked on the phone screens.
- **Timer:** Normal or Relaxed (about 1.5× longer to answer).
- **Sound:** volume of the sound effects. Browsers block sound until the page is clicked once; the TV shows a hint until you do.

Names and typed answers always go through a family-friendly filter.

### If something goes wrong

- **A phone locks, sleeps or drops Wi-Fi:** its seat is held for 60 seconds. Unlock or reopen the page and it rejoins automatically.
- **A player leaves mid-round:** the game carries on without them.
- **The TV is refreshed or closed:** it asks first; if you go ahead, phones show "Game over" and the TV opens a new room.
- **The TV crashes or loses its connection:** after 30 seconds phones offer **Try again** (gets back into the same seat if the TV is still running) or **Join another game**.

## Run it yourself

Needs Node 20.19+ or 22.12+.

```bash
git clone https://github.com/jerridthomas-79/couchchaos.git
cd couchchaos
npm install
npm run dev
```

Open the **Network** URL that Vite prints (e.g. `http://192.168.1.20:5173/#/host`) on the TV, and phones on the same Wi-Fi can scan the QR code. If you open the TV page on `localhost`, the QR code still points phones at your computer's network address.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on your local network |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the built `dist/` locally |
| `npm run typecheck` | TypeScript only |

### Testing without friends

URL flags on the **TV** page:

| Flag | Effect |
|---|---|
| `?dev=1` | **+ Bot / + 3 Bots** buttons in the lobby (always on in `npm run dev`). Bots answer, draw squiggles and vote. |
| `?fast=1` | Timers at about ⅓ speed |
| `?only=fakeout` | (Needs `?dev=1` outside `npm run dev`.) Play only these mini-games (`hottake`, `fakeout`, `doodledash`, comma-separated) |
| `?net=local` | **Offline mode:** no server. Put it on every tab; tabs in the same browser talk to each other. One tab is the TV (`/?net=local#/host`), the others are phones (`/?net=local#/`). |

Example: `http://localhost:5173/?net=local&dev=1&fast=1#/host`

Other routes: `#/assets` previews every piece of art on light and dark backgrounds, with a board to play each sound effect.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`: install, `npm run assets:check`, build, publish to **GitHub Pages**. One-time setup in the repo: **Settings → Pages → Source: GitHub Actions**. The site uses relative paths, so it works under any Pages URL.

### Supabase (the realtime connection)

Phones and the TV talk through **Supabase Realtime** on a channel named `room:<CODE>`: Broadcast for messages and Presence for who's connected. There are no database tables. The TV is in charge: it holds the game state, runs the timers and does the scoring. Phones only send inputs and show what the TV tells them. Drawings go phone → TV only (about 25 KB each) and are never rebroadcast.

The project URL and **publishable** key are in `.env` (committed on purpose: the publishable key is designed to be public in browser apps, and nothing secret is in the frontend). To use your own Supabase project, create one (free plan is fine), then put its URL and publishable key in `.env`, or in a git-ignored `.env.local` to override just on your machine. Free projects pause after a week without use; restore it from the Supabase dashboard if the game stops connecting.

## Adding prompts

All content is JSON in `src/content/`. Every entry has an `id` (unique) and `kid` (`true` = shown in Kid Mode). Rebuild or push and it's live.

- **`hottake.json`:** a debatable "hot take". `text` uses `{name}` for the spotlight player (keep it short enough to fit on one line on the TV, about 44 characters plus the name), `self` is the version shown to the spotlight player, and `low`/`high` label 0 and 10.
  ```json
  { "id": "ht061", "kid": true, "text": "Camping is the best vacation. Agree, {name}?", "self": "Camping is the best vacation. Do YOU agree?", "low": "Never again", "high": "Live in a tent" }
  ```
- **`fakeout.json`:** `text` has exactly one `____` blank. `answer` is the truth, `alts` are other spellings that count as the truth (fakes matching them are bounced), and `lies` are the game's own fakes, also used by bots.
  ```json
  { "id": "fo070", "kid": true, "text": "Sea otters keep a favorite ____ in a pouch of skin under their arm.", "answer": "rock", "alts": ["stone", "pebble"], "lies": ["shell", "snack", "fish"] }
  ```
- **`doodledash.json`:** a short, drawable `text`, ideally 32 characters or fewer (prompts that fit are also used as the game's fake titles).
  ```json
  { "id": "dd065", "kid": true, "text": "a snail with a jetpack" }
  ```

## Art (swapping placeholders for real art)

Everything visual is a PNG in `public/assets/`, described by **`public/assets/manifest.json`** (file, size, transparency, where it's used, and a ready-made image prompt). The game currently uses generated placeholder art; replacing a PNG needs no code changes.

1. Paste **`docs/CHATGPT_ASSET_HANDOFF.md`** into ChatGPT (style guide, rules, the 8 characters and every asset spec), then ask e.g. `Render: avatar_01, avatar_02`.
2. Save the image over the file in `public/assets/…` (or run `npm run assets:fit <id> ~/Downloads/image.png` to resize, trim or knock out a white background to spec).
3. `npm run assets:check` to validate size, transparency, file budget and stray files.
4. `npm run assets:mark <id>` to mark it final, bump the version (cache-bust) and regenerate the docs. Then push.

| Command | What it does |
|---|---|
| `npm run assets:placeholders` | Create any missing art as labelled placeholders (`--force` redraws placeholders only, never real art) |
| `npm run assets:check` | Validate every asset against the manifest |
| `npm run assets:fit <id> [file]` | Fit a PNG to its spec (`--contain`, `--cover`, `--trim`, `--knockout`, `--all` …) |
| `npm run assets:mark <id…>` | Mark final, bump version, regenerate docs (`--new` marks every replaced file) |
| `npm run assets:docs` | Regenerate `docs/ASSETS.md` and `docs/CHATGPT_ASSET_HANDOFF.md` |

See `docs/ASSETS.md` for the full asset list.

## Sounds and animations

**`docs/SFX_AND_ANIMATION_HANDOFF.md`** is the brief for changing how the game sounds and moves: a catalog of every sound effect (all synthesized in `src/lib/sfx.ts`, no audio files) and every animation (CSS in `src/styles/global.css`), when each fires, the timings that are locked to the game code, and a response format so ChatGPT can hand back drop-in code. Audition sounds on the **Sound effects** board at the top of `#/assets`.

## Project layout

```
src/
  screens/       HostScreen (TV), PhoneScreen, AssetPreview
  host/          HostController (room, seats, settings), TV sound cues
  phone/         PhoneController (join, reconnect, submit with retries)
  net/           Supabase + offline transports, message protocol
  game/
    engine.ts    round flow: intro → play (one or more stages) → reveal → scores → finale
    hottake/ fakeout/ doodledash/   each: host.ts (rules + scoring), HostViews, PhoneViews
    shared/      write-a-fake / vote / reveal logic used by Fake Out and Doodle Dash
    views/       shared TV/phone screens (intro, scores, podium)
  content/       prompts (JSON) and the 8 characters
  lib/           sound effects, name filter, room codes, storage
scripts/assets/  placeholder generator, checker, fitter, docs
public/assets/   art + manifest.json
```

Built with Vite, TypeScript, Preact, Supabase Realtime and `qrcode`. Fonts: Baloo 2 and Nunito, self-hosted. Sounds are synthesized with Web Audio.
