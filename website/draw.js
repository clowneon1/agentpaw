// Draws a character: a sheet has one row for each move, eight frames wide.

import { CAST, FRAMES, LARGE, MOVES, SMALL } from "./cast.js";

export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const who = (id) => CAST.find((c) => c.id === id);
export const FPS = Object.fromEntries(MOVES.map(([id, , , fps]) => [id, fps]));
const ALL = MOVES.map(([id]) => id), FEW = ALL.filter((id) => SMALL.includes(id));

export function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** Puts a character's sheet on an element: the full one, the "small" one of the wall, or the "large" one. */
export function dress(el, id, size = "") {
  el.moves = size === "large" ? LARGE[id] : size === "small" ? FEW : ALL;
  el.style.backgroundSize = `${FRAMES * 100}% ${el.moves.length * 100}%`;
  el.style.backgroundImage = `url("assets/${size === "large" ? `large/${id}` : `pets/${id}${size && "-small"}`}.webp")`;
}
/** Shows a move's frame at `t` seconds into it. */
export function draw(el, move, t) {
  const frame = still ? 1 : Math.floor(Math.max(0, t) * FPS[move]) % FRAMES;
  el.style.backgroundPosition = `${(frame / (FRAMES - 1)) * 100}% ${(el.moves.indexOf(move) / (el.moves.length - 1)) * 100}%`;
}
