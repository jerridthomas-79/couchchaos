#!/usr/bin/env node
// npm run assets:placeholders [-- --force]
// Creates a placeholder PNG for every manifest asset whose file is missing.
// --force also regenerates existing placeholder files. Real art is never touched.
import fs from 'node:fs';
import path from 'node:path';
import {
  loadManifest, loadAvatars, assetPath, encodePng, addPlaceholderMarker, isPlaceholderFile,
  newImage, fillRect, roundRect, ellipse, drawCenteredLines, hexToRgb, PALETTE, c, ROOT,
} from './lib.mjs';

const force = process.argv.includes('--force');
const manifest = loadManifest();
const avatarColor = Object.fromEntries(loadAvatars().map((a) => [a.id, a.color]));

const CATEGORY_COLOR = {
  brand: PALETTE['Hot Pink'],
  backgrounds: PALETTE.Grape,
  avatars: PALETTE.Mint,
  minigames: PALETTE.Sky,
  ui: PALETTE.Tangerine,
  fx: PALETTE.Sunny,
};
const INK = [...hexToRgb(PALETTE.Ink), 255];
const CREAM = [...hexToRgb(PALETTE.Cream), 255];

const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const shade = ([r, g, b, a], f) => [Math.round(r * f), Math.round(g * f), Math.round(b * f), a];
const mix = ([r, g, b, a], [r2, g2, b2], t) => [Math.round(r + (r2 - r) * t), Math.round(g + (g2 - g) * t), Math.round(b + (b2 - b) * t), a];

function makePlaceholder(a) {
  const { width: W, height: H } = a;
  const base = [...hexToRgb(avatarColor[a.id] || CATEGORY_COLOR[a.category] || PALETTE.Sky), 255];
  const textColor = lum(base) > 150 ? INK : CREAM;
  const shadow = lum(base) > 150 ? null : INK;
  const stroke = Math.max(2, Math.round(Math.min(W, H) * 0.02));
  const img = newImage(W, H, a.transparent ? [0, 0, 0, 0] : base);
  const pad = Math.round(Math.min(W, H) * 0.08);
  const labels = [a.id, `${W}X${H}`, a.transparent ? 'TRANSPARENT' : 'OPAQUE'];
  let labelBox = { cx: W / 2, cy: H / 2, w: W - pad * 2 };

  if (!a.transparent) {
    // Diagonal stripes + border so the frame edges are visible.
    const stripe = mix(base, [255, 255, 255], 0.08);
    const step = Math.round(Math.min(W, H) / 12);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (Math.floor((x + y) / step) % 2 === 0) {
          const i = (y * W + x) * 4;
          img.data[i] = stripe[0]; img.data[i + 1] = stripe[1]; img.data[i + 2] = stripe[2];
        }
    fillRect(img, 0, 0, W, stroke, INK); fillRect(img, 0, H - stroke, W, stroke, INK);
    fillRect(img, 0, 0, stroke, H, INK); fillRect(img, W - stroke, 0, stroke, H, INK);
    // Label tag in the top-left corner so the placeholder doesn't fight the UI on top.
    const pw = Math.round(W * 0.3), ph = Math.round(Math.min(H * 0.14, pw * 0.4));
    const px = Math.round(W * 0.03), py = Math.round(W * 0.03);
    roundRect(img, px, py, pw, ph, Math.round(ph * 0.15), shade(base, 0.7), INK, stroke);
    labelBox = { cx: px + pw / 2, cy: py + ph / 2, w: pw * 0.9, h: ph * 0.85 };
  } else if (a.category === 'avatars') {
    const r = (Math.min(W, H) - pad * 2) / 2;
    ellipse(img, W / 2, H / 2, r * 0.82, r, base, INK, stroke * 2);
    ellipse(img, W / 2 - r * 0.25, H / 2 - r * 0.35, r * 0.1, r * 0.13, INK, INK, 1);
    ellipse(img, W / 2 + r * 0.25, H / 2 - r * 0.35, r * 0.1, r * 0.13, INK, INK, 1);
    labelBox = { cx: W / 2, cy: H / 2 + r * 0.2, w: r * 1.5 };
  } else if (a.id === 'card_frame') {
    const band = Math.round(W * 0.07);
    roundRect(img, pad / 2, pad / 2, W - pad, H - pad, band, base, INK, stroke);
    roundRect(img, pad / 2 + band, pad / 2 + band, W - pad - band * 2, H - pad - band * 2, band / 2, [0, 0, 0, 0], INK, stroke);
    // Label goes on the bottom band: the middle must stay clear (answers are drawn there).
    labelBox = { cx: W / 2, cy: H - pad / 2 - band / 2, w: W - pad - band * 4, h: band * 0.6, oneLine: true };
  } else if (a.id === 'podium') {
    const bw = Math.round((W - pad * 2) / 3);
    const heights = [0.6, 0.85, 0.42];
    heights.forEach((hf, i) => {
      const bh = Math.round((H - pad * 2) * hf);
      roundRect(img, pad + i * bw, H - pad - bh, bw, bh, stroke * 2, mix(base, [255, 255, 255], i * 0.15), INK, stroke);
    });
    labelBox = { cx: W / 2, cy: H * 0.75, w: W * 0.6, h: H * 0.3 };
  } else if (a.id === 'meter') {
    const th = Math.round(H * 0.5);
    roundRect(img, Math.round(W * 0.04), Math.round((H - th) / 2), Math.round(W * 0.92), th, th / 2, base, INK, stroke);
    labelBox = { cx: W / 2, cy: H / 2, w: W * 0.8, h: th * 0.8 };
  } else {
    roundRect(img, pad, pad, W - pad * 2, H - pad * 2, Math.round(Math.min(W, H) * 0.12), base, INK, stroke);
  }

  const lines = labelBox.oneLine ? [`${a.id}  ${W}X${H}`] : Math.min(W, H) < 200 ? [a.id] : H < 400 ? [`${a.id}  ${W}X${H}`] : labels;
  const maxScale = Math.max(2, Math.round(Math.min(W, H) / 40));
  drawCenteredLines(img, lines, labelBox.cx, labelBox.cy, labelBox.w, maxScale, a.category === 'avatars' ? INK : textColor, a.category === 'avatars' ? null : shadow, labelBox.h);
  return addPlaceholderMarker(encodePng(img, { alpha: a.transparent }));
}

let made = 0, skipped = 0;
for (const a of manifest.assets) {
  const p = assetPath(a);
  const rel = path.relative(ROOT, p);
  if (fs.existsSync(p)) {
    const buf = fs.readFileSync(p);
    if (!isPlaceholderFile(buf)) { console.log(c.dim(`  keep   ${rel}  (real art)`)); skipped++; continue; }
    if (!force) { console.log(c.dim(`  exists ${rel}`)); skipped++; continue; }
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, makePlaceholder(a));
  console.log(c.green(`  wrote  ${rel}`) + c.dim(`  ${a.width}x${a.height}${a.transparent ? ' alpha' : ''}`));
  made++;
}
console.log(`\n${made} placeholder(s) written, ${skipped} left alone.${!force && skipped ? ' Use --force to redraw existing placeholders.' : ''}`);
