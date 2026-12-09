#!/usr/bin/env node
// Turns a loosely drawn sprite sheet (for example from an image generator) into an exact pet
// sheet of 192 x 208 frames with a transparent background: 9 rows of 8 columns (1536 x 1872),
// or 9 rows of 16 columns (3072 x 1872) when the picture has more than 8 poses in a row.
//
//   node tools/fit-sheet/fit-sheet.js <input.png> <output.png>
//
// What it does:
// 1. Removes the background. A chroma-key page (solid green, as the prompt asks): every pixel
//    close to the border colour goes, also between the legs, and the green fringe on the edges
//    is cleaned. Otherwise (a grey page): everything connected to the image border that is
//    neither dark (the outline) nor strongly coloured, then the light halo outside the outline.
// 2. Finds each pose (a large shape with a dark outline). Small bits near a pose (tears,
//    motion marks) stay with it; anything else (watermarks, specks) is dropped.
// 3. Groups poses into 9 rows from top to bottom and orders each row from left to right.
// 4. Scales every pose by the same factor and puts it in its cell, centred, keeping its height
//    within the row (so hops still hop).
// 5. Where the app's default poses need more frames than a row has, repeats the row's frames
//    from the start, so no default animation shows an empty cell.
// 16 columns: each row holds two actions, left (columns 0-7) and right (8-15). A pose goes to
// the half of the picture it stands in, so a missing pose never shifts the other half. Each
// half is filled to 8 frames.
//
// Input: 8-bit RGB or RGBA PNG, not interlaced.

const fs = require("fs");
const zlib = require("zlib");

const FW = 192, FH = 208, ROWS = 9, HALF = 8;
const H = FH * ROWS;
const MARGIN_X = 6, MARGIN_BOTTOM = 6, MARGIN_TOP = 4;
// Frames the app's default poses read in each row (app/src/petStates.ts ANIMS).
// One action per row, rows 0-6, all 8 frames. Rows 7-8 are free and keep what they have.
const NEEDED = { 0: 8, 1: 8, 2: 8, 3: 8, 4: 8, 5: 8, 6: 8 };

// ---------- PNG ----------

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG file");
  let pos = 8, width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      interlace = data[12];
    } else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    pos += 12 + len;
  }
  if (depth !== 8 || (type !== 6 && type !== 2) || interlace !== 0) {
    throw new Error(`unsupported PNG: depth ${depth}, colour type ${type}, interlace ${interlace}`);
  }
  const bpp = type === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      out[o] = line[x * bpp];
      out[o + 1] = line[x * bpp + 1];
      out[o + 2] = line[x * bpp + 2];
      out[o + 3] = bpp === 4 ? line[x * bpp + 3] : 255;
    }
    prev = line;
  }
  return { width, height, rgba: out };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  let c = 0xffffffff;
  for (const b of td) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([len, td, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- background ----------

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** 1 for background pixels. */
/** The page colour: the median of the border pixels, channel by channel. */
function borderColour({ width, height, rgba }) {
  const rs = [], gs = [], bs = [];
  const add = (x, y) => {
    const o = (y * width + x) * 4;
    rs.push(rgba[o]);
    gs.push(rgba[o + 1]);
    bs.push(rgba[o + 2]);
  };
  for (let x = 0; x < width; x++) {
    add(x, 0);
    add(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    add(0, y);
    add(width - 1, y);
  }
  const median = (v) => v.sort((a, b) => a - b)[v.length >> 1];
  return [median(rs), median(gs), median(bs)];
}

/** True for a strong page colour (green or blue screen), which is keyed out by colour. */
function isChroma([r, g, b]) {
  return Math.max(r, g, b) - Math.min(r, g, b) >= 80;
}

const KEY_DISTANCE = 110; // how close to the page colour a pixel must be to go

/**
 * Chroma key: every pixel close to the key colour goes, wherever it is. Pixels next to the
 * background lose the key colour's tint (the fringe), so edges don't glow green.
 */
function chromaMask({ width, height, rgba }, key) {
  const bg = new Uint8Array(width * height);
  const [kr, kg, kb] = key;
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    if (rgba[o + 3] < 16 || Math.hypot(rgba[o] - kr, rgba[o + 1] - kg, rgba[o + 2] - kb) < KEY_DISTANCE) bg[i] = 1;
  }
  const strongest = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0; // the key's main channel
  for (let i = 0; i < width * height; i++) {
    if (bg[i]) continue;
    const x = i % width, y = (i / width) | 0;
    let edge = false;
    for (let dy = -2; dy <= 2 && !edge; dy++) {
      for (let dx = -2; dx <= 2 && !edge; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && bg[ny * width + nx]) edge = true;
      }
    }
    if (!edge) continue;
    const o = i * 4;
    const others = [0, 1, 2].filter((c) => c !== strongest).map((c) => rgba[o + c]);
    rgba[o + strongest] = Math.min(rgba[o + strongest], Math.max(...others));
  }
  return bg;
}

function backgroundMask(img) {
  const key = borderColour(img);
  if (isChroma(key)) return chromaMask(img, key);
  const { width, height, rgba } = img;
  const bg = new Uint8Array(width * height);
  const looksLikeBackground = (i) => {
    const o = i * 4;
    if (rgba[o + 3] < 16) return true;
    const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
    const l = lum(r, g, b);
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    // Pale lavender and blue (a hoodie, a laptop) are close to grey; never take them, so a
    // small gap in the outline can't let the background in.
    const cool = b > r + 6 && b > g + 6;
    return l >= 70 && l <= 228 && sat < 60 && !cool;
  };
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  const seed = (i) => {
    if (!bg[i] && looksLikeBackground(i)) {
      bg[i] = 1;
      queue[tail++] = i;
    }
  };
  for (let x = 0; x < width; x++) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    seed(y * width);
    seed(y * width + width - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % width, y = (i / width) | 0;
    if (x > 0) seed(i - 1);
    if (x < width - 1) seed(i + 1);
    if (y > 0) seed(i - width);
    if (y < height - 1) seed(i + width);
  }
  // The light halo outside the outline: peel light pixels that touch the background, a few
  // pixels deep. The dark outline stops it, so the fur inside is kept.
  for (let pass = 0; pass < 8; pass++) {
    const peel = [];
    for (let i = 0; i < width * height; i++) {
      if (bg[i]) continue;
      const o = i * 4;
      const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
      if (lum(r, g, b) < 150) continue;
      if (b > r + 6 && b > g + 6) continue; // lavender or blue is the character, not halo
      const x = i % width, y = (i / width) | 0;
      const touches =
        (x > 0 && bg[i - 1]) || (x < width - 1 && bg[i + 1]) || (y > 0 && bg[i - width]) || (y < height - 1 && bg[i + width]);
      if (touches) peel.push(i);
    }
    if (peel.length === 0) break;
    for (const i of peel) bg[i] = 1;
  }
  return bg;
}

// ---------- shapes ----------

function components({ width, height, rgba }, bg) {
  const label = new Int32Array(width * height).fill(-1);
  const shapes = [];
  const queue = new Int32Array(width * height);
  for (let start = 0; start < width * height; start++) {
    if (bg[start] || label[start] >= 0) continue;
    const id = shapes.length;
    const s = { id, x0: width, y0: height, x1: 0, y1: 0, area: 0, dark: 0 };
    let head = 0, tail = 0;
    label[start] = id;
    queue[tail++] = start;
    while (head < tail) {
      const i = queue[head++];
      const x = i % width, y = (i / width) | 0;
      s.area++;
      const o = i * 4;
      if (lum(rgba[o], rgba[o + 1], rgba[o + 2]) < 90) s.dark++;
      if (x < s.x0) s.x0 = x;
      if (x > s.x1) s.x1 = x;
      if (y < s.y0) s.y0 = y;
      if (y > s.y1) s.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const n = ny * width + nx;
          if (!bg[n] && label[n] < 0) {
            label[n] = id;
            queue[tail++] = n;
          }
        }
      }
    }
    shapes.push(s);
  }
  return { label, shapes };
}

/** Poses: big outlined shapes, each with the small bits that sit inside or right next to it. */
function poses(shapes) {
  const big = shapes.filter((s) => s.area > 6000 && s.dark > 400);
  const out = big.map((s) => ({ ...s, ids: new Set([s.id]) }));
  const near = 12;
  for (const s of shapes) {
    if (big.includes(s) || s.area < 20) continue;
    const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
    const home = out.find((p) => cx >= p.x0 - near && cx <= p.x1 + near && cy >= p.y0 - near && cy <= p.y1 + near);
    if (!home) continue; // a watermark or a speck
    home.ids.add(s.id);
    home.x0 = Math.min(home.x0, s.x0);
    home.y0 = Math.min(home.y0, s.y0);
    home.x1 = Math.max(home.x1, s.x1);
    home.y1 = Math.max(home.y1, s.y1);
  }
  return out;
}

/** Splits poses into rows by their vertical centres, top to bottom; each row left to right. */
function rowsOf(list) {
  const sorted = [...list].sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1));
  const rows = [];
  for (const p of sorted) {
    const cy = (p.y0 + p.y1) / 2;
    const row = rows[rows.length - 1];
    const rowCy = row && row.reduce((t, q) => t + (q.y0 + q.y1) / 2, 0) / row.length;
    const height = p.y1 - p.y0;
    if (row && Math.abs(cy - rowCy) < height * 0.5) row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => row.sort((a, b) => a.x0 - b.x0));
}

// ---------- layout ----------

/** Repeats a list from the start until it has `n` items (or returns it as is if empty or long enough). */
function fill(list, n) {
  const out = [...list];
  for (let k = 0; list.length > 0 && out.length < n; k++) out.push(list[k % list.length]);
  return out;
}

/**
 * Which pose goes in which cell. 8 columns when no row has more than 8 poses, else 16.
 * Returns { cols, cells }: cells[row][col] is a pose or undefined.
 */
function layout(rows, srcWidth) {
  const wide = rows.some((row) => row.length > HALF);
  if (!wide) {
    return { cols: HALF, cells: rows.map((row, r) => fill(row, NEEDED[r] ?? 0).slice(0, HALF)) };
  }
  const mid = srcWidth / 2;
  const cells = rows.map((row) => {
    const left = row.filter((p) => (p.x0 + p.x1) / 2 < mid);
    const right = row.filter((p) => (p.x0 + p.x1) / 2 >= mid);
    if (left.length > HALF || right.length > HALF) throw new Error(`a half-row has more than ${HALF} poses`);
    const half = (list) => [...fill(list, HALF), ...Array(HALF).fill(undefined)].slice(0, HALF);
    return [...half(left), ...half(right)];
  });
  return { cols: 2 * HALF, cells };
}

// ---------- placing ----------

/** Area-averaged, alpha-weighted sample of the source pose at a destination pixel. */
function samplePose(src, label, pose, sx0, sy0, sx1, sy1) {
  let r = 0, g = 0, b = 0, a = 0, n = 0;
  const xs = Math.floor(sx0), xe = Math.ceil(sx1), ys = Math.floor(sy0), ye = Math.ceil(sy1);
  for (let y = ys; y < ye; y++) {
    if (y < pose.y0 || y > pose.y1) {
      n += xe - xs;
      continue;
    }
    for (let x = xs; x < xe; x++) {
      n++;
      if (x < pose.x0 || x > pose.x1) continue;
      const i = y * src.width + x;
      if (!pose.ids.has(label[i])) continue;
      const o = i * 4;
      const alpha = src.rgba[o + 3] / 255;
      r += src.rgba[o] * alpha;
      g += src.rgba[o + 1] * alpha;
      b += src.rgba[o + 2] * alpha;
      a += alpha;
    }
  }
  if (a === 0) return [0, 0, 0, 0];
  return [r / a, g / a, b / a, (a / n) * 255];
}

function fit(src, label, rows, { cols, cells }) {
  const W = FW * cols;
  const out = Buffer.alloc(W * H * 4);
  const all = rows.flat();
  const maxW = Math.max(...all.map((p) => p.x1 - p.x0 + 1));
  const maxH = Math.max(...rows.map((row) => Math.max(...row.map((p) => p.y1)) - Math.min(...row.map((p) => p.y0)) + 1));
  const scale = Math.min((FW - 2 * MARGIN_X) / maxW, (FH - MARGIN_TOP - MARGIN_BOTTOM) / maxH, 1);
  rows.forEach((row, r) => {
    const baseline = Math.max(...row.map((p) => p.y1));
    cells[r].forEach((pose, c) => {
      if (!pose) return;
      const w = Math.round((pose.x1 - pose.x0 + 1) * scale);
      const h = Math.round((pose.y1 - pose.y0 + 1) * scale);
      const left = c * FW + Math.round((FW - w) / 2);
      const bottom = r * FH + FH - MARGIN_BOTTOM - Math.round((baseline - pose.y1) * scale);
      const top = bottom - h;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const sx0 = pose.x0 + x / scale, sy0 = pose.y0 + y / scale;
          const px = samplePose(src, label, pose, sx0, sy0, sx0 + 1 / scale, sy0 + 1 / scale);
          const dy = top + y;
          if (px[3] === 0 || dy < r * FH || dy >= (r + 1) * FH) continue;
          const o = (dy * W + left + x) * 4;
          out[o] = Math.round(px[0]);
          out[o + 1] = Math.round(px[1]);
          out[o + 2] = Math.round(px[2]);
          out[o + 3] = Math.round(px[3]);
        }
      }
    });
  });
  return { out, scale, width: W };
}

function main() {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error("usage: node tools/fit-sheet/fit-sheet.js <input.png> <output.png>");
    process.exit(2);
  }
  const src = decodePng(fs.readFileSync(input));
  const bg = backgroundMask(src);
  const { label, shapes } = components(src, bg);
  const rows = rowsOf(poses(shapes));
  console.log(`input ${src.width}x${src.height}; rows found: ${rows.length}; frames per row: ${rows.map((r) => r.length).join(", ")}`);
  if (rows.length !== ROWS) throw new Error(`expected ${ROWS} rows of poses, found ${rows.length}`);
  if (rows.some((r) => r.length > 2 * HALF)) throw new Error(`a row has more than ${2 * HALF} poses`);
  const grid = layout(rows, src.width);
  const { out, scale, width } = fit(src, label, rows, grid);
  fs.writeFileSync(output, encodePng(width, H, out));
  console.log(`wrote ${output}: ${width}x${H} (${grid.cols} columns), scale ${scale.toFixed(3)}`);
}

if (require.main === module) main();

module.exports = { decodePng, encodePng, backgroundMask, borderColour, isChroma, components, poses, rowsOf, layout, NEEDED };
