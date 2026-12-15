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
const catSmile = (y, ink, w = 3.2) => line(`M-9,${y} Q-5,${y + 6} 0,${y} Q5,${y + 6} 9,${y}`, w, ink);
const mirror = (f) => f + tf("scale(-1,1)", f);
const at = (x, y, body) => tf(`translate(${x},${y})`, body);

const limb = (d, fill, ink, w = 15.5) => line(d, w + 6.5, ink) + line(d, w, fill);

// ---------- the characters ----------

/** A cloud of round curls around an ellipse. */
function curls(cx, cy, rx, ry, n, turn = 0) {
  const p = Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
  return `M${p[0]} ` + p.map((from, i) => {
    const to = p[(i + 1) % n], r = Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.56;
    return `A${r},${r} 0 0 1 ${to}`;
  }).join(" ") + " Z";
}

const bone = (ink) => `<path d="M-19,-4 C-25,-13 -35,-7 -30,0 C-35,7 -25,13 -19,4 L19,4 C25,13 35,7 30,0 C35,-7 25,-13 19,-4 Z" fill="#fffaf0" ${st(3.2, ink)}/>`;
const fish = (ink) => `<path d="M17,0 L33,-11 Q29,0 33,11 Z" fill="#4fb0d2" ${st(3, ink)}/><path d="M-27,0 C-17,-15 8,-14 20,0 C8,14 -17,15 -27,0 Z" fill="#7fd0e8" ${st(3.2, ink)}/>${line("M-9,-8 Q-4,0 -9,8", 2.4, "#4fb0d2")}${line("M2,-5 Q6,0 2,5", 2.4, "#4fb0d2")}${ell(-17, -2.5, 2.4, 2.6, ink)}`;

/** A chow chow: a lion's mane, small round ears, a curled tail and the breed's blue tongue. */
function dog(think = false) {
  const INK = "#4b2d20", FUR = "#eeb36b", MANE = "url(#mane)", LIGHT = "#fff0d2", DEEP = "#cf8d45", TONGUE = "#6672b8";
  const s = (w = 3.6) => st(w, INK);
  const foot = (x, r) => tf(`translate(${x},189) rotate(${r})`, ell(0, 0, 15.5, 12, LIGHT, s()) + ell(0, 2, 6, 4.6, "#b98066") + [[-6, -5], [0, -7], [6, -5]].map(([a, b]) => ell(a, b, 2.3, 2.3, "#b98066")).join(""));
  const leg = (m) => limb(`M${96 - 23 * m},146 Q${96 - 27 * m},162 ${96 - 18 * m},176`, FUR, INK, 18) + ell(96 - 17 * m, 178, 11, 9.6, LIGHT, s());
  const raised = limb("M124,158 Q150,158 134,140", FUR, INK, 17) + ell(132, 138, 10.5, 9.6, LIGHT, s());
  const ear = `<path d="M26,-44 C24,-62 34,-72 44,-69 C55,-66 58,-52 54,-36 Z" fill="${FUR}" ${s()}/><path d="M34,-47 C33,-57 38,-62 44,-60 C50,-58 50,-50 48,-43 Z" fill="#c98268"/>`;
  return `<path d="${curls(150, 142, 23, 24, 9, 0.3)}" fill="${MANE}" ${s()}/>${line("M150,128 C164,128 166,148 152,150 C144,150 143,141 149,140", 3, DEEP)}
    <path d="${curls(96, 164, 43, 29, 13, 0.2)}" fill="${FUR}" ${s()}/>
    ${foot(60, -14)}${foot(132, 14)}${leg(1)}${think ? "" : leg(-1)}
    ${at(96, 95, `${mirror(tf("translate(43,-38) scale(.8) translate(-40,40)", ear))}<path d="${curls(0, 2, 62, 51, 17, 0.09)}" fill="${MANE}" ${s()}/>
      ${mirror(line("M50,-22 Q58,-16 57,-7", 3, DEEP) + line("M54,16 Q53,25 46,31", 3, DEEP) + line("M22,-40 Q32,-40 37,-33", 3, DEEP))}
      <path d="M0,-31 C27,-32 45,-17 45,5 C45,28 25,42 0,42 C-25,42 -45,28 -45,5 C-45,-17 -27,-32 0,-31 Z" fill="${FUR}"/>
      ${mirror(line("M2,-24 Q7,-20 6,-14", 2.6, DEEP))}${ell(-21, -15 - (think ? 4 : 0), 7.5, 4, LIGHT)}${ell(21, -15 - (think ? 4 : 0), 7.5, 4, LIGHT)}
      ${ell(0, 22, 25, 17.5, LIGHT)}${think ? at(3, -4, eyes(22, 4, INK, "#a5653c", 0.96)) : eyes(22, 4, INK, "#a5653c", 0.96)}${blush(35, 19, "#ff9080", 0.6)}
      ${think ? catSmile(22, INK) + at(0, 30, bone(INK)) : `<path d="M-6,27 Q0,30 6,27 L6,34 C6,41 -6,41 -6,34 Z" fill="${TONGUE}" ${st(2.8, INK)}/>${line("M0,31 L0,35", 1.8, "#4d5797")}${catSmile(23.5, INK)}`}
      <path d="M-9,11 Q0,6.5 9,11 Q7,19.5 0,20.5 Q-7,19.5 -9,11 Z" fill="${INK}"/>${ell(-2.6, 12.4, 2.4, 1.5, "#b98a75")}
      ${tf("translate(47,-43) rotate(24) scale(.8)", `<path d="M0,0 C-8,-14 -24,-14 -22,0 C-24,13 -8,12 0,0 Z M0,0 C8,-14 24,-14 22,0 C24,13 8,12 0,0 Z" fill="#f58fa8" ${s(4)}/>${ell(0, 0, 5.5, 6, "#e8728f", s(3.6))}`)}`)}${think ? raised : ""}`;
}

// Long soft fur: a smooth outline with a few tufts on the cheeks, flanks and tail.
const CAT_HEAD = "M0,-44 C28,-45 50,-32 56,-8 C58,-3 62,1 67,4 C64,6 61,7 60,9 C62,14 66,18 70,21 C65,23 61,23 58,23 C58,28 60,32 62,36 C54,37 48,35 44,33 C32,44 16,47 0,47 C-16,47 -32,44 -44,33 C-48,35 -54,37 -62,36 C-60,32 -58,28 -58,23 C-61,23 -65,23 -70,21 C-66,18 -62,14 -60,9 C-61,7 -64,6 -67,4 C-62,1 -58,-3 -56,-8 C-50,-32 -28,-45 0,-44 Z";
const CAT_BODY = "M96,118 C120,118 134,136 138,152 C141,155 145,157 149,158 C146,161 143,163 141,164 C142,170 146,174 150,177 C144,180 139,181 135,181 C130,194 114,197 96,197 C78,197 62,194 57,181 C53,181 48,180 42,177 C46,174 50,170 51,164 C49,163 46,161 43,158 C47,157 51,155 54,152 C58,136 72,118 96,118 Z";
const CAT_TAIL = "M120,184 C150,197 178,188 183,163 C180,164 177,163 175,161 C183,151 187,138 185,124 C182,126 179,126 176,125 C179,110 172,95 160,91 C147,95 141,110 145,126 C148,143 138,158 120,166 Z";
const CAT_TAIL_TIP = "M144.5,120 C142,106 148,95 160,91 C172,95 178.5,108 176.5,121 L169,115 L163,126 L155,115 Z";

/** A long-haired cat. She thinks with a fish in her mouth. */
function cat(think = false) {
  const INK = "#33304a", FUR = "url(#catFur)", FLAT = "#a9a4c6", DEEP = "#807aa6", WHITE = "#fffdf8", PINK = "#f4a3b4";
  const s = (w = 3.6) => st(w, INK);
  const foot = (x, r) => tf(`translate(${x},189) rotate(${r})`, ell(0, 0, 14.5, 11.5, WHITE, s()) + ell(0, 2, 5.4, 4.2, PINK) + [[-5.6, -4.6], [0, -6.6], [5.6, -4.6]].map(([a, b]) => ell(a, b, 2.1, 2.1, PINK)).join(""));
  const leg = (m) => limb(`M${96 - 25 * m},146 Q${96 - 31 * m},163 ${96 - 18 * m},176`, FLAT, INK, 15) + ell(96 - 17 * m, 178, 9.8, 9, WHITE, s());
  const raised = limb("M123,158 Q148,158 133,141", FLAT, INK, 15) + ell(131, 139, 9.8, 9, WHITE, s());
  const ear = `<path d="M18,-36 C26,-54 38,-69 47,-69 C56,-67 59,-40 57,-14 Z" fill="${FLAT}" ${s()}/><path d="M30,-38 C36,-50 42,-57 46,-57 C51,-53 52,-40 51,-27 Z" fill="${PINK}"/><path d="M24,-34 Q34,-38 37,-51 Q41,-42 40,-34 Z" fill="${WHITE}"/>`;
  return `<path d="${CAT_TAIL}" fill="${FUR}" ${s()}/><path d="${CAT_TAIL_TIP}" fill="${WHITE}"/>${line(CAT_TAIL, 3.6, INK)}
    ${line("M151,140 Q161,146 171,141", 5, DEEP)}${line("M149,156 Q159,163 169,159", 5, DEEP)}${line("M143,172 Q153,179 163,177", 5, DEEP)}
    <path d="${CAT_BODY}" fill="${FUR}" ${s()}/>
    ${foot(61, -14)}${foot(131, 14)}${leg(1)}${think ? "" : leg(-1)}
    <path d="M66,128 L126,128 C132,142 128,150 121,156 C120,152 119,150 117,148 C116,157 111,163 105,167 C105,162 104,160 103,158 C102,166 99,171 96,175 C93,171 90,166 89,158 C88,160 87,162 87,167 C81,163 76,157 75,148 C73,150 72,152 71,156 C64,150 60,142 66,128 Z" fill="${WHITE}" ${st(3, "#d9d2e6")}/>
    ${at(96, 95, `${mirror(ear)}<path d="${CAT_HEAD}" fill="${FUR}" ${s()}/>
      ${line("M0,-34 L0,-27", 5, DEEP)}${mirror(line("M13,-40 L11,-29", 5, DEEP) + line("M46,0 L55,-3", 4, DEEP) + line("M46,11 L55,11", 4, DEEP))}
      <path d="M0,-8 C5,2 12,11 23,15 C35,21 32,43 0,43.5 C-32,43 -35,21 -23,15 C-12,11 -5,2 0,-8 Z" fill="${WHITE}"/>
      <path d="M-12,-43 C-10,-56 -2,-60 1,-52 C6,-60 14,-54 11,-43 L6,-38 L-6,-38 Z" fill="#c1bdd9"/>${line("M-12,-43 C-10,-56 -2,-60 1,-52 C6,-60 14,-54 11,-43", 3.6, INK)}
      ${think ? at(3, -4, eyes(25, 3, INK, "#5cc0b4", 1.08)) : eyes(25, 3, INK, "#5cc0b4", 1.08)}${blush(38, 20, "#ff9ab0", 0.6)}
      ${mirror(line("M47,19 L68,16", 2.2, INK) + line("M46,26 L67,29", 2.2, INK))}
      ${think ? at(0, 32, fish(INK)) : catSmile(22.5, INK)}<path d="M-5.5,13.5 Q0,11 5.5,13.5 Q4,18.5 0,19.5 Q-4,18.5 -5.5,13.5 Z" fill="#e8788f" ${st(2.2, INK)}/>`)}${think ? raised : ""}`;
}

function slime() {
  const INK = "#1f5a4c", DEEP = "#43b596";
  const shape = "M100,66 C104,52 118,50 122,58 C116,58 115,66 121,74 C150,92 168,128 170,162 C172,190 150,198 96,198 C42,198 20,190 22,162 C24,120 62,76 100,66 Z";
  return `<path d="${shape}" fill="url(#jelly)" ${st(3.8, INK)}/>
    <clipPath id="jellyClip"><path d="${shape}"/></clipPath><g clip-path="url(#jellyClip)">
      ${ell(96, 206, 84, 30, DEEP, 'opacity=".55"')}${ell(140, 112, 6, 6, "#fff", 'opacity=".35"')}${ell(151, 130, 3.6, 3.6, "#fff", 'opacity=".4"')}${ell(52, 180, 5, 5, "#fff", 'opacity=".35"')}${ell(128, 186, 4, 4, "#fff", 'opacity=".35"')}${ell(70, 189, 3, 3, "#fff", 'opacity=".35"')}
    </g>
    ${line("M42,138 Q50,106 74,92", 8, "#f2fffa")}${ell(38, 153, 4.2, 5, "#f2fffa")}
    ${at(98, 142, `${eyes(25, 0, INK, "#3f9f86", 1.12)}${blush(41, 17, "#ff9fae", 0.75)}<path d="M-10,13 Q0,17 10,13 C10,29 -10,29 -10,13 Z" fill="#b5475a" ${st(3, INK)}/>${ell(0, 22, 5, 2.6, "#ff9fae")}`)}`;
}

const maple = () => drawFrame({});
const CHARACTERS = [["Maple", maple], ["Dog", () => dog()], ["Cat", () => cat()], ["Slime", slime], ["Dog thinking", () => dog(true)], ["Cat thinking", () => cat(true)]];

// ---------- pictures ----------

const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const ALL_DEFS = `<defs>${DEFS}${STICKER}
  ${fade("mane", [0, "#ffe2ab"], [0.6, "#f9cd88"], [1, "#eeb56c"])}${fade("catFur", [0, "#c3bfdb"], [0.6, "#aca7c9"], [1, "#9690b8"])}
  ${fade("jelly", [0, "#b5f5df"], [0.55, "#86e3c6"], [1, "#5fcdad"])}</defs>`;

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
