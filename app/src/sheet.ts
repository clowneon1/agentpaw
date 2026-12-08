// The sprite sheet the pet draws from. Always 8 columns by 9 rows (see app/src-tauri/src/avatar.rs).

export const GRID_COLS = 8;
export const GRID_ROWS = 9;

export interface Sheet {
  src: string; // URL or data URL of the image
  frameW: number; // pixels per frame in the image
  frameH: number;
  scale: number; // how large to draw each frame on screen
}

// The bundled cat. Its frame size is 192 x 208 (1536 x 1872 sheet).
export const BUNDLED_SHEET: Sheet = {
  src: "/pets/code-frenzy-cat/spritesheet.webp",
  frameW: 192,
  frameH: 208,
  scale: 0.75,
};

/** Sheet for an imported avatar, from its frame size. */
export function sheetFor(src: string, frameW: number, frameH: number): Sheet {
  return { src, frameW, frameH, scale: BUNDLED_SHEET.scale };
}
