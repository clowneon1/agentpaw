// What the ten gallery avatars (gallery.mjs) are drawn with: shaded shapes, faces, arms and props.
// They live on a board 400 wide with the feet at y 404; `frame` puts that board into a sheet frame.

import { HOLD, shellHat, shells, snooze } from "./critters.mjs";
import { makeProps } from "./props.mjs";

let ids = 0; // gradients and clip paths need a name of their own
let INK = "#222", SHADE = "#3a1466";
/** Sets the outline and shadow colours of the character drawn next. */
export const inks = (ink, shade) => { INK = ink; SHADE = shade; };
export const wave = (i, cycles = 1, shift = 0) => Math.sin((i / 8) * Math.PI * 2 * cycles + shift);

// ---------- shapes ----------

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
export const dark = (c, t = 0.26) => mix(c, SHADE, t);
export const light = (c, t = 0.5) => mix(c, "#fffbe6", t);
export const L = (d, w = 5, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const F = (d, c = INK, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
export const el = (x, y, rx, ry = rx) => `M${x - rx},${y} A${rx},${ry} 0 1 1 ${x + rx},${y} A${rx},${ry} 0 1 1 ${x - rx},${y}Z`;
export const T = (t, body) => `<g transform="${t}">${body}</g>`;
export const at = (x, y, body) => T(`translate(${x},${y})`, body);
export const mirror = (body) => T("translate(400,0) scale(-1,1)", body);
export const both = (body) => body + mirror(body);
export const clip = (d, body) => { const id = `gc${++ids}`; return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${body}</g>`; };
/** A fade as [its definition, the fill that uses it]. */
export const fade = (a, b, { x = 0, from = 0 } = {}) => { const id = `gf${++ids}`; return [`<linearGradient id="${id}" x1="0" y1="0" x2="${x}" y2="1"><stop offset="${from}" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`, `url(#${id})`]; };
export const glow = (x, y, r, c, o = 0.8) => { const id = `gg${++ids}`; return `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`; };
/** Everything outside a shape after moving it: a crescent of shadow or light along one side. */
export const outside = (d, dx, dy, c, o = 1) => `<path transform="translate(${dx},${dy})" fill-rule="evenodd" d="M-300,-300H700V700H-300Z ${d}" fill="${c}" opacity="${o}"/>`;
/** A shaded shape with an outline. k: depth of its shadow, w: its outline, inside: drawn on it. */
export function S(d, c, { k = 12, w = 8, inside = "", to = mix(c, SHADE, 0.06), top = 5 } = {}) {
  const [def, paint] = fade(c, to);
  return def + F(d, paint) + clip(d, outside(d, -k, -k * 0.8, dark(to), 0.9) + (top ? outside(d, top, top, light(c), 0.95) : "") + inside) + (w ? L(d, w) : "");
}
export const limb = (d, c, w = 24) => L(d, w + 15) + L(d, w, dark(c)) + at(-2.5, -2.5, L(d, w * 0.68, c));
export const shine = (d, o = 0.85) => F(d, "#fff", o);
export const star = (x, y, k, c) => { const d = "M0,-18 Q3,-3 18,0 Q3,3 0,18 Q-3,3 -18,0 Q-3,-3 0,-18Z"; return T(`translate(${x},${y}) scale(${k})`, L(d, 9) + F(d, c)); };
/** Small signs, written with lines so they need no font. Each letter is 20 x 28. */
const LETTERS = {
  n: "M0,28 V10 M0,16 Q8,6 17,12 V28", o: "M8,10 Q18,10 18,19 Q18,28 8,28 Q-1,28 -1,19 Q-1,10 8,10Z", k: "M0,0 V28 M15,10 L1,20 L16,28",
  N: "M0,28 V0 L17,28 V0", O: "M9,0 Q19,0 19,14 Q19,28 9,28 Q-1,28 -1,14 Q-1,0 9,0Z", K: "M0,0 V28 M17,0 L1,16 L18,28", "!": "M7,0 V17 M7,27 V28",
  "?": "M0,6 Q2,0 9,0 Q17,1 16,8 Q15,13 8,16 V19 M8,27 V28", "{": "M14,0 Q7,0 7,7 Q7,14 1,14 Q7,14 7,21 Q7,28 14,28", "}": "M3,0 Q10,0 10,7 Q10,14 16,14 Q10,14 10,21 Q10,28 3,28",
  "/": "M14,0 L2,28", ">": "M2,4 L16,14 L2,24", 4: "M13,28 V0 L0,19 H18", 0: "M9,0 Q18,0 18,14 Q18,28 9,28 Q0,28 0,14 Q0,0 9,0Z",
};
export const write = (text, c = INK, k = 1, w = 6) => [...text].map((ch, i) => T(`translate(${(i - text.length / 2) * 26 * k + 4 * k},${-14 * k}) scale(${k})`, L(LETTERS[ch], w / k, c))).join("");

// ---------- faces ----------

/** One glossy eye. side is -1 or 1, r its size, c the glow low in the eye. */
export function eye(kind, side, x, y, r, c, p) {
  if (kind === "wink") kind = side > 0 ? "happy" : "open";
  if (kind === "peer") kind = side > 0 ? "open" : "half";
  if (kind === "peek") kind = side > 0 ? "open" : "closed";
  if (kind === "lens") kind = side > 0 ? "wide" : "open";
  if (kind === "closed") return L(`M${x - r},${y - 2} Q${x},${y + r * 0.9} ${x + r},${y - 2}`, 7);
  if (kind === "happy") return L(`M${x - r * 1.1},${y + 6} Q${x},${y - r * 1.35} ${x + r * 1.1},${y + 6}`, 8);
  if (kind === "tight") return L(`M${x + side * r},${y - r * 0.8} L${x - side * r * 0.8},${y} L${x + side * r},${y + r * 0.8}`, 8);
  const ex = x + p.lx * r * 0.13, ey = y + p.ly * r * 0.13;
  if (kind === "half")
    return clip(`M${x - 60},${ey - r * 0.2} H${x + 60} V${y + 60} H${x - 60}Z`, F(el(ex, ey, r, r * 1.18)) + clip(el(ex, ey, r * 0.82, r), F(el(ex, ey + r * 1.05, r * 0.8, r * 0.6), c, 0.95)) + F(el(ex + r * 0.38, ey + r * 0.2, r * 0.24), "#fff"))
      + L(`M${x - r * 1.35},${ey - r * 0.1} Q${x},${ey - r * 0.5} ${x + r * 1.35},${ey - r * 0.1}`, 7);
  const k = { open: 1, shine: 1.1, wide: 1.16, wonder: 1.12 }[kind];
  if (!k) throw new Error(`unknown eyes: ${kind}`);
  const q = r * k, twinkle = kind === "shine" ? F(el(ex + q * 0.45, ey + q * 0.45, q * 0.2), "#fff") : "";
  return F(el(ex, ey, q, q * 1.18)) + clip(el(ex, ey, q, q * 1.18), F(el(ex, ey + q * 1.05, q * 0.86, q * 0.8), c, 0.95) + F(el(ex, ey + q * 0.1, q * 0.62, q * 0.75)))
    + F(el(ex + q * 0.32, ey - q * 0.45, q * 0.36, q * 0.4), "#fff") + F(el(ex - q * 0.38, ey + q * 0.42, q * 0.17), "#fff") + twinkle;
}
export function brows(kind, gap, y, r, w = 6) {
  if (!kind) return "";
  if (kind === "peer") return L(`M${200 + gap - r * 0.9},${y - r * 2} Q${200 + gap + r * 0.1},${y - r * 2.75} ${200 + gap + r * 1.1},${y - r * 1.9}`, w + 1);
  const x = 200 - gap, d = { soft: [-0.7, -1.75, 0, -2.1, 0.7, -1.75], worried: [-1.25, -1.45, -0.2, -1.85, 0.7, -2.05], angry: [-1.2, -1.95, -0.2, -1.6, 0.9, -1.3] }[kind];
  if (!d) throw new Error(`unknown brow: ${kind}`);
  const [a, b, e, f, g, h] = d.map((v) => v * r);
  return both(L(`M${x + a},${y + b} Q${x + e},${y + f} ${x + g},${y + h}`, kind === "angry" ? w + 3 : w));
}
export const cheeks = (gap, y, c, k = 0.6) => both(at(200 - gap, y, T(`scale(${0.9 + 0.2 * k})`, F(el(0, 0, 19, 11), c, 0.45 + 0.5 * k) + L("M-7,4 l4,-8 M3,4 l4,-8", 3, mix(c, "#a01040", 0.35)))));
/** An open mouth, w and h from its middle at the top. */
export function gape(x, y, w, h, fangs) {
  const d = `M${x - w},${y} Q${x},${y + 7} ${x + w},${y} C${x + w + 1},${y + h * 1.3} ${x - w - 1},${y + h * 1.3} ${x - w},${y}Z`;
  const teeth = fangs ? F(`M${x - w + 4},${y - 2} h13 l-6,14z M${x + w - 4},${y - 2} h-13 l6,14z`, "#fff") : "";
  return F(d, "#7a1f36") + clip(d, F(el(x, y + h * 1.02, w * 0.7, h * 0.36), "#ff8a98") + teeth) + L(d, 6);
}
export const grit = (x, y, w = 36) => S(`M${x - w},${y} Q${x},${y - 18} ${x + w},${y} L${x + w - 4},${y + 22} Q${x},${y + 12} ${x - w + 4},${y + 22}Z`, "#ffffff", { k: 0, w: 6, top: 0, inside: L([-0.5, 0, 0.5].map((t) => `M${x + t * w},${y - 14} V${y + 24}`).join(" ") + ` M${x - w},${y + 9} Q${x},${y - 3} ${x + w},${y + 9}`, 3.5) });
/** smile: how this character smiles at rest, as a mouth kind. */
export function mouth(kind, x, y, { smile = "smile", fangs = false } = {}) {
  if (kind === "smile") kind = smile;
  switch (kind) {
    case "smile": return L(`M${x - 13},${y} Q${x},${y + 13} ${x + 13},${y}`, 6);
    case "cat": return L(`M${x - 17},${y} Q${x - 9},${y + 11} ${x},${y} Q${x + 9},${y + 11} ${x + 17},${y}`, 6);
    case "wide": return L(`M${x - 30},${y - 4} Q${x},${y + 20} ${x + 30},${y - 4}`, 6);
    case "grin": return L(`M${x - 26},${y - 4} Q${x},${y + 24} ${x + 26},${y - 4}`, 7);
    case "open": return gape(x, y - 5, 19, 20, fangs);
    case "laugh": return gape(x, y - 8, 27, 30, fangs);
    case "yawn": return F(el(x, y + 6, 17, 21), "#7a1f36") + F(el(x, y + 17, 10, 7), "#ff8a98") + L(el(x, y + 6, 17, 21), 6);
    case "o": return F(el(x, y + 3, 8, 9), "#7a1f36") + L(el(x, y + 3, 8, 9), 6);
    case "small": return L(`M${x - 8},${y + 2} Q${x},${y + 8} ${x + 8},${y + 2}`, 6);
    case "flat": return L(`M${x - 11},${y + 3} H${x + 11}`, 6);
    case "pout": return L(`M${x - 14},${y + 9} Q${x},${y - 5} ${x + 14},${y + 9}`, 6);
    case "wobble": return L(`M${x - 19},${y + 6} q8,-11 14,-1 q7,9 14,-1 q5,-6 10,1`, 6);
    case "side": return L(`M${x - 8},${y + 6} Q${x + 8},${y + 10} ${x + 18},${y - 4}`, 6);
    case "tongue": return S(`M${x + 1},${y + 5} h15 v8 q-7,10 -15,0Z`, "#ff8a98", { k: 2, w: 5, top: 0 }) + L(`M${x - 15},${y} Q${x},${y + 14} ${x + 16},${y}`, 6);
    case "grit": return grit(x, y);
  }
  throw new Error(`unknown mouth: ${kind}`);
}
export const tear = (x, y) => S(`M${x},${y} q-13,20 0,26 q13,-6 0,-26Z`, "#8fd8f5", { k: 3, w: 5, top: 2 });
/** Moves a face aside and narrows it a little when the head turns. */
export const turned = (p, body, far = 24) => T(`translate(${200 + p.turn * far},0) scale(${1 - Math.abs(p.turn) * 0.13},1) translate(-200,0)`, body);
/** A whole face. f: gap, y and r of the eyes, their glow, mouthY, cheek [gap, y, colour]. */
export function face(p, f) {
  if (p.back) return "";
  const glasses = p.glasses ? both(F(el(200 - f.gap, f.y, f.r * 1.75), "#fff", 0.2) + L(el(200 - f.gap, f.y, f.r * 1.75), 7)) + L(`M${200 - f.gap + f.r * 1.75},${f.y - 3} Q200,${f.y - 13} ${200 + f.gap - f.r * 1.75},${f.y - 3}`, 7) : "";
  return turned(p, cheeks(...f.cheek, p.blush) + eye(p.eyes, -1, 200 - f.gap, f.y, f.r, f.glow, p) + eye(p.eyes, 1, 200 + f.gap, f.y, f.r, f.glow, p)
    + brows(p.brow, f.gap, f.y, f.r) + mouth(p.mouth, 200, f.mouthY, f) + glasses + (p.tear ? tear(200 + f.gap + f.r * 0.7, f.y + f.r * 0.6 + p.tear * 24) : ""));
}

// ---------- arms ----------

// Where the left hand goes; the right one is the mirror image.
const PLACES = {
  side: [100, 352], down: [106, 362], hip: [120, 346], out: [58, 288], up: [78, 246], high: [60, 208], waveA: [46, 256], waveB: [64, 222],
  chin: [160, 284], belly: [164, 338], mouth: [180, 262], eye: [136, 206], brow: [122, 156], cheek: [110, 270], key: [114, 314], keyUp: [118, 303], paw: [146, 394],
};
const FRONT = ["chin", "belly", "mouth", "eye", "brow", "cheek", "key", "keyUp", "paw"];
/** Both arms as [behind the body, in front of it]. a: from (shoulder), w, c (colour), places,
    hand (its colour, or none), draw (another way to draw the arm). */
export function arms(p, a) {
  const places = { ...PLACES, ...a.places }, sleeve = a.draw ?? ((d) => limb(d, a.c, a.w)), [sx, sy] = a.from;
  const fist = (x, y, c = a.hand ?? a.c) => S(el(x, y, a.fist ?? 18, (a.fist ?? 18) * 0.92), c, { k: 5, w: 7 }) + (a.claw?.(x, y + 8) ?? "");
  const one = (side) => {
    let kind = side < 0 ? p.L : p.R; if (kind === "none") return ["", ""]; let [x, y] = places[kind] ?? (a.own?.[kind] ? [0, 0] : []);
    if (x === undefined) throw new Error(`unknown arm place: ${kind}`);
    if (p.rest > 0.3 && a.lies !== false) [kind, [x, y]] = ["paw", places.paw];
    if (p.closed && kind.startsWith("key")) [kind, [x, y]] = ["belly", places.belly];
    if (p.hold && kind === "side") [kind, x, y] = ["belly", 166, a.holdY - p.lift * a.liftBy + 6];
    if (p.glass && side > 0) [kind, x, y] = ["mouth", 400 - (a.glass[0] + 66), a.glass[1] + 92];
    const put = (body) => (side < 0 ? body : mirror(body));
    if (kind === "paw") return ["", put(fist(x, y))];
    if (kind.startsWith("key")) return [a.stub === false ? "" : put(sleeve(`M${sx + 4},${sy} Q${sx - 48},${sy - 6} ${sx - 38},${sy + 20}`)), put(fist(x, y))];
    const own = a.own?.[kind];
    if (own) return own(p, put, fist);
    if (FRONT.includes(kind)) return ["", put(sleeve(`M${sx},${sy} Q${(sx + x) / 2 - 22},${Math.max(sy, y) + 12} ${x},${y}`) + fist(x, y))];
    const sway = kind === "side" ? 3 * wave(p.i) : 0;
    return [put(sleeve(`M${sx},${sy} Q${y < sy ? x + 8 : x - 6},${y < sy ? sy - 6 : (sy + y) / 2 - 6} ${x},${y + sway}`) + (a.hand ? fist(x, y + sway) : "")), ""];
  };
  const [lb, lf] = one(-1), [rb, rf] = one(1);
  return [lb + rb, lf + rf];
}

// ---------- props ----------

function laptop(c, mark, icon) {
  return S("M116,316 Q116,306 127,306 H273 Q284,306 284,316 L290,392 H110Z", c, { k: 7, inside: F("M128,306 H176 L150,392 H112Z", "#fff", 0.16) + glow(200, 350, 44, mark, 0.55) }) + F(icon, mark)
    + S("M94,391 H306 Q306,407 291,407 H109 Q94,407 94,391Z", mix(c, "#ffffff", 0.12), { k: 4, w: 7, top: 3 });
}
export const ICON = {
  star: "M200,336 l9,15 l17,3 l-12,12 l3,17 l-17,-8 l-17,8 l3,-17 l-12,-12 l17,-3z",
  heart: "M200,376 c-34,-22 -20,-44 0,-28 c20,-16 34,6 0,28z",
  prompt: "M174,334 l22,16 l-22,16 v-10 l10,-6 l-10,-6z M204,360 h28 v8 h-28z",
  talk: "M182,336 h36 q8,0 8,8 v14 q0,8 -8,8 h-14 l-12,12 v-12 h-10 q-8,0 -8,-8 v-14 q0,-8 8,-8z",
  flame: "M200,328 c18,18 24,28 18,40 c-6,14 -32,14 -38,0 c-3,-10 4,-14 8,-20 c4,6 8,6 8,2 c2,-8 0,-12 4,-22z",
  sound: "M176,344 h8 v18 h-8z M190,334 h8 v38 h-8z M204,346 h8 v14 h-8z M218,338 h8 v30 h-8z",
};
export const holding = (p, y) => (p.hold ? at(200, y, T("scale(2.3)", HOLD[p.hold](0, 0, INK))) : "");
/** The laptop on the ground in front of them: open, shut, or not there. */
export const computer = (p, c, mark, icon) => (p.laptop ? laptop(c, mark, icon) : p.closed ? S("M94,391 V384 Q94,376 104,376 H296 Q306,376 306,384 V391 Q306,407 291,407 H109 Q94,407 94,391Z", c, { k: 4, w: 7, top: 3, inside: L("M94,391 H306", 5) }) : "");
export const hat = (p, y, k = 2.2) => (p.hat ? at(200, y, T(`scale(${k})`, shellHat(0, p.hatR, INK))) : "");
/** A headband, cut to the shape of the head. */
export const band = (p, head, y, c) => (p.band ? clip(head, L(`M40,${y + 14} Q200,${y - 22} 360,${y + 14}`, 38) + L(`M40,${y + 14} Q200,${y - 22} 360,${y + 14}`, 23, c)) : "");
export function magnifier(p, x, y) {
  if (!p.glass) return "";
  x += p.glass[0];
  y += p.glass[1];
  const rod = `M${x + 33},${y + 35} L${x + 66},${y + 88}`;
  return L(rod, 22) + L(rod, 10, "#ffc84a") + F(el(x, y, 46), "#dff1fb", 0.3) + L(el(x, y, 46), 19) + L(el(x, y, 46), 7.5, "#ffc84a") + L(`M${x - 28},${y - 14} Q${x - 20},${y - 30} ${x - 4},${y - 32}`, 6, "#fff");
}

// ---------- a whole frame ----------

let drawn = [];
const gather = (f) => { const before = drawn; drawn = []; f(); const all = drawn.join(""); drawn = before; return all; };
const pen = {
  s: (d, c, w = 6) => drawn.push(w < 0.1 ? F(d, c) : S(d, c, { k: 5, w, top: 3 })), l: (d, c, w = 5) => drawn.push(L(d, w, c)), flat: (d, c, o) => drawn.push(F(d, c, o)),
  at: (x, y, r, k, f) => drawn.push(T(`translate(${x},${y}) rotate(${r}) scale(${k})`, gather(f))),
};
const PROPS = makeProps(pen);
/** The small things a scene (scenes.mjs) puts around somebody. */
const things = (list, ink) => { pen.ink = ink; return gather(() => PROPS.put(list)); };

const SIZE = 0.435; // of the board, in a frame
/** Turns a character into the draw function that sheetSvg in maple.mjs wants. */
export const frame = ({ ink, shade, draw, fx = "#ffd25e", fxShape, z = [58, -138], size = SIZE }) => (pose, i = 0) => {
  const p = { ...pose, i };
  inks(ink, shade);
  const sy = 1 + (p.sq - 1) * 0.75, k = p.drops ?? 0;
  const spark = fxShape ?? star;
  const drops = !k ? "" : p.spray ? [[158, 262, 7], [242, 268, 6], [140, 292, 5], [256, 294, 7]].map(([x, y, r]) => F(el(x, y, r), "#bfe3f3") + L(el(x, y, r), 4)).join("")
    : spark(26 - 26 * k, 130 - 90 * k, 0.6 + 0.7 * k, fx) + spark(376 + 24 * k, 110 - 90 * k, 0.7 + 0.7 * k, fx) + spark(338 + 14 * k, 30 - 40 * k, 0.4 + 0.4 * k, fx);
  const whole = T(`skewX(${-p.lean * 0.4}) scale(${1 + (1 - sy) * 0.4},${sy}) scale(${size}) translate(-200,-406)`, draw(p) + things(p.on, ink) + drops);
  const around = (p.shells ? shells(INK) : "") + (p.ball ? HOLD.ball(p.ball[0], p.ball[1], INK) : "") + (p.teaDown ? HOLD.tea(-78, -12, INK) : "");
  const still = (list) => (list?.length ? T(`scale(${size}) translate(-200,-406)`, things(list, ink)) : "");
  return at(96, 197, still(p.behind) + at(0, -p.up - p.hang * 13, p.hang ? T(`rotate(${p.swing},0,-150)`, whole) : whole) + still(p.front) + around + (p.z === undefined ? "" : snooze(p.z, ...z, INK)));
};
