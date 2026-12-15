// Draws one reference picture per character, to agree on a design before drawing its sheet.
//
//   node tools/make-sheets/references.mjs [folder]     default: dev-assets/character-refs
//
// Writes lineup.png (all six, large and at desktop size) and one PNG per character.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFS, FH, FW, STICKER, drawFrame, ell, foot, line, renderPng, st, tf } from "./maple.mjs";

// ---------- shared face ----------

/** A round shiny eye. glow is the lighter colour at the bottom. */
const eye = (x, y, ink, glow, s = 1) =>
  tf(`translate(${x},${y}) scale(${s})`, ell(0, 0, 9.4, 11.4, ink) + ell(0, 5, 6, 5, glow, 'opacity=".85"') + ell(-3, -4.4, 3.7, 4, "#fff") + ell(3.4, 4.4, 1.7, 1.7, "#fff", 'opacity=".8"'));
const eyes = (gap, y, ink, glow, s) => eye(-gap, y, ink, glow, s) + eye(gap, y, ink, glow, s);
const blush = (gap, y, color = "#ff9a8a", o = 0.6) => ell(-gap, y, 8.5, 5.4, color, `opacity="${o}"`) + ell(gap, y, 8.5, 5.4, color, `opacity="${o}"`);
const catSmile = (y, ink, w = 3.2) => line(`M-9,${y} Q-5,${y + 6} 0,${y} Q5,${y + 6} 9,${y}`, w, ink);
const mirror = (f) => f + tf("scale(-1,1)", f);
const at = (x, y, body) => tf(`translate(${x},${y})`, body);

const BODY = "M96,118 C124,118 140,150 138,176 C136,194 116,197 96,197 C76,197 56,194 54,176 C52,150 68,118 96,118 Z";
const limb = (d, fill, ink, w = 15.5) => line(d, w + 6.5, ink) + line(d, w, fill);

// ---------- the characters ----------

function dog() {
  const INK = "#4a3128", FUR = "#fff4e2", SHADE = "#f1dbbd", HOOD = "#c5a9ea", HOOD_DEEP = "#a988d6", PINK = "#f58fa8";
  const s = (w = 3.6) => st(w, INK);
  const sleeve = (m) => limb(`M${96 - 28 * m},144 Q${96 - 40 * m},160 ${96 - 25 * m},171`, HOOD, INK) + ell(96 - 20 * m, 178, 10, 9.5, FUR, s());
  const paw = (x, r) => tf(`translate(${x},189) rotate(${r})`, ell(0, 0, 15, 12, FUR, s()) + ell(0, 2, 6, 4.6, PINK, 'opacity=".75"') + [[-6, -5], [0, -7], [6, -5]].map(([a, b]) => ell(a, b, 2.3, 2.3, PINK, 'opacity=".75"')).join(""));
  const ear = `<path d="M26,-40 C46,-54 70,-38 75,-8 C79,18 73,36 60,37 C47,38 43,20 43,4 C43,-14 38,-28 26,-40 Z" fill="url(#dogEar)" ${s()}/>${line("M58,14 Q60,24 66,24", 2.4, "#d9b890")}`;
  return `<path d="M124,184 C150,190 172,170 167,147 C164,136 153,137 152,146 C146,142 139,148 141,157 C136,158 130,166 124,170 Z" fill="${FUR}" ${s()}/>
    <path d="M52,122 C40,140 60,156 96,156 C132,156 152,140 140,122 Z" fill="${HOOD_DEEP}" ${s()}/>
    <path d="${BODY}" fill="url(#hoodie)" ${s()}/>
    ${line("M86,142 L84,158", 3, "#fff")}${line("M106,142 L108,158", 3, "#fff")}
    ${paw(60, -14)}${paw(132, 14)}${sleeve(1)}${sleeve(-1)}
    ${at(96, 94, `<path d="M0,-45 C32,-45 55,-26 57,3 C58,29 34,47 0,47 C-34,47 -58,29 -57,3 C-55,-26 -32,-45 0,-45 Z" fill="url(#dogFur)" ${s()}/>
      <path d="M-17,-41 C-24,-55 -8,-62 -4,-52 C-2,-66 16,-63 12,-50 C22,-56 27,-44 17,-40 L10,-30 L-10,-30 Z" fill="#fffaf0"/>${line("M-17,-40 C-24,-55 -8,-62 -4,-52 C-2,-66 16,-63 12,-50 C22,-56 27,-44 17,-40", 3.6, INK)}
      ${mirror(ear)}
      ${ell(-23, -19, 7, 3.6, SHADE)}${ell(23, -19, 7, 3.6, SHADE)}${eyes(24, 4, INK, "#9a5a3a", 1.06)}${blush(36, 21, "#ff97a0", 0.65)}
      <path d="M-7,13 Q0,9.5 7,13 Q5.5,20 0,21 Q-5.5,20 -7,13 Z" fill="${INK}"/>${ell(-2, 14.2, 2, 1.3, "#c49a8c")}
      ${catSmile(24, INK)}<path d="M-5,28 Q0,38 5,28 Z" fill="#ff8f9b" ${st(2.4, INK)}/>
      ${tf("translate(43,-40) rotate(14)", `<path d="M0,0 C-8,-14 -24,-14 -22,0 C-24,13 -8,12 0,0 Z M0,0 C8,-14 24,-14 22,0 C24,13 8,12 0,0 Z" fill="${PINK}" ${s(3.2)}/>${ell(0, 0, 5.5, 6, "#e8728f", s(3))}`)}`)}`;
}

function cat() {
  const INK = "#2f3140", FUR = "#a3adbf", DEEP = "#76819a", WHITE = "#fbfbf7", PINK = "#f3a3ad", HAT = "#ffd24d", HAT_DEEP = "#e8ac1f";
  const s = (w = 3.6) => st(w, INK);
  const tail = "M122,184 C158,196 178,172 168,146 C160,124 148,112 162,96 C168,89 178,94 174,103";
  const paw = (x, r) => tf(`translate(${x},189) rotate(${r})`, ell(0, 0, 14.5, 11.5, WHITE, s()) + ell(0, 2, 5.4, 4.2, PINK) + [[-5.6, -4.6], [0, -6.6], [5.6, -4.6]].map(([a, b]) => ell(a, b, 2.1, 2.1, PINK)).join(""));
  const arm = (m) => limb(`M${96 - 27 * m},144 Q${96 - 36 * m},162 ${96 - 19 * m},176`, FUR, INK, 14) + ell(96 - 18 * m, 178, 9.6, 9, WHITE, s(3.2)) + line(`M${96 - 34 * m},158 L${96 - 25 * m},161`, 3.4, DEEP);
  return `${line(tail, 21, INK)}${line(tail, 14.5, FUR)}<path d="${tail}" fill="none" stroke="${DEEP}" stroke-width="14.5" pathLength="100" stroke-dasharray="0 22 6 10 6 10 6 10 6 100"/><path d="${tail}" fill="none" stroke="${WHITE}" stroke-width="14.5" pathLength="100" stroke-dasharray="0 89 11 100"/>${ell(174, 103, 7.2, 7.2, WHITE)}
    <path d="${BODY}" fill="url(#catFur)" ${s()}/>${ell(96, 168, 23, 27, WHITE)}
    ${line("M58,158 L66,161", 3.6, DEEP)}${line("M134,158 L126,161", 3.6, DEEP)}
    ${paw(61, -14)}${paw(131, 14)}${arm(1)}${arm(-1)}
    ${at(96, 95, `${mirror(`<path d="M18,-34 C26,-52 40,-70 49,-69 C57,-67 59,-38 57,-12 Z" fill="${FUR}" ${s()}/><path d="M31,-37 C37,-50 44,-58 48,-57 C52,-53 52,-38 51,-25 Z" fill="${PINK}"/>`)}
      <path d="M0,-44 C34,-44 58,-26 60,4 C61,30 36,46 0,46 C-36,46 -61,30 -60,4 C-58,-26 -34,-44 0,-44 Z" fill="url(#catFur)" ${s()}/>
      ${mirror(line("M47,-1 L57,-3", 3.8, DEEP) + line("M48,9 L58,9", 3.8, DEEP))}
      <path d="M0,4 C8,4 13,12 22,16 C34,21 32,43 0,43.5 C-32,43 -34,21 -22,16 C-13,12 -8,4 0,4 Z" fill="${WHITE}"/>
      ${eyes(25, 3, INK, "#8fbf5a", 1.06)}${blush(38, 20, "#ff9aa0", 0.6)}
      <path d="M-5.5,13.5 Q0,11 5.5,13.5 Q4,18.5 0,19.5 Q-4,18.5 -5.5,13.5 Z" fill="#e27f8d" ${st(2.2, INK)}/>${catSmile(23, INK)}
      ${mirror(line("M45,18 L66,14", 2.2, INK) + line("M45,25 L65,27", 2.2, INK))}
      ${tf("translate(-2,-41) rotate(-7)", `<path d="M-21,0 C-22,-27 -11,-33 0,-33 C11,-33 22,-27 21,0 Z" fill="${HAT}" ${s()}/><path d="M-35,3 Q-30,-6 0,-6 Q30,-6 35,3 Q22,10 0,10 Q-22,10 -35,3 Z" fill="${HAT}" ${s()}/>${line("M-19,-8 Q0,-3 19,-8", 4, HAT_DEEP)}${line("M-11,-21 Q-9,-26 -4,-27", 3.4, "#fff3c4")}`)}`)}`;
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

function penguin() {
  const INK = "#1e2a44", NAVY = "#3f5f95", WHITE = "#fdfdfb", BEAK = "#ffb13d", SCARF = "#ee6a5f", SCARF_DEEP = "#cf4b45";
  const s = (w = 3.6) => st(w, INK);
  const flipper = `<path d="M34,-6 C50,0 64,22 62,42 C60,52 50,50 44,42 C38,34 32,22 30,12 Z" fill="${NAVY}" ${s()}/>`;
  const feet = (x, m) => tf(`translate(${x},192) scale(${m},1)`, `<path d="M-16,4 C-18,-6 -6,-10 2,-8 C12,-8 19,-2 17,5 C13,8 10,5 8,4 C5,8 1,8 -2,4 C-6,8 -12,8 -16,4 Z" fill="${BEAK}" ${s()}/>`);
  return `<path d="M96,108 C132,108 148,144 144,170 C141,190 118,195 96,195 C74,195 51,190 48,170 C44,144 60,108 96,108 Z" fill="url(#navy)" ${s()}/>${ell(96, 166, 33, 25, WHITE)}${feet(73, 1)}${feet(119, -1)}
    ${at(96, 138, mirror(flipper))}
    ${at(96, 92, `${line("M-3,-46 Q-8,-58 -16,-58", 6.5, INK)}${line("M2,-46 Q2,-60 10,-64", 6.5, INK)}
      <path d="M0,-47 C34,-47 57,-26 57,4 C57,30 34,46 0,46 C-34,46 -57,30 -57,4 C-57,-26 -34,-47 0,-47 Z" fill="url(#navy)" ${s()}/>
      <path d="M0,-12 C8,-30 46,-28 47,4 C48,30 26,42 0,42 C-26,42 -48,30 -47,4 C-46,-28 -8,-30 0,-12 Z" fill="${WHITE}"/>
      ${eyes(23, 4, INK, "#4f76b5", 1.04)}${blush(36, 21, "#ff9aa0", 0.65)}
      <path d="M-11,16 C-6,9 6,9 11,16 C7,21 3,25 0,25 C-3,25 -7,21 -11,16 Z" fill="${BEAK}" ${st(3, INK)}/>${line("M-9.5,16.5 Q0,20 9.5,16.5", 2.2, INK)}`)}
    <path d="M120,138 C132,146 134,164 130,176 L112,174 C115,162 112,150 108,144 Z" fill="${SCARF}" ${s()}/>${line("M113,164 L131,166", 4.4, "#ffe3d3")}${line("M115,176 L114,182", 3.4, SCARF_DEEP)}${line("M121,177 L120,183", 3.4, SCARF_DEEP)}${line("M127,177 L127,183", 3.4, SCARF_DEEP)}
    ${line("M54,131 Q96,154 138,131", 20, INK)}${line("M54,131 Q96,154 138,131", 13, SCARF)}<path d="M54,131 Q96,154 138,131" fill="none" stroke="#ffe3d3" stroke-width="13" pathLength="100" stroke-dasharray="0 12 5 18 5 18 5 18 5 100"/>`;
}

function ghost() {
  const INK = "#4b4670", WHITE = "#ffffff", MOON = "#ffd772";
  const s = (w = 3.6) => st(w, INK);
  const shape = "M94,28 C136,28 156,60 155,100 C154,130 146,146 150,162 C153,174 166,175 174,166 C177,186 156,199 128,194 C76,186 34,156 34,98 C34,58 56,28 94,28 Z";
  return `<path d="${shape}" fill="url(#mist)" ${s()}/>
    ${line("M50,92 Q50,60 70,46", 6, WHITE)}
    ${[-1, 1].map((m) => tf(`translate(${95 + 56 * m},122) scale(${-m},1) rotate(-24)`, `<path d="M16,-10 C-2,-14 -19,-9 -19,1 C-19,11 -2,14 16,10 Z" fill="#fbf9ff"/>${line("M8,-10.5 C-6,-12 -19,-9 -19,1 C-19,11 -6,12 8,10.5", 3.6, INK)}`)).join("")}
    ${at(95, 92, `${eyes(23, 0, INK, "#8d84c9", 1.12)}${ell(-38, 18, 14, 10, "#ff9fc0", 'opacity=".22"')}${ell(38, 18, 14, 10, "#ff9fc0", 'opacity=".22"')}${blush(38, 18, "#ff8fb4", 0.7)}<path d="M-7,14 Q0,17 7,14 C7,25 -7,25 -7,14 Z" fill="#b3477a" ${st(2.8, INK)}/>${ell(0, 20, 3.4, 1.9, "#ff9fc0")}`)}
    ${tf("translate(131,50) rotate(20) scale(1.1)", `<path d="M4,-14 C-9,-14 -15,-4 -12,5 C-9,14 3,16 11,9 C2,9 -3,3 -3,-3 C-3,-8 0,-12 4,-14 Z" fill="${MOON}" ${s(3)}/>`)}`;
}

const maple = () => drawFrame({});
const CHARACTERS = [["Maple", maple], ["Dog", dog], ["Cat", cat], ["Slime", slime], ["Penguin", penguin], ["Ghost", ghost]];

// ---------- pictures ----------

const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const ALL_DEFS = `<defs>${DEFS}${STICKER}
  ${fade("dogFur", [0, "#fffaf0"], [0.65, "#fff2de"], [1, "#f3dfc2"])}${fade("dogEar", [0, "#fdeed6"], [1, "#ecd0a8"])}${fade("hoodie", [0, "#cfb6f0"], [1, "#b797e2"])}
  ${fade("catFur", [0, "#b4bdcc"], [0.6, "#a3adbf"], [1, "#919cb1"])}${fade("navy", [0, "#4d70aa"], [0.6, "#3f5f95"], [1, "#344f7f"])}
  ${fade("jelly", [0, "#b5f5df"], [0.55, "#86e3c6"], [1, "#5fcdad"])}${fade("mist", [0, "#ffffff"], [0.6, "#f4f1fd"], [1, "#d5cdf2"])}</defs>`;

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
  renderPng(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1040">${ALL_DEFS}${pet(draw, 0, 0, 5)}</svg>`, 960, 1040, path.join(out, `${name.toLowerCase()}.png`));
console.log(`wrote ${out}`);
