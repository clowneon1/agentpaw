// Draws one reference picture per character, to agree on a design before drawing its sheet.
//
//   node tools/make-sheets/references.mjs [folder]     default: dev-assets/character-refs
//
// Writes lineup.png (all of them, large and at desktop size) and one PNG per picture.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFS, FH, FW, STICKER, drawFrame, ell, line, renderPng, st, tf } from "./maple.mjs";

// ---------- shared face ----------

/** A round shiny eye. glow is the lighter colour at the bottom. */
const eye = (x, y, ink, glow, s = 1) =>
  tf(`translate(${x},${y}) scale(${s})`, ell(0, 0, 9.4, 11.4, ink) + ell(0, 5, 6, 5, glow, 'opacity=".85"') + ell(-3, -4.4, 3.7, 4, "#fff") + ell(3.4, 4.4, 1.7, 1.7, "#fff", 'opacity=".8"'));
const eyes = (gap, y, ink, glow, s) => eye(-gap, y, ink, glow, s) + eye(gap, y, ink, glow, s);
const blush = (gap, y, color = "#ff9a8a", o = 0.6) => ell(-gap, y, 8.5, 5.4, color, `opacity="${o}"`) + ell(gap, y, 8.5, 5.4, color, `opacity="${o}"`);
const at = (x, y, body) => tf(`translate(${x},${y})`, body);

const limb = (d, fill, ink, w = 15.5) => line(d, w + 6.5, ink) + line(d, w, fill);

// ---------- the characters ----------

/**
 * A round sky-blue slime with a small star glowing inside. It has no paws: it acts by changing shape.
 * sx, sy: stretch; up: height off the ground; face: what it feels; back, front: things around it.
 */
function slime({ sx = 1, sy = 1, up = 0, face = "calm", back = "", front = "" } = {}) {
  const INK = "#22527f", SHINE = "#f4fcff";
  const shape = "M0,-112 C46,-112 78,-76 78,-39 C78,-9 54,0 0,0 C-54,0 -78,-9 -78,-39 C-78,-76 -46,-112 0,-112 Z";
  const star = "M0,-9 L2.6,-3 L9,-2.6 L4,1.8 L5.6,8.2 L0,4.6 L-5.6,8.2 L-4,1.8 L-9,-2.6 L-2.6,-3 Z";
  const arcs = (d) => line(`M-35,${d} Q-26,${-d} -17,${d}`, 4.4, INK) + line(`M17,${d} Q26,${-d} 35,${d}`, 4.4, INK);
  const open = `<path d="M-10,12 Q0,16 10,12 C10,29 -10,29 -10,12 Z" fill="#b5475a" ${st(3, INK)}/>${ell(0, 21.5, 5, 2.6, "#ff9fae")}`;
  const smile = line("M-8,14 Q0,21 8,14", 3.4, INK);
  const FACES = {
    calm: eyes(26, 0, INK, "#4f9bd0", 0.98) + smile,
    think: at(4, -5, eyes(26, 0, INK, "#4f9bd0", 0.98)) + line("M-2,16 Q4,17 9,13", 3.4, INK),
    work: at(0, 4, eyes(26, 0, INK, "#4f9bd0", 0.94)) + line("M-6,15 Q0,19 6,15", 3.4, INK),
    happy: arcs(5) + open,
    sleep: arcs(-4) + ell(0, 15, 4, 3.4, "#b5475a", st(2.6, INK)),
  };
  // The face and the star keep their own shape when the body is squashed.
  const on = (x, y, body) => at(x * sx, y * sy, body);
  return at(96, 197 - up, `${back}<g transform="scale(${sx},${sy})"><path d="${shape}" fill="url(#jelly)"/>
      <clipPath id="jellyClip"><path d="${shape}"/></clipPath><g clip-path="url(#jellyClip)">
        ${ell(0, 6, 74, 24, "#3f8fce", 'opacity=".4"')}<path d="M66,-70 C76,-40 66,-14 30,-8 C58,-4 84,-14 82,-44 Z" fill="#e2f7ff" opacity=".55"/></g></g>
    <path d="${shape.replace(/(-?\d+),(-?\d+)/g, (_, x, y) => `${x * sx},${y * sy}`)}" fill="none" ${st(3.8, INK)}/>
    ${on(34, -86, `<g opacity=".9">${tf("scale(1.05)", `<path d="${star}" fill="#fff6c4" ${st(1.6, "#ffe48a")}/>`)}</g>`)}
    ${on(52, -62, ell(0, 0, 3.6, 3.6, "#fff", 'opacity=".5"'))}${on(-48, -18, ell(0, 0, 4.4, 4.4, "#fff", 'opacity=".4"'))}${on(44, -18, ell(0, 0, 3, 3, "#fff", 'opacity=".5"'))}
    ${line(`M${-60 * sx},${-58 * sy} Q${-50 * sx},${-86 * sy} ${-27 * sx},${-97 * sy}`, 8, SHINE)}${on(-63, -43, ell(0, 0, 4, 4.8, SHINE))}
    ${on(0, -50, blush(43, 13, "#ff9fc0", 0.65) + FACES[face])}${front}`);
}

const JELLY_INK = "#22527f";
// Thinking: a bit of its own jelly rises into a question mark.
const question = limb("M-13,-137 C-13,-157 17,-157 15,-138 C14,-127 0,-128 0,-104", "#a9e2fb", JELLY_INK, 8);
const laptop = `<path d="M-35,-28 L35,-28 L41,1 L-41,1 Z" fill="#e9eef4" ${st(3.4, JELLY_INK)}/>${tf("translate(0,-13)", '<path d="M0,-9 L2.6,-3 L9,-2.6 L4,1.8 L5.6,8.2 L0,4.6 L-5.6,8.2 L-4,1.8 L-9,-2.6 L-2.6,-3 Z" fill="#ffd970"/>')}`;
const drops = [[-74, 4, 5], [-56, 12, 3.4], [72, 6, 4.4], [54, 14, 3.2]].map(([x, y, q]) => ell(x, y, q, q, "#a9e2fb", st(2.6, JELLY_INK))).join("");
const zzz = line("M52,-92 L64,-92 L52,-78 L64,-78", 4, JELLY_INK) + line("M72,-116 L81,-116 L72,-105 L81,-105", 3.4, JELLY_INK);

const maple = () => drawFrame({});
const CHARACTERS = [
  ["Maple", maple],
  ["Slime", () => slime()],
  ["Slime thinking", () => slime({ face: "think", back: question })],
  ["Slime working", () => slime({ face: "work", sy: 1.04, front: laptop })],
  ["Slime happy", () => slime({ face: "happy", sx: 0.9, sy: 1.12, up: 20, back: drops })],
  ["Slime sleeping", () => slime({ face: "sleep", sx: 1.12, sy: 0.72, front: zzz })],
];

// ---------- pictures ----------

const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const ALL_DEFS = `<defs>${DEFS}${STICKER}
  ${fade("jelly", [0, "#c9f1ff"], [0.5, "#8fd6f8"], [1, "#62b4ec"])}</defs>`;

const pet = (draw, x, y, scale) => tf(`translate(${x},${y}) scale(${scale})`, `<svg width="${FW}" height="${FH}" viewBox="0 0 ${FW} ${FH}"><g filter="url(#sticker)"><g transform="translate(96,197) scale(.91) translate(-96,-198)">${draw()}</g></g></svg>`);

function lineup() {
  const W = 1800, H = 1640, cw = 600, big = 2.9;
  const label = (x, y, t, fill, size) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-weight="600" font-size="${size}" fill="${fill}">${t}</text>`;
  const top = CHARACTERS.map(([name, draw], i) => {
    const x = (i % 3) * cw, y = Math.floor(i / 3) * 690;
    return pet(draw, x + (cw - FW * big) / 2, y + 14, big) + label(x + cw / 2, y + 664, name, "#22302a", 34);
  }).join("");
  // The real size on the desktop, over a light and a dark wallpaper.
  const strip = (x, bg, fill) => `<rect x="${x}" y="1400" width="900" height="240" fill="${bg}"/>${CHARACTERS.map(([, draw], i) => pet(draw, x + 12 + i * 147, 1440, 0.75)).join("")}${label(x + 450, 1428, "Actual size on the desktop", fill, 18)}`;
  return [W, H, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${ALL_DEFS}<rect width="${W}" height="${H}" fill="#eef1ec"/>${top}${strip(0, "#c9d6e2", "#22302a")}${strip(900, "#1d222b", "#e6ebe7")}</svg>`];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? path.join(here, "../../dev-assets/character-refs"));
fs.mkdirSync(out, { recursive: true });
const [w, h, all] = lineup();
renderPng(all, w, h, path.join(out, "lineup.png"));
for (const [name, draw] of CHARACTERS)
  renderPng(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1040">${ALL_DEFS}${pet(draw, 0, 0, 5)}</svg>`, 960, 1040, path.join(out, `${name.toLowerCase().replace(" ", "-")}.png`));
console.log(`wrote ${out}`);
