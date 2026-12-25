// How large a pet is drawn, and where things go in its window. Pure, so it can be tested in Node.
// The window sizes are the same as in windows.rs, which opens and resizes the window.

/** The size slider, in percent. */
export const PET_SIZE = { min: 50, max: 200, step: 5, normal: 100 };

const MENU_W = 188; // the menu and its margin
const width = (percent: number) => (144 * percent) / 100;
const height = (percent: number) => (156 * percent) / 100;

/** The nearest size the slider has. */
export function toStep(percent: number): number {
  const { min, max, step } = PET_SIZE;
  return Math.min(max, Math.max(min, Math.round(percent / step) * step));
}

/** The size a key on the slider asks for, or null for other keys. */
export function sizeForKey(key: string, percent: number): number | null {
  const { min, max, step } = PET_SIZE;
  if (key === "ArrowRight" || key === "ArrowUp") return toStep(percent + step);
  if (key === "ArrowLeft" || key === "ArrowDown") return toStep(percent - step);
  return key === "Home" ? min : key === "End" ? max : null;
}

export interface Layout {
  window: { w: number; h: number };
  left: number; // of the pet
  top: number;
  feet: { x: number; y: number }; // the middle of the pet's lower edge, which stays put on screen
  menuLeft: number;
  menuTop: number;
}

/** Where things go in a pet's window. The bubble keeps its size, so the window is never narrower
 * than it needs. With the menu open the window is larger, to the right and below only. */
export function petLayout(percent: number, menuOpen: boolean): Layout {
  const w = Math.max(256, width(percent) + 112);
  const h = height(percent) + 100;
  const left = (w - width(percent)) / 2;
  const menuLeft = left + width(percent) + 12;
  return {
    window: menuOpen ? { w: menuLeft + MENU_W, h: Math.max(300, h) } : { w, h },
    left,
    top: 50,
    feet: { x: w / 2, y: 50 + height(percent) },
    menuLeft,
    menuTop: 16,
  };
}

/** While the slider is used: a window with room for the largest pet, so that only the drawing
 * changes. The menu and the feet stay where they were on screen with a pet of size `from`. */
export function roomLayout(from: number, percent: number): Layout {
  const before = petLayout(from, true);
  const { feet } = petLayout(PET_SIZE.max, false);
  const menuLeft = before.menuLeft + feet.x - before.feet.x;
  const menuTop = before.menuTop + feet.y - before.feet.y;
  return {
    window: { w: menuLeft + MENU_W, h: Math.max(feet.y + 50, menuTop + 284) },
    left: feet.x - width(percent) / 2,
    top: feet.y - height(percent),
    feet,
    menuLeft,
    menuTop,
  };
}
