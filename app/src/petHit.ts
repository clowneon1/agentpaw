// Reads the frame a pet is showing, to tell whether the mouse is on the pet itself.

import { UNTURNED, combine, solidAt, toSprite, type Point } from "./hitTest";
import type { Sheet } from "./sheet";

/** The frame on screen, kept up to date by the sprite. */
export interface ShownFrame {
  el: HTMLElement;
  sheet: Sheet;
  row: number;
  column: number;
}

let src = "";
let width = 0;
let image: HTMLImageElement | null = null;
let masks = new Map<string, Uint8ClampedArray>();
let canvas: HTMLCanvasElement | null = null;

/** The alpha of one frame at its size on screen. Null until the sheet has loaded. */
function maskOf(shown: ShownFrame, w: number, h: number): Uint8ClampedArray | null {
  const { sheet, row, column } = shown;
  if (sheet.src !== src) {
    src = sheet.src;
    masks = new Map();
    image = new Image();
    image.src = src;
  }
  if (w !== width) {
    width = w; // the pet changed size
    masks = new Map();
  }
  if (!image?.complete || image.naturalWidth === 0) return null;
  const key = `${row}:${column}`;
  const known = masks.get(key);
  if (known) return known;
  canvas ??= document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, column * sheet.frameW, row * sheet.frameH, sheet.frameW, sheet.frameH, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  masks.set(key, alpha);
  return alpha;
}

/** Whether a point in the window is on the pet, following its hops, leans and flips. While the
 * sheet isn't ready the whole frame counts, so the pet can always be reached. */
export function onPet(shown: ShownFrame, p: Point): boolean {
  const w = Math.round(shown.sheet.frameW * shown.sheet.scale);
  const h = Math.round(shown.sheet.frameH * shown.sheet.scale);
  let turn = UNTURNED;
  for (let el: HTMLElement | null = shown.el; el; el = el.parentElement) {
    const css = getComputedStyle(el).transform;
    if (css && css !== "none") turn = combine(new DOMMatrix(css), turn);
  }
  const box = shown.el.getBoundingClientRect();
  const at = toSprite(p, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, turn, w, h);
  if (!at) return false;
  const alpha = maskOf(shown, w, h);
  return alpha ? solidAt(alpha, w, h, at) : at.x >= 0 && at.y >= 0 && at.x < w && at.y < h;
}
