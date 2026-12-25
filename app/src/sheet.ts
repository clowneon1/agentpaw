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

// The default pet, Mochi (tools/make-sheets/mochi.mjs): 192 x 208 frames, Pages A and B (16 x 18, 3072 x 3744 sheet).
export const BUNDLED_SHEET: Sheet = {
  src: "/pets/mochi/mochi.png",
  frameW: 192,
  frameH: 208,
  scale: 0.75,
  cols: 16,
  rows: 18,
};

/** The other characters that ship with the app (tools/make-sheets/critters.mjs), on the same grid as Mochi. */
export const BUILTIN_AVATARS: { id: string; displayName: string }[] = [
  { id: "slime", displayName: "Slime" },
  { id: "clad", displayName: "Clad" },
];

/** The sheet for a built-in character, or null if `id` is not one. */
export function builtinSheet(id: string): Sheet | null {
  if (!BUILTIN_AVATARS.some((a) => a.id === id)) return null;
  return { ...BUNDLED_SHEET, src: `/pets/${id}/${id}.png` };
}

/** The avatar a pet draws: its own, else the avatar setting. Null until that is known, so a pet
 * never shows as another character first. `own` is undefined until the app has sent this pet. */
export function avatarToDraw(own: string | null | undefined, setting: string | null): string | null {
  return own === undefined ? null : (own ?? setting);
}

/** Sheet for an imported avatar, from its frame size and grid. */
export function sheetFor(src: string, frameW: number, frameH: number, cols = GRID_COLS, rows = GRID_ROWS): Sheet {
  return { src, frameW, frameH, scale: BUNDLED_SHEET.scale, cols, rows };
}
