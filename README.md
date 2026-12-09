# Couch Chaos

An original, family-friendly party game for game night. The TV shows the game and everyone plays from their phone browser (no app install).

> Work in progress. Phases 1–2 (scaffold, asset system, lobby) are done. The full README (setup, deploy, adding prompts) comes in Phase 7.

## Quick start

```bash
npm install
npm run dev          # serves on your LAN (--host); open the "Network" URL on the TV and phones
```

Routes: `#/host` (TV screen), `#/` (phone join screen), `#/assets` (asset preview).

Realtime runs on Supabase (Broadcast + Presence, no tables). The public URL + publishable key are in `.env`; a git-ignored `.env.local` can override them.

**Offline test mode:** add `?net=local` to every tab (e.g. `/?net=local#/host` plus a few `/?net=local#/` tabs). Tabs in one browser talk to each other directly, no server needed. Add `&dev=1` on the host for the bot-player buttons (they're always on in `npm run dev`).

**Testing flags (host URL):** `dev=1` bot buttons · `fast=1` short timers · `only=fakeout` (or `hottake`, comma list) plays just those mini-games.

## Assets

All art lives in `public/assets/` and is described by `public/assets/manifest.json`.

```bash
npm run assets:placeholders   # create any missing art as labelled placeholders
npm run assets:check          # validate every file (size, alpha, budget, strays)
npm run assets:fit <id> [file.png]   # resize/pad/fix a PNG to its manifest spec
npm run assets:mark <id>      # mark final + bump version (cache-bust) + regenerate docs
npm run assets:docs           # regenerate docs/ASSETS.md and docs/CHATGPT_ASSET_HANDOFF.md
```

To get art made, paste `docs/CHATGPT_ASSET_HANDOFF.md` into ChatGPT and say `Render: avatar_01, avatar_02`.
