// Wandering (docs/PET-LIFE-PLAN.md, step 7): now and then an idle pet walks a little way along
// the screen, then sits again. It walks at its own height, never off its monitor. The walk row
// faces right; walking left mirrors it. Pure, so it can be tested; App.tsx moves the window.

/** Gap between walks: at least the minimum, plus up to the spread, at random. */
export const WANDER_MIN_MS = 2 * 60_000;
export const WANDER_SPREAD_MS = 3 * 60_000;
/** Only a pet left alone this long goes for a walk. */
export const WANDER_UNTOUCHED_MS = 60_000;
/** Walking speed, logical pixels per second. */
export const WALK_SPEED = 45;
/** A walk covers the minimum plus up to the spread, logical pixels. */
export const WALK_MIN_PX = 60;
export const WALK_SPREAD_PX = 160;

export interface Walk {
  from: number; // window x at the start, physical pixels
  to: number; // window x at the end
  dir: 1 | -1; // 1 walks right, -1 walks left (mirrored)
}

/**
 * Plans a walk for a window at `x` that is `width` wide, inside a monitor that spans
 * `left`..`right` (all physical pixels; `scale` is pixels per logical pixel). It goes the way it
 * picks when there is room, else the other way. Null when there is no room for a short walk.
 * `randDistance` and `randDir` are in [0, 1).
 */
export function planWalk(
  x: number,
  width: number,
  area: { left: number; right: number },
  scale: number,
  randDistance: number,
  randDir: number,
): Walk | null {
  const distance = (WALK_MIN_PX + randDistance * WALK_SPREAD_PX) * scale;
  const roomLeft = x - area.left;
  const roomRight = area.right - (x + width);
  const want: 1 | -1 = randDir < 0.5 ? -1 : 1;
  const room = (dir: 1 | -1) => (dir === 1 ? roomRight : roomLeft);
  const dir: 1 | -1 = room(want) >= WALK_MIN_PX * scale ? want : (-want as 1 | -1);
  const go = Math.min(distance, room(dir));
  if (go < WALK_MIN_PX * scale) return null;
  return { from: x, to: Math.round(x + dir * go), dir };
}

/** Where the walking window is after `elapsedMs`, and whether it has arrived. */
export function walkAt(walk: Walk, elapsedMs: number, scale: number): { x: number; done: boolean } {
  const travelled = (WALK_SPEED * scale * elapsedMs) / 1000;
  const total = Math.abs(walk.to - walk.from);
  if (travelled >= total) return { x: walk.to, done: true };
  return { x: Math.round(walk.from + walk.dir * travelled), done: false };
}
