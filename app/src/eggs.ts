// Hatch eggs (docs/PET-LIFE-PLAN.md). An optional egg sheet, `public/eggs/eggs.png`: one egg per
// row, 16 frames per row, frames in the pet's 192 x 208 proportions. A random row plays on each
// hatch. Without the file, a code-drawn egg wobbles and cracks instead.

import type { Sheet } from "./sheet.ts";

export const EGG_SHEET_URL = "/eggs/eggs.png";
export const EGG_FRAMES = 16;
export const EGG_FPS = 8;
/** How long the code-drawn egg lasts, ms. */
export const CSS_EGG_MS = 2200;

/** The grid of an egg sheet image, or null if it isn't one. */
export function eggGrid(width: number, height: number): { frameW: number; frameH: number; rows: number } | null {
  if (width < EGG_FRAMES || width % EGG_FRAMES !== 0) return null;
  const frameW = width / EGG_FRAMES;
  const frameH = Math.round((frameW * 208) / 192);
  const rows = Math.floor(height / frameH);
  return rows >= 1 ? { frameW, frameH, rows } : null;
}

/** A random egg row. `rand` is in [0, 1). */
export function pickEggRow(rows: number, rand: number): number {
  return Math.min(rows - 1, Math.floor(rand * rows));
}

/** How long one egg plays, ms. */
export function eggMs(sheet: Sheet | null): number {
  return sheet ? Math.round((EGG_FRAMES * 1000) / EGG_FPS) : CSS_EGG_MS;
}

/** Loads the egg sheet at the pet's scale, or null when there is none. */
export function loadEggSheet(scale: number): Promise<Sheet | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const grid = eggGrid(img.naturalWidth, img.naturalHeight);
      resolve(grid ? { src: EGG_SHEET_URL, frameW: grid.frameW, frameH: grid.frameH, scale: (scale * 192) / grid.frameW, cols: EGG_FRAMES, rows: grid.rows } : null);
    };
    img.onerror = () => resolve(null);
    img.src = EGG_SHEET_URL;
  });
}
