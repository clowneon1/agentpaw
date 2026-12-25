// Draws Mochi, a chubby orange and white cat and the default character. It uses the
// poses of Slime and Clad, but has no arms: whatever they do with an arm, its tail and face do.
//
//   node tools/make-sheets/mochi.mjs [out.png]        the sheet

import path from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS } from "../../app/src/actions.ts";
import { ART as POSES } from "./critter-poses.mjs";
import { HOLD, REST, at, closedLaptop, shellHat, shells, snooze } from "./critters.mjs";
import { SHEET_H, SHEET_W, ell, line, renderPng, sheetSvg, st, tf } from "./maple.mjs";

const INK = "#141111", WHITE = "#fdfcf8", GINGER = "#f3ae6c", SLATE = "#64808c", PINK = "#f2a9ab", RED = "#7a2f33", GOLD = "#ffd25e";
// The cat is drawn on a 400 wide board, standing at y 410, then scaled into the frame.
const S = 0.425, MID = 222, X = (x) => (x - MID) * S, Y = (y) => (y - 410) * S;
const ink = (d, w = 9) => line(d, w, INK);
const fill = (d, c) => `<path d="${d}" fill="${c}"/>`;
const flip = (body) => tf("translate(400,0) scale(-1,1)", body);
const wave = (i, cycles = 1, shift = 0) => Math.sin((i / 8) * Math.PI * 2 * cycles + shift);
let ids = 0; // clip paths need a name of their own in each frame
const clip = (d, body) => `<clipPath id="mochi${++ids}"><path d="${d}"/></clipPath><g clip-path="url(#mochi${ids})">${body}</g>`;

const HEAD = "M26,196 C22,100 98,42 200,42 C302,42 378,100 374,196 C374,270 298,300 200,300 C102,300 26,270 26,196 Z";
const BODY = "M92,262 C40,296 26,384 84,401 Q200,417 316,401 C374,384 360,296 308,262 Z";
const EAR = "M46,142 C40,96 46,48 66,38 C88,32 122,48 146,68 Z";
const EAR_IN = "M64,122 C60,94 62,70 72,62 C88,62 104,72 116,84 Z";
const CAP = "M-60,0 H460 V190 C400,206 330,186 318,156 C296,164 262,152 250,126 C226,146 184,138 170,116 C160,158 112,190 62,184 C30,184 0,200 -60,206 Z";
const FOOT = "M136,410 C132,388 146,380 164,380 C182,380 196,388 192,410 Q164,418 136,410 Z";

// ---------- tail ----------

// Each mood: where it leaves the body, its heading there and at the end (degrees, 90 is down), an
// extra turn in the last part, its length, and how early it bends.
const TAIL = {
  rest: [310, 374, 6, -122, 0, 172, 1.35],
  high: [306, 374, 0, -100, 40, 272],
  ask: [306, 374, 0, -112, 290, 330],
  low: [300, 384, 4, -4, 0, 118],
  hang: [306, 372, 18, 10, -40, 108],
  scratch: [306, 374, 0, -98, -88, 400],
  wrap: [352, 318, 78, 190, 0, 190],
};
/** Eases a number off before a limit, so the tail bends there instead of leaving the frame. */
const within = (v, soft, hard) => (v <= soft ? v : soft + (hard - soft) * (1 - Math.exp(-(v - soft) / (hard - soft))));

function tail(mood, wag) {
  let [x, y, from, to, tip, length, ease = 2.6] = TAIL[mood];
  const n = 28, pts = [[x, y]];
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n, bend = 1 - (1 - u) ** ease, end = Math.max(0, (u - 0.55) / 0.45);
    const a = ((from + (to - from) * bend + tip * end + wag * u) * Math.PI) / 180;
    x += (Math.cos(a) * length) / n;
    y += (Math.sin(a) * length) / n;
    pts.push([within(x, 388, 424), mood === "hang" ? y : within(y, 374, 386)]);
  }
  return furry(pts);
}
/** A tail along these points: orange, three slate rings, a white tip. */
function furry(pts) {
  const d = (list) => "M" + list.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" L");
  const n = pts.length - 1, ring = (u) => line(d(pts.slice(Math.round(u * n), Math.round(u * n) + 3)), 35, SLATE).replaceAll('"round"', '"butt"');
  return line(d(pts), 52, INK) + line(d(pts), 35, GINGER) + ring(0.34) + ring(0.52) + ring(0.7) + line(d(pts.slice(-3)), 35, WHITE);
}

/** What the tail does when the pose moves an arm. */
function mood(p) {
  if (p.tail) return [p.tail, p.wag ?? 0];
  const sway = 7 * wave(p.i);
  if (p.hang) return ["hang", 8 * wave(p.i, 1, -0.8)];
  if (p.rest > 0.55) return ["wrap", 0];
  for (const arm of [p.R, p.L]) {
    if (arm === "waveA") return ["high", -20];
    if (arm === "waveB") return ["high", 20];
    if (arm === "brow" || arm === "eye") return ["scratch", p.i % 2 ? 10 : -10];
    if (["up", "high", "out", "hip"].includes(arm)) return ["high", 12 * wave(p.i, 2)];
  }
  if (p.brow === "worried") return ["low", 4 * wave(p.i)];
  if (p.laptop) return ["high", 11 * wave(p.i, 2)];
  return ["rest", sway];
}

// ---------- face ----------

function eye(kind, side, p) {
  if (kind === "wink") kind = side > 0 ? "happy" : "open";
  if (kind === "peek") kind = side > 0 ? "open" : "closed";
  if (kind === "lens") kind = side > 0 ? "wide" : "open";
  const x = 200 + 88 * side, look = (body) => at(x + p.lx * 3, 204 + p.ly * 3, body);
  if (kind === "closed") return at(x, 204, ink("M-20,-2 Q0,14 20,-2"));
  if (kind === "happy") return at(x, 204, ink("M-20,7 Q0,-19 20,7"));
  if (kind === "tight") return at(x, 204, ink(side < 0 ? "M-15,-13 L13,0 L-15,13" : "M15,-13 L-13,0 L15,13", 8.5));
  if (kind === "half") return look(`<path d="M-20,3 Q0,-7 20,3 C20,26 -20,26 -20,3 Z" fill="${INK}"/>${ink("M-25,5 Q0,-9 25,5", 7)}`);
  if (kind === "shine") return look(ell(0, 0, 22, 23, INK) + ell(7, -8, 7.5, 7.5, "#fff") + ell(-7, 9, 4, 4, "#fff"));
  if (kind === "wide" || kind === "wonder") return look(ell(0, 0, 24, 25, INK) + ell(8, -9, 6.5, 6.5, "#fff"));
  if (kind !== "open") throw new Error(`unknown eyes: ${kind}`);
  return look(ell(0, 0, 20, 20, INK));
}

function brows(kind) {
  if (!kind) return "";
  const d = { soft: "M94,166 Q110,158 126,164", worried: "M86,178 Q102,177 118,165", angry: "M88,166 L124,178" }[kind];
  if (!d) throw new Error(`unknown brow: ${kind}`);
  return ink(d, 7) + flip(ink(d, 7));
}

function mouth(kind) {
  const open = (w, h) => `<path d="M${200 - w},228 Q200,235 ${200 + w},228 C${201 + w},${230 + h * 1.25} ${199 - w},${230 + h * 1.25} ${200 - w},228 Z" fill="${RED}" ${st(6, INK)}/>${ell(200, 226 + h * 0.76, w * 0.55, h * 0.16, PINK)}`;
  const l = (d) => ink(d, 6);
  const shape = {
    smile: () => l("M180,226 Q184,235 192,234 Q199,232 200,223 Q201,232 208,234 Q216,235 220,226"),
    grin: () => l("M173,224 Q178,240 190,239 Q199,237 200,224 Q201,237 210,239 Q222,240 227,224"),
    open: () => open(16, 24),
    laugh: () => open(21, 32),
    yawn: () => ell(200, 244, 17, 20, RED, st(6, INK)) + ell(200, 255, 9, 5.5, PINK),
    o: () => ell(200, 236, 8, 9, RED, st(5.5, INK)),
    small: () => l("M190,229 Q195,235 200,228 Q205,235 210,229"),
    flat: () => l("M189,232 H211"),
    pout: () => l("M187,239 Q200,227 213,239"),
    wobble: () => l("M182,236 Q188,227 194,235 Q200,242 206,235 Q212,227 218,236"),
    side: () => l("M194,233 Q208,237 217,227"),
    tongue: () => `<path d="M201,233 H215 V242 Q208,251 201,242 Z" fill="${PINK}" ${st(4.5, INK)}/>` + shape.smile(),
  };
  if (!shape[kind]) throw new Error(`unknown mouth: ${kind}`);
  return fill("M192,214 Q200,209 208,214 Q205,221 200,222 Q195,221 192,214 Z", INK) + shape[kind]();
}

function face(p) {
  const cheek = (x) => ell(x, 244, 22 + 5 * p.blush, 14 + 3 * p.blush, PINK, `opacity="${Math.min(1, 0.5 + p.blush * 0.55)}"`);
  const tear = p.tear ? `<path d="M314,${212 + p.tear * 26} q-12,19 0,25 q12,-6 0,-25 Z" fill="#8fd0ee" ${st(4.5, INK)}/>` : "";
  const rims = p.glasses ? `<g fill="#fff" fill-opacity=".25" ${st(7, SLATE)}><circle cx="112" cy="206" r="37"/><circle cx="288" cy="206" r="37"/></g>${line("M149,203 Q200,190 251,203", 7, SLATE)}` : "";
  return cheek(78) + cheek(322) + brows(p.brow) + eye(p.eyes, -1, p) + eye(p.eyes, 1, p) + mouth(p.mouth) + rims + tear;
}

/** How far the ears fold down, 0 to 1; a little below 0 is perked. */
const ears = (p) => p.ear ?? (p.brow === "worried" ? 0.9 : p.sq < 0.93 ? 0.4 : ["wide", "wonder", "shine"].includes(p.eyes) ? -0.2 : 0);

function head(p) {
  const e = ears(p), dx = p.turn * 50;
  const ear = tf(`translate(${4 * e},${12 * e}) rotate(${-30 * e},92,104)`, fill(EAR, GINGER) + fill(EAR_IN, PINK) + ink(EAR));
  const whiskers = ink("M4,204 L42,211 M4,236 L42,232", 6.5);
  const stripes = ink("M180,64 Q186,76 184,88 M206,62 Q212,76 209,92 M232,66 Q236,76 233,86", 7);
  const inside = p.back ? fill("M0,0 H400 V262 Q300,284 200,276 Q100,284 0,262 Z", GINGER) : at(dx * 0.7, 0, fill(CAP, GINGER));
  const band = p.band ? line("M-10,166 Q200,88 410,166", 34, INK) + line("M-10,166 Q200,88 410,166", 20, SLATE) : "";
  return tf(`translate(0,${p.fy / S + p.rest * 60}) rotate(${p.fr},200,290)`,
    `${ear}${flip(ear)}${fill(HEAD, WHITE)}${clip(HEAD, inside + at(dx * 0.7, 0, stripes) + band + (p.back ? "" : tf(`translate(${200 + dx},0) scale(${1 - Math.abs(p.turn) * 0.12},1) translate(-200,0)`, face(p))))}${ink(HEAD)}
    ${p.back ? "" : at(dx * 0.35, 0, whiskers + flip(whiskers))}${p.hat ? at(200, 60, tf("scale(2.1)", shellHat(0, p.hatR, INK))) : ""}`);
}

// ---------- body and the things around it ----------

function body(p) {
  const foot = (n) => {
    const turn = (p.walk ?? 0) * Math.PI * 2 + n * Math.PI;
    const lift = p.walk !== undefined ? Math.max(0, Math.sin(turn)) * 13 : 0, kick = (p.hang ? 5 : 0) + Math.max(0, n ? p.step : -p.step) * -10;
    return at((n ? 72 : 0) + (p.walk !== undefined ? -Math.cos(turn) * 9 : 0), kick - lift, fill(FOOT, WHITE) + ink(FOOT, 7.5) + ink("M157,412 V404 M171,412 V404", 5));
  };
  const mark = p.back ? "" : tf("translate(302,330) rotate(14) scale(1.7)", fill("M0,24 C-34,0 -20,-24 0,-10 C20,-24 34,0 0,24 Z", GINGER));
  return tf(`translate(0,${41 * p.rest}) scale(1,${1 - 0.1 * p.rest})`, fill(BODY, WHITE) + clip(BODY, mark) + ink(BODY) + foot(0) + foot(1));
}

const LAPTOP = at(0, 12, `<path d="M108,318 Q108,308 118,308 H282 Q292,308 292,318 L298,392 H102 Z" fill="#b7c7dc" ${st(8, INK)}/><path d="M88,392 H312 Q312,406 298,406 H102 Q88,406 88,392 Z" fill="#8c9cb5" ${st(8, INK)}/>${fill("M200,338 c-11,-11 -25,4 0,23 c25,-19 11,-34 0,-23 Z", GINGER)}`);
const star = (x, y, k) => tf(`translate(${x},${y}) scale(${k})`, `<path d="M0,-18 Q3,-3 18,0 Q3,3 0,18 Q-3,3 -18,0 Q-3,-3 0,-18 Z" fill="${GOLD}" ${st(5, INK)}/>`);
const sparkles = (k) => star(26, 56, 0.55 + 0.6 * k) + star(384, 34, 0.5 + 0.7 * k) + star(414, 96, 0.35 + 0.45 * k);
const spray = [[160, 256, 6], [240, 262, 5], [146, 286, 4], [252, 288, 6]].map(([x, y, r]) => ell(x, y, r, r, "#bfe3f3", st(3.5, INK))).join("");
const bubbles = (n) => [[356, 38, 7], [382, 14, 10], [414, -10, 14]].slice(0, n).map(([x, y, r]) => ell(x, y, r, r, "#fff", st(5.5, INK))).join("");
const bang = (y) => tf(`translate(26,${y}) rotate(-10)`, `<path d="M-9,-34 H9 L5,7 H-5 Z" fill="${GOLD}" ${st(5.5, INK)}/>${ell(0, 22, 7, 7, GOLD, st(5.5, INK))}`);

/** A magnifying glass over the right eye, held by the tail. */
function lens(p) {
  const x = 288 + p.lx * 3, y = 204 + p.glass[1] * 2, hx = x + 72, hy = y + 80, pts = [];
  for (let k = 0; k <= 20; k++) {
    const u = k / 20, v = 1 - u, mix = (a, b, c, d) => v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
    pts.push([mix(310, 398, 446, hx), mix(376, 396, 326, hy)]);
  }
  const rod = `M${x + 34},${y + 36} L${hx},${hy}`;
  return [furry(pts), line(rod, 22, INK) + line(rod, 10, GOLD) + `<circle cx="${x}" cy="${y}" r="46" fill="#dff1fb" fill-opacity=".3" ${st(19, INK)}/><circle cx="${x}" cy="${y}" r="46" fill="none" ${st(7.5, GOLD)}/>${line(`M${x - 28},${y - 14} Q${x - 20},${y - 30} ${x - 4},${y - 32}`, 6, "#fff")}`];
}

/** Draws frame i of an action, in the frame's own coordinates. */
export function drawMochi(change, i = 0) {
  const p = { ...REST, ...change, i };
  const [kind, wag] = mood(p), inFront = kind === "wrap", overHead = kind === "scratch";
  const [grip, glass] = p.glass ? lens(p) : ["", ""];
  const t = p.glass ? "" : tail(kind, kind === "high" ? Math.max(wag, -9) + 4 : wag);
  const cat = tf(`scale(${S}) translate(${-MID},-410)`, `${inFront ? "" : t}${grip}${body(p)}${inFront ? t : ""}${p.laptop && !p.closed ? LAPTOP : ""}${head(p)}${overHead ? clip("M0,0 H460 V262 H0 Z", t) : ""}${glass}
    ${p.wet ? spray : ""}${p.think ? bubbles(p.think) : ""}`);
  const sy = 1 + (p.sq - 1) * 0.75, whole = tf(`skewX(${-p.lean * 0.35}) scale(${1 + (1 - sy) * 0.35},${sy})`, cat);
  const thing = p.hold === "heart" ? tf("scale(1.15)", HOLD.heart(X(200), -33 - 20 * p.lift, INK)) : p.hold ? at(X(200) - 2, 0, tf("scale(1.25)", HOLD[p.hold](0, -13, INK))) : "";
  const around = `${p.shells ? shells(INK) : ""}${p.ball ? HOLD.ball(p.ball[0], p.ball[1], INK) : ""}${p.teaDown ? HOLD.tea(-80, -12, INK) : ""}${p.closed ? at(X(200), 0, closedLaptop(INK)) : ""}`;
  const extra = tf(`scale(${S}) translate(${-MID},-410)`, `${p.shine ? sparkles(p.shine) : ""}${p.bang === undefined ? "" : bang(p.bang)}`);
  const z = p.z === undefined ? "" : snooze(p.z, 62, -146, INK);
  return at(96, 197, at(0, -p.up - p.hang * 14, (p.hang ? tf(`rotate(${p.swing},0,-150)`, whole) : whole) + thing) + around + extra + z);
}

// ---------- what differs from the shared poses ----------

const EXTRA = {
  think: (i) => ({ tail: "ask", wag: 8 * wave(i), think: [1, 2, 3, 3, 3, 3, 2, 1][i], lean: 1 + wave(i), fr: -4 + 2 * wave(i) }),
  "fall-asleep": (i) => (i === 1 ? { ear: 0.5 } : {}),
  sleep: (i) => ({ wag: 0, ear: [0.1, 0.1, -0.35, 0.1, 0.1, 0.1, 0.2, 0.15][i] }),
  wait: (i) => ({ tail: "high", wag: [-6, -24, 22, -24, 10, 26, -20, 0][i], bang: 36 - 7 * Math.abs(wave(i, 1)) }),
  petted: (i) => ({ ear: [-0.2, 0.7, 0.9, 0.4, 0.8, 0.8, 0.2, 0][i], tail: i > 2 ? "high" : "rest", wag: 14 * wave(i, 2) }),
  success: (i) => ({ tail: "high", wag: 16 * wave(i, 2, 0.6), shine: [0.1, 0.5, 1, 0.8, 0.5, 0.9, 0.5, 0.2][i], drops: 0 }),
  tickled: (i) => ({ tail: "high", wag: i % 2 ? 24 : -24 }),
  error: (i) => ({ tail: "low", wag: 4 * wave(i), ear: 0.9 + 0.1 * wave(i, 2) }),
  walk: (i) => ({ tail: "high", wag: 12 * wave(i, 2), turn: 0.6 }),
  sneeze: (i) => ({ wet: i === 3, ear: [0.2, 0.4, 0.5, -0.3, 0.8, -0.2, 0, 0.1][i], drops: 0 }),
  morning: (i) => ({ fy: i === 4 ? 9 : 0, fr: 0, tail: i === 2 || i === 3 ? "high" : "rest", wag: 7 * wave(i) }),
  ball: (i) => (i === 1 ? { tail: "high", wag: 14 } : i === 2 ? { tail: "low", wag: -12 } : i === 4 ? { tail: "high", wag: -14 } : {}),
  "start-work": (i) => ({ tail: "high", wag: 14 * wave(i, 2) }),
  proud: (i) => ({ tail: "high", wag: 8 * wave(i, 2) }),
  phew: (i) => (i === 5 || i === 6 ? { tail: "high", wag: i === 5 ? -18 : 16 } : { tail: "low", wag: 5 * wave(i), ear: 0.5 }),
  worried: (i) => ({ tail: "low", wag: 8 * wave(i, 2), ear: 0.7 + 0.2 * wave(i) }),
  talk: (i) => ({ tail: "high", wag: 12 * wave(i, 2) }),
  celebrate: (i) => ({ tail: "high", wag: i % 2 ? 22 : -22, shine: [0.6, 0, 0, 0, 1, 0.8, 0.4, 0.9][i], drops: 0 }),
  friend: (i) => ({ tail: "high", wag: [0, -8, 8, -24, 24, -14, 22, -8][i] }),
  comfort: (i) => (i === 5 || i === 6 ? { tail: "wrap", wag: 4 * (i - 5) } : {}),
  love: (i) => ({ tail: i > 1 && i < 6 ? "high" : "rest", wag: 9 * wave(i) }),
};
export const ART = Object.fromEntries(Object.entries(POSES).map(([id, frames]) => [id, frames.map((f, i) => ({ ...f, ...EXTRA[id]?.(i) }))]));

export const mochiSheet = () => sheetSvg(ACTIONS, { art: ART, draw: drawMochi, defs: "" });

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  renderPng(mochiSheet(), SHEET_W, SHEET_H, path.resolve(process.argv[2] ?? path.join(here, "../../app/public/pets/mochi/mochi.png")));
}
