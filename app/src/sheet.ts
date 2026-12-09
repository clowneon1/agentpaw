// The sprite sheet the pet draws from. Always 8 columns by 9 rows (see app/src-tauri/src/avatar.rs).

export const GRID_COLS = 8;
export const GRID_ROWS = 9;

export interface Sheet {
  src: string; // URL or data URL of the image
  frameW: number; // pixels per frame in the image
  frameH: number;
  scale: number; // how large to draw each frame on screen
}

// The default pet, Fluffy Dog. Its frame size is 192 x 208 (1536 x 1872 sheet).
export const BUNDLED_SHEET: Sheet = {
  src: "/pets/fluffy-dog/fluffy-dog.png",
  frameW: 192,
  frameH: 208,
  scale: 0.75,
};

/** Characters that ship with the app, drawn by tools/make-sheets. Same frame size as the default dog. */
export const BUILTIN_AVATARS: { id: string; displayName: string }[] = [
  { id: "pixel-slime", displayName: "Pixel Slime" },
  { id: "byte-ghost", displayName: "Byte Ghost" },
  { id: "bolt-bot", displayName: "Bolt Bot" },
  { id: "pip-penguin", displayName: "Pip Penguin" },
];

/** The sheet for a built-in character, or null if `id` is not one. */
export function builtinSheet(id: string): Sheet | null {
  if (!BUILTIN_AVATARS.some((a) => a.id === id)) return null;
  return { ...BUNDLED_SHEET, src: `/pets/${id}/${id}.png` };
}

/** Sheet for an imported avatar, from its frame size. */
export function sheetFor(src: string, frameW: number, frameH: number): Sheet {
  return { src, frameW, frameH, scale: BUNDLED_SHEET.scale };
}
