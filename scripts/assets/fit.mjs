#!/usr/bin/env node
// npm run assets:fit <id> [source.png] [options]
// npm run assets:fit -- --all
//
// Resizes / pads / crops an image to its manifest size, fixes transparency, and writes it
// to the manifest path. The original is backed up to .asset-originals/ (git-ignored) first.
//
//   <id>            manifest id or filename, e.g. avatar_03 or avatar_03.png
//   [source.png]    optional new file (e.g. ~/Downloads/avatar_03.png). Default: the file already in place.
//   --contain       fit inside and pad (default for transparent assets)
//   --cover         fill and crop the overflow from the center (default for opaque assets)
//   --stretch       ignore aspect ratio
//   --trim          transparent assets: crop to the visible subject first, then re-pad by --pad
//   --pad <pct>     padding used with --trim (default 8)
//   --knockout      transparent assets: remove a solid background (e.g. a white box) by
//                   flood-filling from the edges with the corner color
//   --tolerance <n> color distance for --knockout (default 28)
//   --bg <#hex>     opaque assets: color to flatten transparency onto (default Ink #1B1530)
//   --all           fit every manifest file whose size or alpha is wrong
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  loadManifest, findAsset, assetPath, readPngHeader, decodePng, encodePng, isPlaceholderFile,
  resize, blit, crop, newImage, hexToRgb, budgetKB, kb, ROOT, PALETTE, c,
} from './lib.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f, d) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const valueFlags = new Set(['--pad', '--tolerance', '--bg']);
const positional = args.filter((a, i) => !a.startsWith('--') && !valueFlags.has(args[i - 1]));

const manifest = loadManifest();

function usage(msg) {
  if (msg) console.error(c.red(msg) + '\n');
  console.error('Usage: npm run assets:fit <id> [source.png] [--contain|--cover|--stretch] [--trim] [--knockout] [--bg #hex]');
  console.error('       npm run assets:fit -- --all');
  process.exit(1);
}

function knockout(img, tol) {
  const { width: w, height: h, data } = img;
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => (y * w + x) * 4);
  // Use the most common corner color as the key.
  const key = corners.map((i) => [data[i], data[i + 1], data[i + 2]])
    .sort((p, q) => corners.filter((i) => dist([data[i], data[i + 1], data[i + 2]], q) < tol).length -
                    corners.filter((i) => dist([data[i], data[i + 1], data[i + 2]], p) < tol).length)[0];
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  let removed = 0;
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    const i = p * 4;
    const d = dist([data[i], data[i + 1], data[i + 2]], key);
    if (data[i + 3] === 0 || d < tol) {
      data[i + 3] = 0; removed++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) stack.push(p - 1);
      if (x < w - 1) stack.push(p + 1);
      if (y > 0) stack.push(p - w);
      if (y < h - 1) stack.push(p + w);
    } else if (d < tol * 2) {
      data[i + 3] = Math.min(data[i + 3], Math.round(255 * (d - tol) / tol)); // soft edge
    }
  }
  return Math.round((removed / (w * h)) * 100);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function trimToContent(img) {
  const { width: w, height: h, data } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return img;
  return crop(img, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

function fitOne(a, src) {
  const dest = assetPath(a);
  const rel = path.relative(ROOT, dest);
  const srcPath = src ? path.resolve(src.replace(/^~(?=$|\/)/, os.homedir())) : dest;
  if (!fs.existsSync(srcPath)) usage(`Source not found: ${srcPath}`);
  const buf = fs.readFileSync(srcPath);
  if (!readPngHeader(buf)) {
    usage(`${srcPath} is not a PNG. Open it in Preview and use File > Export… > PNG, then run this again.`);
  }
  let img = decodePng(buf);
  const before = `${img.width}x${img.height}`;
  const steps = [];

  if (a.transparent && flag('--knockout')) {
    const pct = knockout(img, Number(opt('--tolerance', 28)));
    steps.push(`knocked out background (${pct}% of pixels)`);
  }
  if (a.transparent && flag('--trim')) {
    img = trimToContent(img);
    const pad = Number(opt('--pad', 8)) / 100;
    const innerW = Math.round(a.width * (1 - pad * 2)), innerH = Math.round(a.height * (1 - pad * 2));
    const s = Math.min(innerW / img.width, innerH / img.height);
    img = resize(img, Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)));
    const canvas = newImage(a.width, a.height);
    blit(canvas, img, Math.round((a.width - img.width) / 2), Math.round((a.height - img.height) / 2));
    img = canvas;
    steps.push(`trimmed + padded ${pad * 100}%`);
  }

  if (img.width !== a.width || img.height !== a.height) {
    const srcAR = img.width / img.height, dstAR = a.width / a.height;
    let mode = flag('--stretch') ? 'stretch' : flag('--cover') ? 'cover' : flag('--contain') ? 'contain' : a.transparent ? 'contain' : 'cover';
    if (Math.abs(srcAR / dstAR - 1) < 0.01) mode = 'stretch';
    if (mode === 'stretch') {
      img = resize(img, a.width, a.height);
    } else {
      const s = mode === 'cover' ? Math.max(a.width / img.width, a.height / img.height) : Math.min(a.width / img.width, a.height / img.height);
      const sw = Math.max(1, Math.round(img.width * s)), sh = Math.max(1, Math.round(img.height * s));
      img = resize(img, sw, sh);
      if (mode === 'cover') {
        img = crop(img, Math.floor((sw - a.width) / 2), Math.floor((sh - a.height) / 2), a.width, a.height);
      } else {
        const canvas = newImage(a.width, a.height, a.transparent ? [0, 0, 0, 0] : [...hexToRgb(opt('--bg', PALETTE.Ink)), 255]);
        blit(canvas, img, Math.round((a.width - sw) / 2), Math.round((a.height - sh) / 2));
        img = canvas;
      }
    }
    steps.push(`${mode} ${before} → ${a.width}x${a.height}`);
  }

  if (!a.transparent) {
    // Flatten any transparency onto the background color.
    const bg = newImage(a.width, a.height, [...hexToRgb(opt('--bg', PALETTE.Ink)), 255]);
    blit(bg, img, 0, 0);
    img = bg;
  }

  // Back up whatever is at the destination (unless it's just a placeholder).
  if (fs.existsSync(dest)) {
    const old = fs.readFileSync(dest);
    if (!isPlaceholderFile(old)) {
      const backup = path.join(ROOT, '.asset-originals', `${a.file.replace(/\.png$/, '')}.${Date.now()}.png`);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.writeFileSync(backup, old);
      steps.push(`backup → ${path.relative(ROOT, backup)}`);
    }
  }
  const out = encodePng(img, { alpha: a.transparent });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, out);
  const size = kb(out.length), max = budgetKB(a);
  console.log(c.green(`✓ ${a.id}`) + ` → ${rel}  ${a.width}x${a.height}  ${a.transparent ? 'RGBA' : 'RGB'}  ${size}KB`);
  for (const s of steps) console.log(c.dim('    ' + s));
  if (size > max) console.log(c.yellow(`    ! ${size}KB is still over the ${max}KB budget. Ask ChatGPT for flatter colors / less noise, or run it through a PNG optimizer (e.g. ImageOptim on the Mac).`));
  return size <= max;
}

if (flag('--all')) {
  let n = 0;
  for (const a of manifest.assets) {
    const p = assetPath(a);
    if (!fs.existsSync(p)) continue;
    const h = readPngHeader(fs.readFileSync(p));
    if (!h) { console.log(c.yellow(`skip ${a.id}: not a PNG (convert it first)`)); continue; }
    if (h.width !== a.width || h.height !== a.height || h.hasAlpha !== a.transparent) { fitOne(a); n++; }
  }
  console.log(n ? `\nFitted ${n} file(s). Now run: npm run assets:check` : 'Nothing needed fitting.');
} else {
  if (!positional[0]) usage();
  const a = findAsset(manifest, positional[0]);
  if (!a) usage(`No asset "${positional[0]}" in the manifest. Run npm run assets:check to see the ids.`);
  fitOne(a, positional[1]);
  console.log('\nNext: npm run assets:check');
}
