// Draws Slime, a round sky-blue blob, and Clad, a boxy coral critter. Like Maple, every frame
// comes from one model, so each looks the same in all 36 actions (app/src/actions.ts).
//
//   node tools/make-sheets/critters.mjs slime|clad [out.png]
//
// The models are here; what they do in each frame is in critter-poses.mjs.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS } from "../../app/src/actions.ts";
import { ART } from "./critter-poses.mjs";
import { SHEET_H, SHEET_W, ell, line, renderPng, sheetSvg, st, tf } from "./maple.mjs";

// A frame with nothing changed: facing the viewer, smiling.
export const REST = {
  sq: 1, rest: 0, up: 0, lean: 0, // whole body: height, lying down (0-1), off the ground, tilt
  hang: 0, swing: 0, // held from above (0-1), and the swing in degrees
  fy: 0, fr: 0, turn: 0, // the face: height, roll, looking aside (-1 to 1)
  eyes: "open", lx: 0, ly: 0, brow: "", mouth: "smile", blush: 0.6, tear: 0,
  L: "side", R: "side", step: 0, // arms and kicking legs
  lift: 0, // how far up a held thing is (0-1)
};

export const at = (x, y, body) => tf(`translate(${x},${y})`, body);
const limb = (d, fill, ink, w) => line(d, w + 6.5, ink) + line(d, w, fill);
const fade = (id, ...stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const RED = "#b5475a", PINK = "#ff9fae";
let ids = 0; // clip paths need a name of their own in each frame

// ---------- face ----------

function eye(kind, side, p, c) {
  if (kind === "wink") kind = side > 0 ? "happy" : "open";
  if (kind === "peek") kind = side > 0 ? "open" : "closed";
  if (kind === "lens") kind = side < 0 ? "wonder" : "open";
  const ink = c.ink, gap = c.gap * side;
  if (kind === "closed") return at(gap, 1, line("M-9,-2 Q0,6 9,-2", 4.2, ink));
  if (kind === "happy") return at(gap, 0, line("M-9,5 Q0,-7 9,5", 4.2, ink));
  if (kind === "tight") return at(gap, 1, line(side < 0 ? "M-7,-6 L6,0 L-7,6" : "M7,-6 L-6,0 L7,6", 4, ink));
  // A glance moves the eye a little, and its shine a little more.
  const put = (body) => at(gap + p.lx * 0.8, p.ly * 0.8, body), hx = p.lx * 0.5, hy = p.ly * 0.5;
  if (kind === "half")
    return put(`<path d="M-9.4,3 C-7,-5 7,-5 9.4,3 C9,9.6 5,11.8 0,11.8 C-5,11.8 -9,9.6 -9.4,3 Z" fill="${ink}"/>${ell(0, 7, 5.6, 3.6, c.glow, 'opacity=".85"')}${ell(-3 + hx, 2.8, 2.9, 2.5, "#fff")}${line("M-10.5,4 C-7,-5.5 7,-5.5 10.5,4", 3.4, ink)}`);
  if (kind === "wonder" || kind === "shine")
    return put(tf(`scale(${kind === "shine" ? 0.92 : 1})`, ell(0, 0, 12, 14, ink) + ell(0, 6.6, 8, 6, c.glow, 'opacity=".9"') + ell(2.6 + hx, -6 + hy, 5, 5.2, "#fff") + ell(-5 + hx, 1.6, 2.3, 2.3, "#fff") + ell(4.6, 6.4, 1.6, 1.6, "#fff", 'opacity=".9"')));
  if (kind !== "open" && kind !== "wide") throw new Error(`unknown eyes: ${kind}`);
  return put(tf(`scale(${kind === "wide" ? 1.14 : 1})`, ell(0, 0, 9.6, 11.6, ink) + ell(0, 5, 6.2, 5, c.glow, 'opacity=".85"') + ell(-3 + hx, -4.4 + hy, 3.8, 4.1, "#fff") + ell(3.4 + hx, 4.4, 1.7, 1.7, "#fff", 'opacity=".8"')));
}

function brows(kind, c) {
  const pair = (d, w = 3.2) => at(-c.gap, 0, line(d, w, c.ink)) + tf(`translate(${c.gap},0) scale(-1,1)`, line(d, w, c.ink));
  if (!kind) return "";
  if (kind === "soft") return pair("M-5,-19 Q0,-23 5,-19");
  if (kind === "worried") return pair("M-7,-15 Q0,-19 6,-21");
  if (kind === "angry") return pair("M-7,-18 L6,-15", 3.6); // determined, not cross
  throw new Error(`unknown brow: ${kind}`);
}

function mouth(kind, ink) {
  const open = (w, h) => `<path d="M${-w},12 Q0,16 ${w},12 C${w},${12 + h * 1.3} ${-w},${12 + h * 1.3} ${-w},12 Z" fill="${RED}" ${st(3, ink)}/>${ell(0, 11 + h * 0.8, w * 0.5, h * 0.17, PINK)}`;
  const l = (d) => line(d, 3.4, ink);
  switch (kind) {
    case "smile": return l("M-8,14 Q0,21 8,14");
    case "grin": return l("M-11,13 Q0,25 11,13");
    case "open": return open(8, 10);
    case "laugh": return open(10, 13);
    case "yawn": return ell(0, 20, 8, 9, RED, st(3, ink)) + ell(0, 24.5, 4.5, 2.8, PINK);
    case "o": return ell(0, 18, 3.8, 4.4, RED, st(2.8, ink));
    case "small": return l("M-5,16 Q0,19.5 5,16");
    case "flat": return l("M-5,17 L5,17");
    case "pout": return l("M-6,19 Q0,13 6,19");
    case "wobble": return l("M-8,18 Q-5,14 -2,18 Q0,21 2,18 Q5,14 8,18");
    case "side": return l("M-2,17 Q4,19 8,14");
    case "tongue": return `<path d="M1,17 Q7,16 7,21 Q4,26 1,21 Z" fill="${PINK}" ${st(2.2, ink)}/>${l("M-8,14 Q0,21 8,14")}`;
  }
  throw new Error(`unknown mouth: ${kind}`);
}

function face(p, c) {
  if (p.back) return "";
  const glasses = `<g fill="#fff" fill-opacity=".22" ${st(3, c.frame)}><circle cx="${-c.gap}" cy="1" r="16"/><circle cx="${c.gap}" cy="1" r="16"/></g>${line(`M${16 - c.gap},0 Q0,-5 ${c.gap - 16},0`, 3, c.frame)}`;
  const cheek = (x) => ell(x, 14, 8.5, 5.4, c.blush, `opacity="${p.blush}"`);
  return tf(`translate(${p.turn * 20},${c.faceY + p.fy}) rotate(${p.fr}) scale(${1 - Math.abs(p.turn) * 0.14},1)`,
    `${cheek(-43)}${cheek(43)}${brows(p.brow, c)}${eye(p.eyes, -1, p, c)}${eye(p.eyes, 1, p, c)}${mouth(p.mouth, c.ink)}
    ${p.tear ? `<path d="M-35,${6 + p.tear * 18} q-6,9 0,11 q6,-2 0,-11 Z" fill="#dff4ff" ${st(1.8, "#3f86b8")}/>` : ""}${p.glasses ? glasses : ""}`);
}

// ---------- things they hold or wear ----------

export const STAR = "M0,-9 L2.6,-3 L9,-2.6 L4,1.8 L5.6,8.2 L0,4.6 L-5.6,8.2 L-4,1.8 L-9,-2.6 L-2.6,-3 Z";
const ball = (x, y, ink) => tf(`translate(${x},${y}) rotate(${x * 4})`, `${ell(0, 0, 13, 13, "#ffd98a", st(3.4, ink))}<path d="M-11,0 Q0,-8 11,0 Q0,8 -11,0 Z" fill="#f58fa8"/>`);
const cup = (x, y, ink) => at(x, y, `<path d="M12,-5 q11,0 8,8 q-3,6 -9,4" fill="none" ${st(3.2, ink)}/><path d="M-13,-11 L13,-11 L11,9 Q0,14 -11,9 Z" fill="#fff6e6" ${st(3.2, ink)}/>${ell(0, -11, 13, 3.8, "#a8683f", st(2.6, ink))}`);
const heart = (x, y, ink) => at(x, y, `<path transform="scale(1.35)" d="M0,11 C-18,-1 -12,-14 -5,-12 Q-1,-11 0,-6 Q1,-11 5,-12 C12,-14 18,-1 0,11 Z" fill="#ff7d86" ${st(2.6, ink)}/>`);
export const HOLD = { ball, mug: cup, tea: cup, heart };

export const shells = (ink) => at(-96, -197, `<path d="M28,199 C22,179 36,170 44,180 L54,171 L63,183 L76,177 L84,187 L96,180 L108,187 L118,177 L129,183 L138,171 L148,180 C156,170 170,179 164,199 Z" fill="#fff8ea" ${st(3.6, ink)}/>${ell(58, 190, 5, 3.6, "#f3b9a6")}${ell(98, 192, 4, 3, "#a9d6c4")}${ell(140, 189, 5, 3.6, "#f6d58e")}`);
export const shellHat = (y, r, ink) => tf(`translate(0,${y}) rotate(${r})`, `<path d="M-36,8 C-34,-28 34,-28 36,8 L27,0 L17,10 L8,0 L-3,10 L-14,0 L-25,10 Z" fill="#fff8ea" ${st(3.6, ink)}/>${ell(-13, -9, 3.5, 3, "#f3b9a6")}${ell(12, -12, 4, 3, "#a9d6c4")}`);
export const closedLaptop = (ink) => `<rect x="-42" y="-11" width="84" height="12" rx="5" fill="#e9eef4" ${st(3.4, ink)}/>${line("M-36,-4 L36,-4", 2, "#a9b3c2")}`;

/** A magnifying glass around a point, held by its lower left end. */
const glass = (x, y, ink) => {
  const handle = `M${x - 15},${y + 16} L${x - 26},${y + 30}`;
  return `${line(handle, 10, ink)}${line(handle, 4.5, "#e0a84a")}<circle cx="${x}" cy="${y}" r="21" fill="#eefaff" fill-opacity=".3" ${st(8.5, ink)}/><circle cx="${x}" cy="${y}" r="21" fill="none" ${st(3.4, "#e0a84a")}/>${line(`M${x - 12},${y - 8} Q${x - 8},${y - 15} ${x - 1},${y - 16}`, 2.6, "#fff")}`;
};

/** Two letters z drifting up, one after the other. t is 0 to 1 and repeats. */
export const snooze = (t, x, y, ink) => [t, (t + 0.5) % 1].map((u) =>
  tf(`translate(${x + 20 * u},${y - 34 * u}) scale(${0.65 + 0.4 * u})`, `<g opacity="${Math.sin(u * Math.PI).toFixed(2)}">${line("M-6,-7 L6,-7 L-6,7 L6,7", 4, ink)}</g>`)).join("");

// ---------- Slime ----------

const SLIME = { ink: "#22527f", glow: "#4f9bd0", blush: "#ff9fc0", frame: "#3b3f63", gap: 26, faceY: -50, holdY: -15 };
const JELLY = "#9bdcf9";
// Where its jelly nubs reach. For any other place there is no nub: it has no paws to rest.
const NUB = { up: [78, -84], high: [66, -108], waveA: [84, -76], waveB: [78, -92], out: [88, -52] };

function slime(p) {
  const c = SLIME, ink = c.ink, t = (p.i / 8) * Math.PI * 2;
  const sy = p.sq * (1 - 0.27 * p.rest) * (1 + 0.06 * p.hang), sx = 1 + (1 - sy) * 0.46, tip = 13 * p.hang;
  const scaled = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${(x * sx).toFixed(2)},${(y * sy).toFixed(2)}`);
  const on = (x, y, body) => at(x * sx, y * sy, body); // keeps its own shape when the body is squashed
  const shape = scaled(`M0,${-112 - tip} C${46 - tip * 2.6},${-112 + tip * 0.5} 78,-76 78,-39 C78,-9 54,0 0,0 C-54,0 -78,-9 -78,-39 C-78,-76 ${-46 + tip * 2.6},${-112 + tip * 0.5} 0,${-112 - tip} Z`);
  const clip = `jelly${ids++}`;
  const nub = (place, m) => {
    const to = NUB[place];
    return to ? limb(`M${52 * m * sx},${-46 * sy} Q${66 * m},${to[1] + 22} ${to[0] * m},${to[1]}`, JELLY, ink, 15) : "";
  };
  const bud = (x, y) => ell(x, y, 8, 7, JELLY, st(3.4, ink));
  const holdY = c.holdY - 15 * p.lift;
  const held = p.hold ? HOLD[p.hold](0, holdY, ink) + bud(-17, holdY + 2) + (NUB[p.R] ? "" : bud(17, holdY + 2)) : "";
  const laptop = p.laptop ? `<path d="M-35,-28 L35,-28 L41,1 L-41,1 Z" fill="#e9eef4" ${st(3.4, ink)}/>${at(0, -13, `<path d="${STAR}" fill="#ffd970"/>`)}` : "";
  const drops = p.drops ? [[-1, 1, 5], [-0.72, 0.5, 3.4], [0.96, 0.9, 4.4], [0.7, 0.4, 3.2]].map(([x, y, r]) => ell(x * (62 + 22 * p.drops), p.up - 4 - y * 26 * p.drops, r, r, JELLY, st(2.6, ink))).join("") : "";
  return `${drops}${nub(p.L, -1)}${nub(p.R, 1)}
    <path d="${shape}" fill="url(#jelly)"/><clipPath id="${clip}"><path d="${shape}"/></clipPath>
    <g clip-path="url(#${clip})">${on(0, 6, ell(0, 0, 74 * sx, 24 * sy, "#3f8fce", 'opacity=".4"'))}<path d="${scaled("M66,-70 C76,-40 66,-14 30,-8 C58,-4 84,-14 82,-44 Z")}" fill="#e2f7ff" opacity=".55"/>
      ${p.band ? "" : on(34 - 10 * p.hang + Math.cos(t) * 1.2, -86 + 2 * p.hang + Math.sin(t) * 1.8, tf(`rotate(${Math.sin(t) * 5}) scale(1.05)`, `<path d="${STAR}" fill="#fff6c4" opacity=".9" ${st(1.6, "#ffe48a")}/>`))}
      ${on(52, -62 - Math.sin(t) * 1.5, ell(0, 0, 3.6, 3.6, "#fff", 'opacity=".5"'))}${on(-48, -18 + Math.sin(t) * 1.5, ell(0, 0, 4.4, 4.4, "#fff", 'opacity=".4"'))}${on(44, -18 - Math.cos(t) * 1.5, ell(0, 0, 3, 3, "#fff", 'opacity=".5"'))}
      ${p.band ? line(scaled("M-90,-72 Q0,-96 90,-72"), 13, ink) + line(scaled("M-90,-72 Q0,-96 90,-72"), 8, "#f58f6c") : ""}
      ${at(0, c.faceY * (sy - 1) - (p.hold ? 9 + 3 * p.lift : p.laptop ? 4 : 0), face(p, c))}</g>
    <path d="${shape}" fill="none" ${st(3.8, ink)}/>
    ${line(scaled(p.hang > 0.7 ? "M-61,-52 Q-56,-66 -42,-79" : "M-60,-58 Q-50,-86 -27,-97"), 8, "#f4fcff")}${on(-63, -43, ell(0, 0, 4, 4.8, "#f4fcff"))}
    ${p.hat ? shellHat(-104 * sy, p.hatR, ink) : ""}
    ${p.glass ? glass(p.glass[0], c.faceY * sy + p.glass[1], ink) + bud(p.glass[0] - 27, c.faceY * sy + p.glass[1] + 32) : ""}
    ${laptop}${p.closed ? closedLaptop(ink) : ""}${held}${p.z === undefined ? "" : snooze(p.z, 48, -86, ink)}`;
}

// ---------- Clad ----------

const CLAD = { ink: "#5a2a1e", glow: "#c9714f", blush: "#ff8f86", frame: "#3d4a63", gap: 25, faceY: -72, holdY: -33 };
const CORAL = "#dd7f5f";
// Where the right arm's end goes; the left arm is the mirror image.
const ARM = {
  side: [70, -58], down: [67, -44], hip: [73, -50], out: [80, -66], up: [77, -92], high: [72, -112], waveA: [82, -84], waveB: [75, -100],
  chin: [25, -38], belly: [24, -36], mouth: [14, -48], eye: [27, -66], brow: [38, -92], key: [42, -24], keyUp: [43, -30],
};

function clad(p) {
  const c = CLAD, ink = c.ink, low = 20 * p.rest, t = (p.i / 8) * Math.PI * 2; // lying down folds the legs under the body
  const s = st(3.6, ink), walking = p.walk !== undefined;
  const leg = (x, n) => {
    const turn = walking ? p.walk * Math.PI * 2 + (n % 2) * Math.PI : 0;
    const raise = walking ? Math.max(0, Math.sin(turn)) * 6 : Math.max(0, n % 2 ? p.step : -p.step) * 7 * (1 - p.hang);
    const dx = walking ? -Math.cos(turn) * 5 : 0, kick = p.hang * p.step * (n % 2 ? 9 : -9);
    return tf(`rotate(${kick},${x},-30) translate(${dx},${-raise - 5 * p.rest})`, `<path d="M${x - 8.5},-34 L${x - 8.5},-6 Q${x - 8.5},0 ${x - 2.5},0 L${x + 2.5},0 Q${x + 8.5},0 ${x + 8.5},-6 L${x + 8.5},-34 Z" fill="${CORAL}" ${s}/>`);
  };
  const holdY = c.holdY - 11 * p.lift;
  // An arm goes behind the body when it points away from it, else in front.
  const arm = (place, m) => {
    let to = ARM[place];
    if (!to) throw new Error(`unknown arm place: ${place}`);
    if (p.hold && place === "side") to = [17, holdY + 3]; // both arms around it
    if (p.glass && m < 0) to = [27 - p.glass[0], c.faceY + p.glass[1] + 32];
    const [hx, hy] = to;
    if (hx > 60) return [limb(`M${50 * m},-62 L${hx * m},${hy + (place === "side" ? Math.sin(t) * 1.5 : 0)}`, CORAL, ink, 17), ""];
    return ["", limb(`M${57 * m},-50 Q${((57 + hx) / 2 + 8) * m},${hy < -55 ? hy + 4 : hy + 11} ${hx * m},${hy}`, CORAL, ink, 14)];
  };
  const [backL, frontL] = arm(p.L, -1), [backR, frontR] = arm(p.R, 1);
  const laptop = `<path d="M-36,-34 L36,-34 L42,0 L-42,0 Z" fill="#e9eef4" ${st(3.4, ink)}/>${line("M-10,-24 L-3,-17 L-10,-10", 3.6, CORAL)}${line("M2,-10 L11,-10", 3.6, CORAL)}`;
  const body = "M-38,-114 L38,-114 Q58,-114 58,-94 L58,-42 Q58,-22 38,-22 L-38,-22 Q-58,-22 -58,-42 L-58,-94 Q-58,-114 -38,-114 Z";
  const clip = `coral${ids++}`;
  return `${[-41, -17, 17, 41].map(leg).join("")}${at(0, low, `${backL}${backR}
    <path d="${body}" fill="url(#coral)"/><clipPath id="${clip}"><path d="${body}"/></clipPath>
    <g clip-path="url(#${clip})">${p.band ? line("M-70,-104 L70,-104", 13, ink) + line("M-70,-104 L70,-104", 8, "#4fb3bf") : ""}${at(0, p.band ? 0 : p.laptop || p.hold ? -5 : 0, face(p, c))}</g>
    <path d="${body}" fill="none" ${s}/>
    ${p.band ? "" : line("M-46,-88 Q-45,-102 -32,-103", 6, "#ffd9c4") + ell(-47, -77, 2.8, 3.4, "#ffd9c4")}
    ${p.hat ? shellHat(-112, p.hatR, ink) : ""}`)}
    ${p.laptop ? laptop : ""}${p.closed ? closedLaptop(ink) : ""}${p.hold ? HOLD[p.hold](0, holdY, ink) : ""}${p.glass ? glass(p.glass[0], c.faceY + p.glass[1], ink) : ""}
    ${at(0, low, frontL + frontR)}${p.z === undefined ? "" : snooze(p.z, 48, -104, ink)}`;
}

// ---------- whole frames ----------

/** Draws frame i of an action. sheetSvg in maple.mjs lays out the sheet. */
const frames = (who, ink, scales) => (change, i = 0) => {
  const p = { ...REST, ...change, i };
  // Slime's own shape handles squashing; a box is scaled whole, and a little less.
  const sy = scales ? 1 + (p.sq - 1) * 0.8 : 1, sx = 1 + (1 - sy) * 0.5;
  const whole = tf(`skewX(${-p.lean}) scale(${sx},${sy})`, who(p));
  const around = `${p.shells ? shells(ink) : ""}${p.ball ? ball(...p.ball, ink) : ""}${p.teaDown ? cup(-76, -12, ink) : ""}`;
  return at(96, 197, at(0, -p.up - p.hang * 14, p.hang ? tf(`rotate(${p.swing},0,-112)`, whole) : whole) + around);
};

export const CRITTERS = {
  slime: { draw: frames(slime, SLIME.ink, false), defs: fade("jelly", [0, "#c9f1ff"], [0.5, "#8fd6f8"], [1, "#62b4ec"]) },
  clad: { draw: frames(clad, CLAD.ink, true), defs: fade("coral", [0, "#f2a081"], [1, "#d97757"]) },
};

export const critterSheet = (name) => sheetSvg(ACTIONS, { art: ART, ...CRITTERS[name] });

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const name = process.argv[2];
  if (!CRITTERS[name]) throw new Error(`which one? ${Object.keys(CRITTERS).join(" or ")}`);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const out = path.resolve(process.argv[3] ?? path.join(here, `../../app/public/pets/${name}/${name}.png`));
  renderPng(critterSheet(name), SHEET_W, SHEET_H, out);
  console.log(`wrote ${out}`);
}
