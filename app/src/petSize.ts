// How large a pet is drawn, and the window it needs. Pure, so it can be tested in Node. The window
// sizes are the same as in windows.rs, which opens and resizes the window.

/** The sizes in the menu, in percent. */
export const PET_SIZES = [
  { percent: 75, short: "S", name: "Small" },
  { percent: 100, short: "M", name: "Medium" },
  { percent: 150, short: "L", name: "Large" },
  { percent: 200, short: "XL", name: "Extra large" },
] as const;

/** Where things go in a pet's window, in pixels. The bubble keeps its size, so the window is never
 * narrower than it needs. The menu opens to the right of the pet. */
export function petLayout(percent: number) {
  const width = (144 * percent) / 100;
  const height = (156 * percent) / 100;
  const window = { w: Math.max(256, width + 112), h: height + 100 };
  const left = (window.w - width) / 2;
  const menuLeft = left + width + 12;
  return { window, left, middle: window.w / 2, menuLeft, menuWindow: { w: menuLeft + 188, h: Math.max(300, window.h) } };
}
