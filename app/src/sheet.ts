// The sprite sheet the pet draws from (see app/src-tauri/src/avatar.rs): the classic 8 columns
// by 9 rows, or 16 columns (two actions per row) by 9 or 18 rows.

import type { Anim } from "./petStates.ts";

export const GRID_COLS = 8; // the classic grid; every sheet has at least this
export const GRID_ROWS = 9;
export const MAX_COLS = 16; // the largest grid
export const MAX_ROWS = 18;

export interface Sheet {
  src: string; // URL or data URL of the image
  frameW: number; // pixels per frame in the image
  frameH: number;
  scale: number; // how large to draw each frame on screen
  cols: number;
  rows: number;
}

/** True if the pose lies inside this sheet. */
export function fitsSheet(anim: Anim, sheet: { cols: number; rows: number }): boolean {
  return anim.row < sheet.rows && anim.start + anim.frames <= sheet.cols;
}

/** The pose to draw: the chosen one if it lies inside this sheet, else the fallback. */
export function poseOnSheet(anim: Anim, fallback: Anim, sheet: { cols: number; rows: number }): Anim {
  return fitsSheet(anim, sheet) ? anim : fallback;
}

// The default pet, Maple (tools/make-sheets/maple.mjs): 192 x 208 frames, Pages A and B (16 x 18, 3072 x 3744 sheet).
export const BUNDLED_SHEET: Sheet = {
  src: "/pets/maple/maple.png",
  frameW: 192,
  frameH: 208,
  scale: 0.75,
  cols: 16,
  rows: 18,
};

/** The other characters that ship with the app: 192 x 208 frames on the classic 8 x 9 grid, unless `full`. */
export const BUILTIN_AVATARS: { id: string; displayName: string; full?: boolean }[] = [
  { id: "puppy", displayName: "Puppy", full: true }, // both pages, like the default
  { id: "fluffy-dog", displayName: "Fluffy Dog" },
  { id: "pixel-slime", displayName: "Pixel Slime" },
  { id: "byte-ghost", displayName: "Byte Ghost" },
  { id: "bolt-bot", displayName: "Bolt Bot" },
  { id: "pip-penguin", displayName: "Pip Penguin" },
];

/** The sheet for a built-in character, or null if `id` is not one. */
export function builtinSheet(id: string): Sheet | null {
  const found = BUILTIN_AVATARS.find((a) => a.id === id);
  if (!found) return null;
  const src = `/pets/${id}/${id}.png`;
  return found.full ? { ...BUNDLED_SHEET, src } : { ...BUNDLED_SHEET, src, cols: GRID_COLS, rows: GRID_ROWS };
}

/** Sheet for an imported avatar, from its frame size and grid. */
export function sheetFor(src: string, frameW: number, frameH: number, cols = GRID_COLS, rows = GRID_ROWS): Sheet {
  return { src, frameW, frameH, scale: BUNDLED_SHEET.scale, cols, rows };
}
