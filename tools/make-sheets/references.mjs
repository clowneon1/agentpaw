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
const mirror = (f) => f + tf("scale(-1,1)", f);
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

const fish = (ink) => `<path d="M17,0 L33,-11 Q29,0 33,11 Z" fill="#4fb0d2" ${st(3, ink)}/><path d="M-27,0 C-17,-15 8,-14 20,0 C8,14 -17,15 -27,0 Z" fill="#7fd0e8" ${st(3.2, ink)}/>${line("M-9,-8 Q-4,0 -9,8", 2.4, "#4fb0d2")}${line("M2,-5 Q6,0 2,5", 2.4, "#4fb0d2")}${ell(-17, -2.5, 2.4, 2.6, ink)}`;

/**
 * A grey tabby who codes in a mustard hoodie (worn in every pose).
 * pose: "sit", "think" (a fish in the mouth, one paw up) or "work" (behind a laptop).
 */
function cat(pose = "sit") {
  const INK = "#2f3140", FUR = "url(#tabby)", FLAT = "#a3a6b1", DEEP = "#70747f", WHITE = "#fffdf8", PINK = "#f4a3b0";
  const HOODIE = "#f4bd4f", SHADE = "#dc9c33", think = pose === "think", work = pose === "work";
  const s = (w = 3.6) => st(w, INK);
  const foot = (x, r) => tf(`translate(${x},189) rotate(${r})`, ell(0, 0, 14.5, 11.5, WHITE, s()) + ell(0, 2, 5.4, 4.2, PINK) + [[-5.6, -4.6], [0, -6.6], [5.6, -4.6]].map(([a, b]) => ell(a, b, 2.1, 2.1, PINK)).join(""));
  const paw = (x, y) => ell(x, y, 9.8, 9, WHITE, s());
  const arm = (m) => limb(`M${96 - 27 * m},150 Q${96 - 33 * m},164 ${96 - 20 * m},174`, HOODIE, INK, 16) + paw(96 - 17 * m, 179);
  const raised = limb("M124,160 Q150,160 135,143", HOODIE, INK, 16) + paw(131, 139);
  const tail = "M126,184 C160,192 176,172 169,148 C165,134 168,124 176,120";
  const head = "M0,-44 C32,-45 57,-28 59,0 C60,6 63,9 67,12 C63,15 60,16 57,17 C58,21 60,24 62,28 C56,29 52,29 48,28 C36,42 18,47 0,47 C-18,47 -36,42 -48,28 C-52,29 -56,29 -62,28 C-60,24 -58,21 -57,17 C-60,16 -63,15 -67,12 C-63,9 -60,6 -59,0 C-57,-28 -32,-45 0,-44 Z";
  const ear = `<path d="M15,-36 C24,-54 37,-68 46,-68 C55,-66 59,-40 57,-12 Z" fill="${FLAT}" ${s()}/><path d="M29,-37 C35,-49 41,-56 45,-56 C50,-52 52,-39 51,-26 Z" fill="${PINK}"/>`;
  const look = eyes(26, 2, INK, "#35b3ab", 1.1);
  const screen = at(96, 196, `<path d="M-33,-30 L33,-30 L38,0 L-38,0 Z" fill="#e9eef4" ${st(3.4, INK)}/>${tf("translate(-1,-15) scale(.42)", fish(INK))}`);
  return `${limb(tail, FLAT, INK, 16)}<path d="${tail}" fill="none" stroke="${DEEP}" stroke-width="16" stroke-dasharray="8 11" stroke-dashoffset="-34"/>
    <path d="M58,120 C36,126 34,152 56,158 L136,158 C158,152 156,126 134,120 Z" fill="${SHADE}" ${s()}/>
    <path d="M96,124 C124,124 139,150 138,176 C137,193 116,197 96,197 C76,197 55,193 54,176 C53,150 68,124 96,124 Z" fill="${HOODIE}" ${s()}/>
    ${line("M62,187 Q96,197 130,187", 3, SHADE)}
    <path d="M60,130 C62,152 82,160 96,151 C110,160 130,152 132,130 Z" fill="${HOODIE}" ${s(3.2)}/>
    ${line("M86,156 L85,170", 3.6, WHITE)}${line("M106,156 L107,170", 3.6, WHITE)}
    ${foot(work ? 51 : 61, -14)}${foot(work ? 141 : 131, 14)}${work ? "" : arm(1)}${pose === "sit" ? arm(-1) : ""}
    ${at(96, 95, `${mirror(ear)}<path d="${head}" fill="${FUR}" ${s()}/>
      ${line("M0,-39 L0,-25", 5.5, DEEP)}${mirror(line("M13,-38 L11,-28", 5.5, DEEP) + line("M47,-4 L55,-7", 4.5, DEEP) + line("M48,7 L56,6", 4.5, DEEP))}
      <path d="M0,-17 C4,-4 11,7 24,13 C38,17 47,21 45,28 C34,41 17,45 0,45 C-17,45 -34,41 -45,28 C-47,21 -38,17 -24,13 C-11,7 -4,-4 0,-17 Z" fill="${WHITE}"/>
      ${think ? at(3, -4, look) : work ? at(0, 2, look) : look}${blush(40, 20, "#ff9ab0", 0.6)}
      ${mirror(line("M50,18 L70,15", 2, INK) + line("M49,24 L69,27", 2, INK))}
      ${think ? at(0, 32, fish(INK)) : line("M-9,21.5 Q-5,27.5 0,21.5 Q5,27.5 9,21.5", 3.2, INK)}
      <path d="M-5.5,13 Q0,10.5 5.5,13 Q4,18 0,19 Q-4,18 -5.5,13 Z" fill="#e8788f" ${st(2.2, INK)}/>`)}
    ${think ? raised : ""}${work ? screen + mirrorPaws() : ""}`;

  function mirrorPaws() {
    return [1, -1].map((m) => limb(`M${96 - 30 * m},154 Q${96 - 44 * m},164 ${96 - 38 * m},172`, HOODIE, INK, 15) + paw(96 - 35 * m, 176)).join("");
  }
}

const maple = () => drawFrame({});
const CHARACTERS = [
  ["Maple", maple],
  ["Slime", () => slime()],
  ["Cat", () => cat()],
  ["Slime thinking", () => slime({ face: "think", back: question })],
  ["Cat thinking", () => cat("think")],
  ["Cat working", () => cat("work")],
  ["Slime working", () => slime({ face: "work", sy: 1.04, front: laptop })],
  ["Slime happy", () => slime({ face: "happy", sx: 0.9, sy: 1.12, up: 20, back: drops })],
  ["Slime sleeping", () => slime({ face: "sleep", sx: 1.12, sy: 0.72, front: zzz })],
];

// ---------- pictures ----------

const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const ALL_DEFS = `<defs>${DEFS}${STICKER}
  ${fade("tabby", [0, "#b9bcc6"], [1, "#9599a5"])}${fade("jelly", [0, "#c9f1ff"], [0.5, "#8fd6f8"], [1, "#62b4ec"])}</defs>`;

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
