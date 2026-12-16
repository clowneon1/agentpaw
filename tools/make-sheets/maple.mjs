// Draws Maple, the default character: a red panda with a leaf on her head. Every frame comes
// from one jointed model, so she looks the same in all 36 actions (app/src/actions.ts).
//
//   node tools/make-sheets/maple.mjs [out.png]        the sheet
//   node tools/make-sheets/maple.mjs --icon out.png   her face, for the app icon
//
// Needs Microsoft Edge or Chrome to render.
//
// The model is here; what she does in each frame is in maple-poses.mjs.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ART } from "./maple-poses.mjs";

export const FW = 192, FH = 208;
export const SHEET_W = FW * 16, SHEET_H = FH * 18; // 16 x 18 frames
const INK = "#3a1f1c", RUST = "#d9693a", DEEP = "#b24a28", CREAM = "#fff1dc", DARK = "#54302a", BELLY = "#8d5844", BLUSH = "#ff9a8a";
const LEAF = "#7dbb5a", LEAF_INK = "#3f6b34", PAD = "#e8a08c";

// A frame with nothing changed: sitting, facing the viewer, smiling.
const REST = {
  stance: "sit", lift: 0, sq: 1, lean: 0, dx: 0, // whole body
  hx: 0, hy: 0, hr: 0, turn: 0, tilt: 0, head: 1, // head: place, roll, look aside, look down
  el: 0, er: 0, tail: 0, step: 0, // ears, tail swing, stride
  eyes: "open", lx: 0, ly: 0, brow: "", mouth: "smile", blush: 0.55, tear: 0,
  L: "rest", R: "rest", props: [],
};

// Paw places, for the left paw as seen on screen. The right paw is the mirror image.
const PAW = {
  rest: [76, 178], side: [52, 168], hip: [60, 160], chest: [86, 154], belly: [82, 164],
  chin: [78, 134], mouth: [84, 124], eye: [72, 100], brow: [62, 72],
  up: [18, 92], high: [24, 58], waveA: [14, 106], waveB: [20, 78], out: [26, 138],
  key: [72, 158], keyUp: [68, 147], heart: [87, 150], heartUp: [87, 144], hang: [66, 176], fan: [48, 104],
};
function paw(place, right) {
  if (typeof place !== "string") return place;
  const at = PAW[place];
  if (!at) throw new Error(`unknown paw place: ${place}`);
  return right ? [FW - at[0], at[1]] : at;
}

export const st = (w = 3.6, c = INK) => `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
export const tf = (t, body) => `<g transform="${t}">${body}</g>`;
export const ell = (x, y, rx, ry, fill, extra = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const line = (d, w = 3.6, c = INK) => `<path d="${d}" fill="none" ${st(w, c)}/>`;

// ---------- body parts ----------

/** The ringed tail along a path: an outline, the fur, darker rings, a dark tip. */
function tail(d, w = 27) {
  const dash = (color, pattern) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" pathLength="100" stroke-dasharray="${pattern}"/>`;
  return `${line(d, w + 7)}${line(d, w, RUST)}${dash(DEEP, "0 24 11 14 11 14 11 100")}${dash(DARK, "0 88 12 100")}${capAtEnd(d, w)}`;
}
/** A round dark tip where the path ends. */
function capAtEnd(d, w) {
  const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
  return ell(n.at(-2), n.at(-1), w / 2, w / 2, DARK);
}

function arm([sx, sy], [hx, hy], side) {
  const len = Math.hypot(hx - sx, hy - sy), bend = Math.max(4, 20 - len * 0.25) * side;
  const d = `M${sx},${sy} Q${(sx + hx) / 2 + bend},${(sy + hy) / 2 + 5} ${hx},${hy}`;
  return `${line(d, 22)}${line(d, 15.5, DARK)}${ell(hx, hy, 9.4, 9, DARK)}${ell(hx - 2, hy - 3, 3.6, 2.4, "#7d4b40")}`;
}

export const foot = (x, y, r = 0, pads = true) =>
  tf(`translate(${x},${y}) rotate(${r})`, ell(0, 0, 15, 12, DARK, st()) + (pads
    ? ell(0, 2, 6, 4.6, PAD) + ell(-6, -5, 2.3, 2.3, PAD) + ell(0, -7, 2.3, 2.3, PAD) + ell(6, -5, 2.3, 2.3, PAD) : ""));

const ear = (side, angle) =>
  tf(`translate(${42 * side},-34) scale(${side},1) rotate(${12 + angle})`, `
    <path d="M-17,14 C-22,-8 -12,-25 2,-26 C16,-25 24,-6 18,16 Z" fill="${CREAM}" ${st()}/>
    <path d="M-8,12 C-11,-4 -5,-15 2,-16 C10,-15 14,-3 11,12 Z" fill="${DARK}"/>`);

const LEAF_SHAPE = "M3,-11 C6,-26 22,-29 33,-24 C29,-11 17,-3 3,-11 Z";
const leaf = (r) => tf(`translate(1,-43) rotate(${r})`,
  `${line("M0,3 Q-1,-7 3,-12", 3.4, LEAF_INK)}<path d="${LEAF_SHAPE}" fill="${LEAF}" ${st(3, LEAF_INK)}/>${line("M8,-13 Q17,-19 25,-21", 1.8, LEAF_INK)}`);

// ---------- face ----------

function eye(kind, side, lx, ly) {
  if (kind === "wink") kind = side > 0 ? "happy" : "open";
  if (kind === "peek") kind = side > 0 ? "open" : "closed";
  if (kind === "lens") kind = side < 0 ? "big" : "open";
  const at = (b) => tf(`translate(${25 * side},3)`, b);
  if (kind === "closed") return at(line("M-9,0 Q0,8 9,0", 3.8));
  if (kind === "happy") return at(line("M-9,4 Q0,-9 9,4", 4));
  if (kind === "tight") return at(line(side < 0 ? "M-8,-7 L6,0 L-8,7" : "M8,-7 L-6,0 L8,7", 3.8));
  if (kind === "half")
    return at(`<path d="M-9.5,1 Q0,-5 9.5,1 C9,9 4,12 0,12 C-4,12 -9,9 -9.5,1 Z" fill="${INK}"/>${ell(-3 + lx, 3.4, 2.4, 2, "#fff")}${line("M-11,2 Q0,-6 11,2", 3.6)}`);
  if (kind === "wide")
    return at(`${ell(0, 0, 12, 13, "#fff", st(3))}${ell(lx, ly, 5.4, 6.4, INK)}${ell(lx - 2, ly - 2, 2, 2, "#fff")}`);
  const scale = { big: 1.25, shine: 1.14 }[kind] ?? 1;
  const shine = kind === "shine" ? ell(3.6, 4.8, 2.6, 2.6, "#fff") : ell(3.4, 4.4, 1.7, 1.7, "#fff", 'opacity=".8"');
  return tf(`translate(${25 * side + lx},${3 + ly}) scale(${scale})`,
    `${ell(0, 0, 9.4, 11.4, INK)}${ell(0, 5, 6, 5, "#7a3f2c", 'opacity=".75"')}${ell(-3, -4.4, 3.7, 4, "#fff")}${shine}`);
}

/** The cream brow spots are part of her markings; they move with the mood. */
function brows(kind) {
  const [dy, turn] = { "": [0, 0], up: [-5, 0], worried: [-2, -24], angry: [4, 24] }[kind];
  return [-1, 1].map((s) => tf(`translate(${23 * s},${-21 + dy}) rotate(${(8 + turn) * s})`, ell(0, 0, 9.5, 5.4, CREAM))).join("");
}

const openMouth = (w, h) =>
  `<path d="M${-w},23 Q0,27 ${w},23 C${w},${23 + h * 1.25} ${-w},${23 + h * 1.25} ${-w},23 Z" fill="#8c2f35" ${st(3)}/>${ell(0, 23 + h * 0.72, w * 0.5, h * 0.2, "#ff8f93")}`;
const MOUTHS = {
  smile: line("M-9,22 Q-5,28 0,22 Q5,28 9,22", 3.2),
  grin: line("M-13,21 Q0,35 13,21", 3.4),
  open: openMouth(9, 12),
  laugh: openMouth(13, 17),
  yawn: `${ell(0, 30, 10.5, 12, "#8c2f35", st(3))}${ell(0, 36, 6, 4, "#ff8f93")}`,
  o: ell(0, 27, 4.6, 5.4, "#8c2f35", st(2.8)),
  small: line("M-5,25 Q0,28 5,25", 3.2),
  flat: line("M-6,26 L6,26", 3.2),
  pout: line("M-7,28 Q0,21 7,28", 3.4),
  wobble: line("M-10,27 Q-6,22 -3,27 Q0,31 3,27 Q6,22 10,27", 3.2),
  side: line("M-2,26 Q5,28 9,22", 3.2),
  tongue: `${line("M-9,22 Q-5,28 0,22 Q5,28 9,22", 3.2)}<path d="M1,25 Q8,24 8,30 Q4,35 1,30 Z" fill="#ff8f93" ${st(2.2)}/>`,
};

const HEAD = "M0,-45 C33,-45 55,-27 58,0 C60,11 67,17 65,23 C61,27 55,25 51,30 C39,44 18,47 0,47 C-18,47 -39,44 -51,30 C-55,25 -61,27 -65,23 C-67,17 -60,11 -58,0 C-55,-27 -33,-45 0,-45 Z";

function headGroup(p) {
  const t = p.turn * 13;
  const face = p.back ? "" : `
    <g clip-path="url(#headClip)">${ell(-49 + t, 22, 23, 21, CREAM)}${ell(49 + t, 22, 23, 21, CREAM)}</g>
    <g transform="translate(${t},${p.tilt * 6})">
      ${line("M-28,12 Q-31,24 -24,36", 10, DEEP)}${line("M28,12 Q31,24 24,36", 10, DEEP)}
      ${ell(0, 25, 23, 17, CREAM)}${brows(p.brow)}
      ${ell(-37, 19, 8.5, 5.4, BLUSH, `opacity="${p.blush}"`)}${ell(37, 19, 8.5, 5.4, BLUSH, `opacity="${p.blush}"`)}
      ${eye(p.eyes, -1, p.lx, p.ly)}${eye(p.eyes, 1, p.lx, p.ly)}
      <path d="M-6.5,12 Q0,9 6.5,12 Q5,18.5 0,19.5 Q-5,18.5 -6.5,12 Z" fill="${INK}"/>${ell(-2, 13, 1.8, 1.2, "#b98a80")}
      ${MOUTHS[p.mouth]}
      ${p.tear ? `<path d="M-32,${8 + p.tear * 20} q-6,9 0,11 q6,-2 0,-11 Z" fill="#8fd0ff" ${st(1.8, "#3f86b8")}/>` : ""}
      ${p.props.includes("glasses") ? `<g fill="#ffffff" fill-opacity=".25" ${st(3, "#4b3b63")}><circle cx="-25" cy="4" r="15"/><circle cx="25" cy="4" r="15"/></g>${line("M-10,2 Q0,-3 10,2", 3, "#4b3b63")}` : ""}
    </g>`;
  const band = p.props.includes("headband")
    ? `<g clip-path="url(#headClip)">${line("M-62,-18 Q0,-38 62,-18", 13)}${line("M-62,-18 Q0,-38 62,-18", 8, "#4fb3bf")}</g>` : "";
  const top = p.props.includes("shellhat")
    ? tf("translate(0,-30) rotate(-7)", `<path d="M-38,4 C-36,-34 36,-34 38,4 L28,-4 L18,6 L8,-4 L-3,6 L-14,-4 L-25,6 Z" fill="#fff8ea" ${st()}/>${ell(-14, -14, 3.5, 3, "#f3b9a6")}${ell(12, -17, 4, 3, "#a9d6c4")}`)
    : leaf(p.hr * -0.6 + (p.er - p.el) * 0.15);
  return tf(`translate(${96 + p.hx + p.dx},${94 + p.hy}) rotate(${p.hr}) scale(${p.head})`,
    `${ear(-1, p.el)}${ear(1, p.er)}<path d="${HEAD}" fill="url(#fur)" ${st()}/>${face}${band}${top}`);
}

// ---------- things she holds ----------

const cup = (x, y) => `<path d="M${x + 12},${y - 5} q12,0 9,9 q-3,6 -10,4" fill="none" ${st(3.4)}/><path d="M${x - 13},${y - 11} L${x + 13},${y - 11} L${x + 11},${y + 10} Q${x},${y + 15} ${x - 11},${y + 10} Z" fill="#fff6e6" ${st(3.2)}/>${ell(x, y - 11, 13, 3.8, "#a8683f", st(2.6))}`;
const ball = (x, y, r = 14) => tf(`rotate(${x * 4},${x},${y})`, `${ell(x, y, r, r, "#ffd98a", st())}<path d="M${x - r + 2},${y} Q${x},${y - 9} ${x + r - 2},${y} Q${x},${y + 9} ${x - r + 2},${y} Z" fill="#8fd3d1"/>`);

function prop(name, p) {
  const [lx, ly] = paw(p.L, false), [rx, ry] = paw(p.R, true), mx = (lx + rx) / 2, my = (ly + ry) / 2;
  switch (name) {
    case "laptop":
      return `<path d="M54,158 Q54,153 59,153 L133,153 Q138,153 138,158 L142,192 L50,192 Z" fill="#dfe3ee" ${st()}/><path d="M60,158 L132,158 L135,186 L57,186 Z" fill="#cdd3e2"/>${tf("translate(86,184) scale(.62)", `<path d="${LEAF_SHAPE}" fill="${LEAF}"/>`)}<rect x="44" y="189" width="104" height="8" rx="4" fill="#b7bed0" ${st(3)}/>`;
    case "closed":
      return `<rect x="46" y="182" width="100" height="13" rx="5" fill="#dfe3ee" ${st()}/>${line("M52,189 L140,189", 2, "#9aa3b8")}`;
    case "glass": {
      const x = lx + 19, y = ly - 41, handle = `M${lx},${ly} L${lx + 8},${ly - 20}`;
      return `${line(handle, 11)}${line(handle, 5, "#e0a84a")}<circle cx="${x}" cy="${y}" r="22" fill="#d8f1ff" fill-opacity=".38" ${st(9)}/><circle cx="${x}" cy="${y}" r="22" fill="none" ${st(3.6, "#e0a84a")}/>${line(`M${x - 11},${y - 6} Q${x - 8},${y - 14} ${x - 1},${y - 15}`, 3, "#fff")}`;
    }
    case "mug": return cup(lx + 13, ly - 9); // always in the left paw
    case "tea": return cup(mx, my - 9);
    case "teaDown": return cup(34, 186);
    case "ball": return ball(96, my - 3);
    case "heart":
      return `<path transform="translate(${mx},${my - 4}) scale(1.35)" d="M0,11 C-18,-1 -12,-14 -5,-12 Q-1,-11 0,-6 Q1,-11 5,-12 C12,-14 18,-1 0,11 Z" fill="#ff7d86" ${st(3)}/>`;
    case "shells":
      return `<path d="M34,198 C28,178 40,170 46,178 L56,168 L64,180 L76,172 L84,184 L96,176 L108,184 L118,172 L128,180 L137,168 L146,178 C154,170 164,180 158,198 Z" fill="#fff8ea" ${st()}/>${ell(60, 189, 5, 3.6, "#f3b9a6")}${ell(100, 191, 4, 3, "#a9d6c4")}${ell(138, 188, 5, 3.6, "#f6d58e")}`;
  }
  return ""; // worn things are drawn with the head
}

// ---------- whole poses ----------

const HELD = ["ball", "mug", "tea"];
const DESK = ["laptop", "closed", "shells"];

/** Sitting, standing, hanging from the scruff, or seen from behind. */
function front(p) {
  const stand = p.stance === "stand", hang = p.stance === "hang", up = stand ? 8 : 0, k = p.step, w = p.tail;
  const L = paw(p.L, false), R = paw(p.R, true);
  const armL = arm([68 + p.dx, 144 - up], L, -1), armR = arm([124 + p.dx, 144 - up], R, 1);
  // A paw on the face goes in front of the head; a paw raised beside it, behind.
  const onFace = ([x, y]) => y < 140 && x > 44 && x < 148;
  const lowArms = (onFace(L) ? "" : armL) + (onFace(R) ? "" : armR), highArms = (onFace(L) ? armL : "") + (onFace(R) ? armR : "");

  const shape = `M96,118 C124,118 ${stand ? "134,150 130,176" : "140,150 138,176"} C136,194 116,197 96,197 C76,197 56,194 ${stand ? "62,176 C58,150" : "54,176 C52,150"} 68,118 96,118 Z`;
  const body = `<path d="${shape}" transform="translate(${p.dx},${-up})" fill="url(#fur)" ${st()}/>`;
  const belly = `<path d="M96,132 C114,132 121,154 119,174 C117,190 106,193 96,193 C86,193 75,190 73,174 C71,154 78,132 96,132 Z" transform="translate(${p.dx},${-up})" fill="${BELLY}"/>`;
  const head = headGroup({ ...p, hy: p.hy - up });
  const feet = stand
    ? foot(79, 193 - Math.max(0, k) * 9, 0, false) + foot(113, 193 - Math.max(0, -k) * 9, 0, false)
    : hang
      ? foot(78 - k * 4, 194 - Math.max(0, k) * 5, 8 + k * 14) + foot(114 - k * 4, 194 - Math.max(0, -k) * 5, -8 + k * 14)
      : foot(60, 189, -14 + k * 14) + foot(132, 189, 14 + k * 14);

  if (p.back) return armL + armR + feet + body + head + tail(`M96,176 C${92 + w},160 ${118 + w},150 ${112 + w},128`);
  const things = p.props.map((n) => prop(n, p)).join("");
  const upper = p.props.some((n) => HELD.includes(n)) ? head + things + lowArms + highArms
    : p.props.some((n) => DESK.includes(n)) ? head + lowArms + things + highArms
    : lowArms + head + highArms + things;
  if (hang) return body + belly + tail(`M112,170 C136,180 ${150 + w},186 ${158 + w},162`, 23) + feet + upper;
  const tailUp = `M116,${182 - up} C150,${192 - up} ${168 + w},${176 - up} ${162 + w},${146 - up} C${159 + w},${134 - up} ${166 + w},${126 - up} ${168 + w},${120 - up}`;
  return tail(tailUp) + (stand ? feet + body + belly : body + belly + feet) + upper;
}

/** Side view facing right, for walking and playing. step is the stride, -1 to 1. */
function side(p) {
  const k = p.step, w = p.tail, b = p.crouch ?? 0;
  const leg = (x, s, color, lifted) => {
    const fx = x + s * 15, fy = 190 - lifted * 6;
    const d = `M${x},${158 + b} Q${x + s * 3},176 ${fx},${fy}`;
    return line(d, 23) + line(d, 16, color) + ell(fx + 3, fy + 1, 10, 7, color);
  };
  const mid = 1 - Math.abs(k), far = "#48261f"; // a passing leg is off the ground
  return tail(`M50,${150 + b} C24,${150 + b} ${16 + w},${132 + b} ${24 + w},${108 + b} C${27 + w},${99 + b} ${22 + w},${94 + b} ${25 + w},${88 + b}`, 25)
    + leg(64, -k, far, mid) + leg(112, k, far, mid)
    + `<path d="M44,${148 + b} C44,${124 + b} 70,${120 + b} 92,${121 + b} C118,${122 + b} 132,${134 + b} 130,${152 + b} C128,${172 + b} 106,${175 + b} 86,${175 + b} C62,${175 + b} 44,${170 + b} 44,${148 + b} Z" fill="url(#fur)" ${st()}/>`
    + `<path d="M56,${168 + b} Q88,${164 + b} 122,${166 + b} Q108,${175 + b} 86,${174 + b} Q66,${175 + b} 56,${168 + b} Z" fill="${DARK}"/>`
    + leg(58, k, DARK, 0) + leg(106, -k, DARK, 0)
    + headGroup({ ...p, hx: 29 + p.hx, hy: 14 + b + p.hy, turn: p.turn || 0.9, head: 0.84 })
    + (p.ball ? ball(...p.ball) : "");
}

/** Curled up, or lying flat on her tummy. puff is the breath, 0 to 1. */
function curl(p) {
  const f = p.puff ?? 0, top = 126 - f * 5, w = p.tail;
  const body = `<path d="M30,180 C28,${top + 12} 62,${top - 4} 104,${top} C146,${top + 2} 170,152 168,178 C166,196 140,198 100,198 C56,198 32,198 30,180 Z" fill="url(#fur)" ${st()}/>`;
  const head = headGroup({ ...p, hx: -26 + p.hx, hy: 60 + p.hy - f * 2, head: 0.83 });
  if (p.flat)
    return tail(`M150,176 C174,180 ${176 + w},158 ${166 + w},138`, 25) + body + head + ell(46, 192, 15, 9, DARK, st()) + ell(88, 192, 15, 9, DARK, st());
  return body + head + tail(`M158,168 C166,194 130,190 112,188 C96,187 ${88},${186 - w} ${78},${184 - w * 1.6}`, 22);
}

export function drawFrame(change) {
  const p = { ...REST, ...change };
  const art = p.stance === "side" ? side(p) : p.stance === "curl" ? curl(p) : front(p);
  const pivot = p.stance === "hang" ? 46 : 198; // she swings from the scruff, and squashes to the ground
  return `<g transform="translate(96,${pivot - p.lift}) rotate(${p.lean}) scale(${1 + (1 - p.sq) * 0.45},${p.sq}) translate(-96,${-pivot})">${art}</g>`;
}

// ---------- render ----------

export const DEFS = `<linearGradient id="fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e98048"/><stop offset=".6" stop-color="${RUST}"/><stop offset="1" stop-color="#c85a30"/></linearGradient>
    <clipPath id="headClip"><path d="${HEAD}"/></clipPath>`;

/** Puts a thin cream edge around a pet, so it reads on dark wallpapers too. */
export const STICKER = `<filter id="sticker" filterUnits="userSpaceOnUse" x="0" y="0" width="${FW}" height="${FH}" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.5"/><feComponentTransfer result="a"><feFuncA type="linear" slope="9" intercept="-.5"/></feComponentTransfer>
      <feFlood flood-color="#fffaf2"/><feComposite in2="a" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

/** Her face on a transparent 1024 px square. */
const iconSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="24 14 144 144"><defs>${DEFS}</defs>${headGroup({ ...REST, mouth: "grin" })}</svg>`;

/** A whole sheet: Maple, or another character given its poses, drawing function and gradients. */
export function sheetSvg(actions, { art = ART, draw = drawFrame, defs = DEFS } = {}) {
  const cells = actions.flatMap((a) => {
    const frames = art[a.id];
    if (frames?.length !== 8) throw new Error(`${a.id}: needs 8 frames`);
    return frames.map((f, i) => `<svg x="${(a.half * 8 + i) * FW}" y="${a.row * FH}" width="${FW}" height="${FH}" viewBox="0 0 ${FW} ${FH}" overflow="hidden"><g filter="url(#sticker)"><g transform="translate(96,197) scale(.91) translate(-96,-198)">${draw(f, i)}</g></g></svg>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_W}" height="${SHEET_H}"><defs>
    ${defs}
    ${STICKER}
  </defs>${cells.join("\n")}</svg>`;
}

function browser() {
  const found = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ].find((p) => fs.existsSync(p));
  if (!found) throw new Error("needs Microsoft Edge or Chrome to render");
  return found;
}

/** Renders an SVG to a PNG with a transparent background. */
export function renderPng(svg, w, h, out) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agentpaw-art-"));
  const page = path.join(tmp, "art.html");
  fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}</style>${svg}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync(browser(), [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--default-background-color=00000000", `--user-data-dir=${path.join(tmp, "profile")}`,
    `--window-size=${w},${h}`, `--screenshot=${out}`, pathToFileURL(page).href,
  ], { stdio: "ignore", timeout: 120_000 });
}

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const { ACTIONS } = await import(pathToFileURL(path.join(here, "../../app/src/actions.ts")).href);
  const icon = process.argv[2] === "--icon";
  const [w, h, art] = icon ? [1024, 1024, iconSvg()] : [SHEET_W, SHEET_H, sheetSvg(ACTIONS)];
  const out = path.resolve(process.argv[icon ? 3 : 2] ?? path.join(here, "../../app/public/pets/maple/maple.png"));
  renderPng(art, w, h, out);
  console.log(`wrote ${out}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
