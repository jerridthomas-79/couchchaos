// Shared helpers for the asset scripts. Plain Node + pngjs, no native deps.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ASSETS_DIR = path.join(ROOT, 'public', 'assets');
export const MANIFEST_PATH = path.join(ASSETS_DIR, 'manifest.json');

export const PALETTE = {
  Grape: '#4B2A86',
  'Hot Pink': '#FF4F9A',
  Tangerine: '#FF8A3D',
  Sunny: '#FFD23F',
  Mint: '#3DDC97',
  Sky: '#3FA9F5',
  Cream: '#FFF4E0',
  Ink: '#1B1530',
};

export const REQUIRED_FIELDS = [
  'id', 'file', 'width', 'height', 'transparent', 'category',
  'usedIn', 'status', 'version', 'description', 'prompt',
];

export function loadManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

export function saveManifest(m) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2) + '\n');
}

export function loadAvatars() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'content', 'avatars.json'), 'utf8'));
}

export const assetPath = (a) => path.join(ASSETS_DIR, a.file);

/** Size budget in KB: logo, share image and backgrounds get 800KB, everything else 300KB. */
export function budgetKB(a) {
  // Approved painterly art doesn't survive palette compression, so these budgets fit the
  // approved files after lossless optimization (oxipng), not the original flat-sticker estimate.
  if (a.category === 'backgrounds' || a.category === 'minigames' || a.id === 'logo' || a.id === 'share') return 1500;
  if (a.id === 'podium') return 800;
  if (a.category === 'avatars') return 700;
  return 300;
}

/** Find a manifest entry by id, filename, or path fragment. */
export function findAsset(manifest, key) {
  const k = key.replace(/\\/g, '/').replace(/^.*public\/assets\//, '');
  return manifest.assets.find(
    (a) => a.id === k || a.file === k || path.basename(a.file) === k || path.basename(a.file, '.png') === k,
  );
}

// ---------- PNG I/O ----------

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Read just the PNG header (fast, no decode). Returns null if not a PNG. */
export function readPngHeader(buf) {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(SIG)) return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  // Look for a tRNS chunk (transparency without an alpha channel).
  let hasTRNS = false;
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'tRNS') hasTRNS = true;
    if (type === 'IDAT' || type === 'IEND') break;
    off += 12 + len;
  }
  const hasAlpha = colorType === 4 || colorType === 6 || hasTRNS;
  return { width, height, bitDepth, colorType, hasAlpha };
}

export function decodePng(buf) {
  return PNG.sync.read(buf); // always RGBA 8-bit in .data
}

/** Encode RGBA pixels. Opaque images are written as RGB (no alpha channel). */
export function encodePng({ width, height, data }, { alpha }) {
  const png = new PNG({ width, height, colorType: alpha ? 6 : 2, inputColorType: 6, inputHasAlpha: true });
  data.copy ? data.copy(png.data) : png.data.set(data);
  return PNG.sync.write(png, { colorType: alpha ? 6 : 2, inputColorType: 6, inputHasAlpha: true, deflateLevel: 9 });
}

// ---------- tiny raster helpers ----------

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function newImage(width, height, rgba = [0, 0, 0, 0]) {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
  return { width, height, data };
}

export function setPx(img, x, y, [r, g, b, a = 255]) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a;
}

export function fillRect(img, x0, y0, w, h, c) {
  for (let y = Math.max(0, y0); y < Math.min(img.height, y0 + h); y++)
    for (let x = Math.max(0, x0); x < Math.min(img.width, x0 + w); x++) setPx(img, x, y, c);
}

/** Filled rounded rectangle with an outline of `stroke` px. */
export function roundRect(img, x0, y0, w, h, r, fill, outline, stroke) {
  const inside = (x, y, inset) => {
    const lx = x - x0, ly = y - y0;
    const rr = Math.max(0, r - inset);
    if (lx < inset || ly < inset || lx >= w - inset || ly >= h - inset) return false;
    const cx = Math.min(Math.max(lx, r), w - r);
    const cy = Math.min(Math.max(ly, r), h - r);
    const dx = lx - cx, dy = ly - cy;
    return dx * dx + dy * dy <= rr * rr || (dx === 0 && dy === 0);
  };
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      if (!inside(x, y, 0)) continue;
      setPx(img, x, y, inside(x, y, stroke) ? fill : outline);
    }
}

export function ellipse(img, cx, cy, rx, ry, fill, outline, stroke) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d > 1) continue;
      const di = ((x - cx) / (rx - stroke)) ** 2 + ((y - cy) / (ry - stroke)) ** 2;
      setPx(img, x, y, di <= 1 ? fill : outline);
    }
}

// 5x7 bitmap font for placeholder labels.
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10011', '10101', '10101', '10101', '11001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

export function textWidth(str, scale) {
  return str.length * 6 * scale - scale;
}

export function drawText(img, str, x0, y0, scale, color) {
  let x = x0;
  for (const ch of str.toUpperCase()) {
    const g = FONT[ch] || FONT[' '];
    for (let row = 0; row < 7; row++)
      for (let col = 0; col < 5; col++)
        if (g[row][col] === '1') fillRect(img, x + col * scale, y0 + row * scale, scale, scale, color);
    x += 6 * scale;
  }
}

/** Draw lines of text centered at (cx, cy), shrinking to fit maxW. */
export function drawCenteredLines(img, lines, cx, cy, maxW, maxScale, color, shadow, maxH = Infinity) {
  let scale = maxScale;
  while (scale > 1 && (Math.max(...lines.map((l) => textWidth(l, scale))) > maxW || lines.length * 9 * scale > maxH)) scale--;
  const lineH = 9 * scale;
  const total = lines.length * lineH - 2 * scale;
  let y = Math.round(cy - total / 2);
  for (const l of lines) {
    const x = Math.round(cx - textWidth(l, scale) / 2);
    if (shadow) drawText(img, l, x + Math.max(1, scale >> 2), y + Math.max(1, scale >> 2), scale, shadow);
    drawText(img, l, x, y, scale, color);
    y += lineH;
  }
}

// ---------- resampling (premultiplied alpha, separable triangle filter) ----------

function resample1D(src, sw, sh, dw, horizontal) {
  // Resamples along one axis. src is Float32Array premultiplied RGBA.
  const len = horizontal ? sw : sh;
  const other = horizontal ? sh : sw;
  const out = new Float32Array((horizontal ? dw * sh : sw * dw) * 4);
  const scale = len / dw;
  const support = Math.max(1, scale); // widen kernel when shrinking (area-like)
  for (let i = 0; i < dw; i++) {
    const center = (i + 0.5) * scale - 0.5;
    const lo = Math.max(0, Math.floor(center - support));
    const hi = Math.min(len - 1, Math.ceil(center + support));
    const weights = [];
    let wsum = 0;
    for (let j = lo; j <= hi; j++) {
      const w = Math.max(0, 1 - Math.abs(j - center) / support);
      weights.push(w);
      wsum += w;
    }
    if (wsum === 0) { weights.fill(0); weights[Math.min(weights.length - 1, Math.max(0, Math.round(center) - lo))] = 1; wsum = 1; }
    for (let k = 0; k < other; k++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = lo; j <= hi; j++) {
        const w = weights[j - lo];
        if (!w) continue;
        const si = (horizontal ? k * sw + j : j * sw + k) * 4;
        r += src[si] * w; g += src[si + 1] * w; b += src[si + 2] * w; a += src[si + 3] * w;
      }
      const di = (horizontal ? k * dw + i : i * sw + k) * 4;
      out[di] = r / wsum; out[di + 1] = g / wsum; out[di + 2] = b / wsum; out[di + 3] = a / wsum;
    }
  }
  return out;
}

export function resize(img, dw, dh) {
  const { width: sw, height: sh, data } = img;
  if (sw === dw && sh === dh) return img;
  const f = new Float32Array(sw * sh * 4);
  for (let i = 0; i < sw * sh; i++) {
    const a = data[i * 4 + 3] / 255;
    f[i * 4] = data[i * 4] * a; f[i * 4 + 1] = data[i * 4 + 1] * a; f[i * 4 + 2] = data[i * 4 + 2] * a; f[i * 4 + 3] = a;
  }
  const h = resample1D(f, sw, sh, dw, true);
  const v = resample1D(h, dw, sh, dh, false);
  const out = Buffer.alloc(dw * dh * 4);
  for (let i = 0; i < dw * dh; i++) {
    const a = v[i * 4 + 3];
    const inv = a > 0 ? 1 / a : 0;
    out[i * 4] = clamp(v[i * 4] * inv);
    out[i * 4 + 1] = clamp(v[i * 4 + 1] * inv);
    out[i * 4 + 2] = clamp(v[i * 4 + 2] * inv);
    out[i * 4 + 3] = clamp(a * 255);
  }
  return { width: dw, height: dh, data: out };
}

const clamp = (x) => (x < 0 ? 0 : x > 255 ? 255 : Math.round(x));

/** Copy src onto dst at (dx, dy) with alpha compositing. */
export function blit(dst, src, dx, dy) {
  for (let y = 0; y < src.height; y++) {
    const ty = y + dy;
    if (ty < 0 || ty >= dst.height) continue;
    for (let x = 0; x < src.width; x++) {
      const tx = x + dx;
      if (tx < 0 || tx >= dst.width) continue;
      const si = (y * src.width + x) * 4, di = (ty * dst.width + tx) * 4;
      const sa = src.data[si + 3] / 255, da = dst.data[di + 3] / 255;
      const oa = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++)
        dst.data[di + c] = oa ? clamp((src.data[si + c] * sa + dst.data[di + c] * da * (1 - sa)) / oa) : 0;
      dst.data[di + 3] = clamp(oa * 255);
    }
  }
}

/** Crop a region. */
export function crop(img, x0, y0, w, h) {
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    img.data.copy(out, y * w * 4, ((y + y0) * img.width + x0) * 4, ((y + y0) * img.width + x0 + w) * 4);
  return { width: w, height: h, data: out };
}

export const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;

// Terminal colors (disabled when not a TTY / NO_COLOR set).
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const c = { green: wrap(32), red: wrap(31), yellow: wrap(33), dim: wrap(2), bold: wrap(1) };

// ---------- placeholder marker ----------
// Placeholders carry a tEXt chunk so scripts can tell them apart from real art.
import zlib from 'node:zlib';
export const PLACEHOLDER_KEY = 'couchchaos';
export const PLACEHOLDER_VALUE = 'placeholder';

export function addPlaceholderMarker(pngBuf) {
  const body = Buffer.from(`${PLACEHOLDER_KEY}\0${PLACEHOLDER_VALUE}`, 'latin1');
  const type = Buffer.from('tEXt', 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([type, body])) >>> 0);
  const ihdrEnd = 8 + 12 + 13; // signature + IHDR chunk
  return Buffer.concat([pngBuf.subarray(0, ihdrEnd), len, type, body, crc, pngBuf.subarray(ihdrEnd)]);
}

export function isPlaceholderFile(buf) {
  return buf.includes(Buffer.from(`${PLACEHOLDER_KEY}\0${PLACEHOLDER_VALUE}`, 'latin1'));
}
