// Draws reference pictures of the bundled characters, to look at their designs side by side.
//
//   node tools/make-sheets/references.mjs [folder]     default: dev-assets/character-refs
//
// Writes lineup.png (all of them, large and at desktop size) and one PNG per picture.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ART } from "./critter-poses.mjs";
import { CRITTERS } from "./critters.mjs";
import { FH, FW, STICKER, renderPng, tf } from "./maple.mjs";
import { ART as MOCHI, drawMochi } from "./mochi.mjs";

/** One frame of a character's sheet, counted from 0. */
const frame = (who, action, i = 0) => () => CRITTERS[who].draw(ART[action][i], i);
const CHARACTERS = [
  ["Mochi", () => drawMochi(MOCHI.idle[0], 0)],
  ["Slime", frame("slime", "idle")],
  ["Clad", frame("clad", "idle")],
  ["Slime thinking", frame("slime", "think")],
  ["Clad thinking", frame("clad", "think")],
  ["Clad working", frame("clad", "work")],
  ["Slime working", frame("slime", "work")],
  ["Slime happy", frame("slime", "success", 2)],
  ["Slime sleeping", frame("slime", "sleep", 2)],
];

// ---------- pictures ----------

const ALL_DEFS = `<defs>${STICKER}${CRITTERS.slime.defs}${CRITTERS.clad.defs}</defs>`;

const pet = (draw, x, y, scale) => tf(`translate(${x},${y}) scale(${scale})`, `<svg width="${FW}" height="${FH}" viewBox="0 0 ${FW} ${FH}"><g filter="url(#sticker)"><g transform="translate(96,197) scale(.91) translate(-96,-198)">${draw()}</g></g></svg>`);

function lineup() {
  const W = 1800, cw = 600, big = 2.9, base = Math.ceil(CHARACTERS.length / 3) * 690 + 20, H = base + 480;
  const label = (x, y, t, fill, size) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-weight="600" font-size="${size}" fill="${fill}">${t}</text>`;
  const top = CHARACTERS.map(([name, draw], i) => {
    const x = (i % 3) * cw, y = Math.floor(i / 3) * 690;
    return pet(draw, x + (cw - FW * big) / 2, y + 14, big) + label(x + cw / 2, y + 664, name, "#22302a", 34);
  }).join("");
  // The real size on the desktop, over a light and a dark wallpaper.
  const gap = W / CHARACTERS.length;
  const strip = (y, bg, fill) => `<rect y="${y}" width="${W}" height="240" fill="${bg}"/>${CHARACTERS.map(([, draw], i) => pet(draw, i * gap + (gap - FW * 0.75) / 2, y + 40, 0.75)).join("")}${label(W / 2, y + 28, "Actual size on the desktop", fill, 18)}`;
  return [W, H, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${ALL_DEFS}<rect width="${W}" height="${H}" fill="#eef1ec"/>${top}${strip(base, "#c9d6e2", "#22302a")}${strip(base + 240, "#1d222b", "#e6ebe7")}</svg>`];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? path.join(here, "../../dev-assets/character-refs"));
fs.mkdirSync(out, { recursive: true });
const [w, h, all] = lineup();
renderPng(all, w, h, path.join(out, "lineup.png"));
for (const [name, draw] of CHARACTERS)
  renderPng(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1040">${ALL_DEFS}${pet(draw, 0, 0, 5)}</svg>`, 960, 1040, path.join(out, `${name.toLowerCase().replace(" ", "-")}.png`));
console.log(`wrote ${out}`);
