// Turns a loosely drawn page of poses (for example from an image generator) into an exact pet
// sheet of 192 x 208 frames with a transparent background. Pure: works on RGBA pixels only,
// so the Character window and tools/fit-sheet share it. No AI: everything is pixel geometry.
//
// 1. Removes the background. A chroma-key page (solid green, as the prompt asks): every pixel
//    close to the border colour goes, also between the legs, and the green fringe on the edges
//    is cleaned. Otherwise (a grey page): everything connected to the image border that is
//    neither dark (the outline) nor strongly coloured, then the light halo outside the outline.
// 2. Finds each pose (a large shape with a dark outline). Small bits near a pose (tears,
//    motion marks) stay with it; anything else (watermarks, specks) is dropped.
// 3. Groups poses into 9 rows from top to bottom and orders each row from left to right.
// 4. 8 columns when no row has more than 8 poses, else 16: each row then holds two actions,
//    and a pose goes to the half of the picture it stands in, so a missing pose never shifts
//    the other half. Each half is filled to 8 frames by repeating its poses from the start.
// 5. Scales every pose by the same factor and puts it in its cell, centred, keeping its height
//    within the row (so hops still hop).

export const FW = 192;
export const FH = 208;
export const PAGE_ROWS = 9;
export const HALF = 8;
const MARGIN_X = 6, MARGIN_BOTTOM = 6, MARGIN_TOP = 4;
// Classic 8-column pages: the action rows 0-6 are filled to 8 frames; rows 7-8 keep theirs.
export const NEEDED: Record<number, number> = { 0: 8, 1: 8, 2: 8, 3: 8, 4: 8, 5: 8, 6: 8 };

export interface Img {
  width: number;
  height: number;
  rgba: Uint8Array | Uint8ClampedArray;
}

export interface Shape {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  area: number;
  dark: number;
}

export interface Pose extends Shape {
  ids: Set<number>;
}

// ---------- background ----------

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** The page colour: the median of the border pixels, channel by channel. */
export function borderColour({ width, height, rgba }: Img): [number, number, number] {
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const add = (x: number, y: number) => {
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
  const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  return [median(rs), median(gs), median(bs)];
}

/** True for a strong page colour (green or blue screen), which is keyed out by colour. */
export function isChroma([r, g, b]: [number, number, number]): boolean {
  return Math.max(r, g, b) - Math.min(r, g, b) >= 80;
}

const KEY_DISTANCE = 110; // how close to the page colour a pixel must be to go

/**
 * Chroma key: every pixel close to the key colour goes, wherever it is. Pixels next to the
 * background lose the key colour's tint (the fringe), so edges don't glow green.
 */
function chromaMask({ width, height, rgba }: Img, key: [number, number, number]): Uint8Array {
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

/** 1 for background pixels. May clean the colour fringe of edge pixels in place. */
export function backgroundMask(img: Img): Uint8Array {
  const key = borderColour(img);
  if (isChroma(key)) return chromaMask(img, key);
  const { width, height, rgba } = img;
  const bg = new Uint8Array(width * height);
  const looksLikeBackground = (i: number) => {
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
  const seed = (i: number) => {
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
    const peel: number[] = [];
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

/** Connected non-background shapes (8-neighbour), with their bounds, area and dark pixels. */
export function components({ width, height, rgba }: Img, bg: Uint8Array): { label: Int32Array; shapes: Shape[] } {
  const label = new Int32Array(width * height).fill(-1);
  const shapes: Shape[] = [];
  const queue = new Int32Array(width * height);
  for (let start = 0; start < width * height; start++) {
    if (bg[start] || label[start] >= 0) continue;
    const id = shapes.length;
    const s: Shape = { id, x0: width, y0: height, x1: 0, y1: 0, area: 0, dark: 0 };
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
export function poses(shapes: Shape[]): Pose[] {
  const big = shapes.filter((s) => s.area > 6000 && s.dark > 400);
  const out: Pose[] = big.map((s) => ({ ...s, ids: new Set([s.id]) }));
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

type Box = { x0: number; y0: number; x1: number; y1: number };

/** Splits poses into rows by their vertical centres, top to bottom; each row left to right. */
export function rowsOf<T extends Box>(list: T[]): T[][] {
  const sorted = [...list].sort((a, b) => a.y0 + a.y1 - (b.y0 + b.y1));
  const rows: T[][] = [];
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
function fill<T>(list: T[], n: number): T[] {
  const out = [...list];
  for (let k = 0; list.length > 0 && out.length < n; k++) out.push(list[k % list.length]);
  return out;
}

/**
 * Which pose goes in which cell. 8 columns when no row has more than 8 poses, else 16.
 * cells[row][col] is a pose or undefined. Throws if a half-row has more than 8 poses.
 */
export function layout<T extends Box>(rows: T[][], srcWidth: number): { cols: number; cells: (T | undefined)[][] } {
  const wide = rows.some((row) => row.length > HALF);
  if (!wide) {
    return { cols: HALF, cells: rows.map((row, r) => fill(row, NEEDED[r] ?? 0).slice(0, HALF)) };
  }
  const mid = srcWidth / 2;
  const cells = rows.map((row) => {
    const left = row.filter((p) => (p.x0 + p.x1) / 2 < mid);
    const right = row.filter((p) => (p.x0 + p.x1) / 2 >= mid);
    if (left.length > HALF || right.length > HALF) throw new Error(`a half-row has more than ${HALF} poses`);
    const half = (list: T[]) => [...fill(list, HALF), ...Array<T | undefined>(HALF).fill(undefined)].slice(0, HALF);
    return [...half(left), ...half(right)];
  });
  return { cols: 2 * HALF, cells };
}

// ---------- placing ----------

/** Area-averaged, alpha-weighted sample of the source pose at a destination pixel. */
function samplePose(src: Img, label: Int32Array, pose: Pose, sx0: number, sy0: number, sx1: number, sy1: number) {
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

function place(src: Img, label: Int32Array, rows: Pose[][], cols: number, cells: (Pose | undefined)[][]) {
  const W = FW * cols, H = FH * PAGE_ROWS;
  const out = new Uint8ClampedArray(W * H * 4);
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
          out[o] = px[0];
          out[o + 1] = px[1];
          out[o + 2] = px[2];
          out[o + 3] = px[3];
        }
      }
    });
  });
  return { sheet: { width: W, height: H, rgba: out }, scale };
}

// ---------- whole pages ----------

export interface FitResult {
  /** The fitted page, 9 rows of 192 x 208 frames; null when it could not be fitted. */
  sheet: Img | null;
  cols: number;
  /** Poses found in each row, top to bottom. */
  found: number[];
  /** What is wrong, in plain words. Empty when the page is fine. */
  problems: string[];
  /** Small things fixed on the way (for example frames repeated to fill a half-row). */
  notes: string[];
  scale: number;
}

/**
 * True if the picture already is a fitted page: an exact grid of 192 x 208 frames, 9 rows,
 * 8 or 16 columns, with a transparent background. Such a page is used as it is.
 */
export function isFittedPage(img: Img): boolean {
  if (img.height !== FH * PAGE_ROWS || (img.width !== FW * HALF && img.width !== FW * 2 * HALF)) return false;
  return img.rgba[3] === 0 && img.rgba[(img.width * img.height - 1) * 4 + 3] === 0;
}

/** Fits one page (9 rows of poses). Never throws: problems are reported in the result. */
export function fitPage(img: Img): FitResult {
  if (isFittedPage(img)) {
    return { sheet: img, cols: img.width / FW, found: [], problems: [], notes: ["already an exact sheet; used as it is"], scale: 1 };
  }
  const work: Img = { width: img.width, height: img.height, rgba: new Uint8ClampedArray(img.rgba) };
  const bg = backgroundMask(work);
  const { label, shapes } = components(work, bg);
  const rows = rowsOf(poses(shapes));
  const found = rows.map((r) => r.length);
  const fail = (problem: string): FitResult => ({ sheet: null, cols: 0, found, problems: [problem], notes: [], scale: 0 });
  if (rows.length === 0) return fail("No poses found. Is the background one plain colour, and does every pose have a dark outline?");
  if (rows.length !== PAGE_ROWS) return fail(`Found ${rows.length} rows of poses; a page needs exactly ${PAGE_ROWS}.`);
  const tooMany = found.findIndex((n) => n > 2 * HALF);
  if (tooMany >= 0) return fail(`Row ${tooMany + 1} has ${found[tooMany]} poses; at most ${2 * HALF}.`);
  let grid;
  try {
    grid = layout(rows, work.width);
  } catch {
    return fail(`One half of a row has more than ${HALF} poses. Ask for exactly 8 per half.`);
  }
  const notes: string[] = [];
  const want = grid.cols === 2 * HALF ? 2 * HALF : HALF;
  found.forEach((n, r) => {
    if (n < want) notes.push(`row ${r + 1}: ${n} of ${want} poses found; frames repeated to fill`);
  });
  const { sheet, scale } = place(work, label, rows, grid.cols, grid.cells);
  return { sheet, cols: grid.cols, found, problems: [], notes, scale };
}

/**
 * One character sheet from Page A and an optional Page B. 16 columns if either page has 16
 * (an 8-column page goes in the left half), and 18 rows when Page B is there.
 */
export function stackPages(a: Img, b: Img | null): Img {
  const cols = Math.max(a.width, b?.width ?? 0) / FW;
  const W = cols * FW;
  const H = FH * PAGE_ROWS * (b ? 2 : 1);
  const out = new Uint8ClampedArray(W * H * 4);
  const copy = (page: Img, top: number) => {
    for (let y = 0; y < page.height; y++) {
      const from = y * page.width * 4;
      out.set(page.rgba.subarray(from, from + page.width * 4), ((top + y) * W) * 4);
    }
  };
  copy(a, 0);
  if (b) copy(b, FH * PAGE_ROWS);
  return { width: W, height: H, rgba: out };
}

/**
 * A whole 16-column page from two fitted halves: the left (poses 1-8) and the right (9-16).
 * Only the first 8 columns of each are used.
 */
export function joinHalves(left: Img, right: Img): Img {
  const half = FW * HALF;
  const W = half * 2;
  const H = FH * PAGE_ROWS;
  const out = new Uint8ClampedArray(W * H * 4);
  const copy = (page: Img, left0: number) => {
    const w = Math.min(page.width, half);
    for (let y = 0; y < Math.min(page.height, H); y++) {
      const from = y * page.width * 4;
      out.set(page.rgba.subarray(from, from + w * 4), (y * W + left0) * 4);
    }
  };
  copy(left, 0);
  copy(right, half);
  return { width: W, height: H, rgba: out };
}

/** The page at `index` (0 = A, 1 = B) of a character sheet, or null if the sheet has none. */
export function pageOf(sheet: Img, index: number): Img | null {
  const pageH = FH * PAGE_ROWS;
  if (sheet.height < pageH * (index + 1)) return null;
  const start = index * pageH * sheet.width * 4;
  return { width: sheet.width, height: pageH, rgba: sheet.rgba.slice(start, start + pageH * sheet.width * 4) };
}
