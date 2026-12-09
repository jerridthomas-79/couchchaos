#!/usr/bin/env node
// npm run assets:check
// Validates every manifest entry against the file on disk, and flags stray files.
// Exits 1 if anything fails (CI runs this before deploying).
import fs from 'node:fs';
import path from 'node:path';
import {
  loadManifest, assetPath, readPngHeader, decodePng, budgetKB, kb, isPlaceholderFile,
  REQUIRED_FIELDS, ASSETS_DIR, c,
} from './lib.mjs';

const manifest = loadManifest();
let failures = 0, warnings = 0;
const rows = [];

// --- manifest sanity ---
const ids = new Set(), files = new Set();
const manifestErrors = [];
for (const a of manifest.assets) {
  for (const f of REQUIRED_FIELDS) if (a[f] === undefined || a[f] === '') manifestErrors.push(`${a.id ?? '?'}: missing field "${f}"`);
  if (ids.has(a.id)) manifestErrors.push(`duplicate id "${a.id}"`);
  if (files.has(a.file)) manifestErrors.push(`duplicate file "${a.file}"`);
  if (!['placeholder', 'final'].includes(a.status)) manifestErrors.push(`${a.id}: status must be "placeholder" or "final"`);
  if (!Number.isInteger(a.version) || a.version < 1) manifestErrors.push(`${a.id}: version must be an integer >= 1`);
  if (!/\.png$/.test(a.file)) manifestErrors.push(`${a.id}: file must end in .png`);
  ids.add(a.id); files.add(a.file);
}

/** Corner + edge sampling: does a "transparent" asset actually have see-through background? */
function backgroundIsTransparent(img) {
  const { width: w, height: h, data } = img;
  const pts = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, 0], [w >> 1, h - 1], [0, h >> 1], [w - 1, h >> 1]];
  const clear = pts.filter(([x, y]) => data[(y * w + x) * 4 + 3] < 16).length;
  return clear >= 4;
}

for (const a of manifest.assets) {
  const p = assetPath(a);
  const problems = [], notes = [];
  if (!fs.existsSync(p)) {
    problems.push('file missing (run npm run assets:placeholders)');
  } else {
    const buf = fs.readFileSync(p);
    const head = readPngHeader(buf);
    if (!head) {
      problems.push('not a PNG file (maybe a JPEG/WebP renamed .png? run npm run assets:fit)');
    } else {
      if (head.width !== a.width || head.height !== a.height)
        problems.push(`size ${head.width}x${head.height}, expected ${a.width}x${a.height} (npm run assets:fit ${a.id})`);
      if (a.transparent && !head.hasAlpha) problems.push('needs an alpha channel but has none (npm run assets:fit ' + a.id + ')');
      if (!a.transparent && head.hasAlpha) problems.push('must be opaque but has an alpha channel (npm run assets:fit ' + a.id + ')');
      if (a.transparent && head.hasAlpha) {
        try {
          if (!backgroundIsTransparent(decodePng(buf)))
            problems.push('has an alpha channel but the background is not see-through (white box?)');
        } catch (e) { problems.push('PNG could not be decoded: ' + e.message); }
      }
      const size = kb(buf.length), max = budgetKB(a);
      if (size > max) problems.push(`${size}KB is over the ${max}KB budget (npm run assets:fit ${a.id})`);
      notes.push(`${size}KB/${max}KB`);
      const ph = isPlaceholderFile(buf);
      if (a.status === 'final' && ph) problems.push('status is "final" but the file is still the placeholder');
      if (a.status === 'placeholder' && !ph) { notes.push(c.yellow('real art found: run npm run assets:mark ' + a.id)); warnings++; }
    }
  }
  if (problems.length) failures++;
  rows.push({ a, problems, notes });
}

// --- stray files ---
const strays = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { walk(full); continue; }
    const rel = path.relative(ASSETS_DIR, full).split(path.sep).join('/');
    if (rel === 'manifest.json' || e.name === '.DS_Store' || e.name === '.gitkeep') continue;
    if (!files.has(rel)) strays.push(rel);
  }
})(ASSETS_DIR);

// --- report ---
console.log(c.bold('\nCouch Chaos asset check\n'));
if (manifestErrors.length) {
  console.log(c.red('Manifest problems:'));
  for (const m of manifestErrors) console.log(c.red('  ✗ ' + m));
  console.log();
  failures += manifestErrors.length;
}
const idW = Math.max(...manifest.assets.map((a) => a.id.length));
for (const { a, problems, notes } of rows) {
  const tag = a.status === 'final' ? c.green('final') : c.dim('placeholder');
  const line = `${a.id.padEnd(idW)}  ${(a.width + 'x' + a.height).padEnd(9)}  ${tag.padEnd(11)}  ${c.dim(a.file)}`;
  if (problems.length) {
    console.log(c.red('  ✗ ') + line);
    for (const pr of problems) console.log(c.red('      → ' + pr));
  } else {
    console.log(c.green('  ✓ ') + line + '  ' + c.dim(notes.join('  ')));
  }
}
if (strays.length) {
  console.log(c.yellow('\nFiles in public/assets that are not in the manifest:'));
  for (const s of strays) console.log(c.yellow('  ? ' + s + '  (typo in the filename? add it to the manifest or delete it)'));
  warnings += strays.length;
}
const finals = manifest.assets.filter((a) => a.status === 'final').length;
console.log(
  `\n${manifest.assets.length} assets: ${finals} final, ${manifest.assets.length - finals} placeholder.  ` +
  (failures ? c.red(`${failures} FAILED`) : c.green('ALL PASS')) +
  (warnings ? c.yellow(`  (${warnings} warning${warnings > 1 ? 's' : ''})`) : '') + '\n',
);
process.exit(failures ? 1 : 0);
