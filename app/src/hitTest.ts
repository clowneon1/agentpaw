// Which part of the pet window takes the mouse: only the pet's own pixels. Everywhere else the
// window is see-through, so clicks go to whatever is behind it. Pure; App.tsx supplies the DOM.

export interface Point {
  x: number;
  y: number;
}

/** The turning and scaling part of a CSS transform: matrix(a, b, c, d, …). */
export interface Linear {
  a: number;
  b: number;
  c: number;
  d: number;
}

export const UNTURNED: Linear = { a: 1, b: 0, c: 0, d: 1 };

/** `outer` applied after `inner`. */
export function combine(outer: Linear, inner: Linear): Linear {
  return {
    a: outer.a * inner.a + outer.c * inner.b,
    b: outer.b * inner.a + outer.d * inner.b,
    c: outer.a * inner.c + outer.c * inner.d,
    d: outer.b * inner.c + outer.d * inner.d,
  };
}

/** A window point in the sprite's own, untransformed pixels. `centre` is where the sprite's centre
 * is in the window. Null if the sprite is squashed flat. */
export function toSprite(p: Point, centre: Point, m: Linear, w: number, h: number): Point | null {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-6) return null;
  const x = p.x - centre.x;
  const y = p.y - centre.y;
  return { x: (m.d * x - m.c * y) / det + w / 2, y: (m.a * y - m.b * x) / det + h / 2 };
}

/** Pixels fainter than this (of 255) don't take the mouse. */
export const SOLID_ALPHA = 32;

/** Whether a frame is drawn at a point. `alpha` has one value per pixel, row by row. */
export function solidAt(alpha: ArrayLike<number>, w: number, h: number, p: Point): boolean {
  const x = Math.floor(p.x);
  const y = Math.floor(p.y);
  return x >= 0 && y >= 0 && x < w && y < h && alpha[y * w + x] >= SOLID_ALPHA;
}
