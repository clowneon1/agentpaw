// Draws the ten avatars made for the avatar gallery (agentpaw-avatars). They share the poses of
// Slime and Clad; each has its own body, face, props and way of reacting.
//
//   node tools/make-sheets/gallery.mjs quackers|yuzu|lotl|wisp|ember|glitch|tapi|spike|zero|hana out.png

import path from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS } from "../../app/src/actions.ts";
import { ART as POSES } from "./critter-poses.mjs";
import { REST } from "./critters.mjs";
import {
  F, ICON, L, S, T, arms, at, band, both, brows, cheeks, clip, computer, dark, el, eye, face, fade, frame, gape, glow, grit, hat, holding,
  light, limb, magnifier, mirror, mouth, outside, shine, star, tear, turned, wave, write,
} from "./gallery-kit.mjs";
import { firstScene } from "./scenes.mjs";
import { SHEET_H, SHEET_W, renderPng, sheetSvg } from "./maple.mjs";

/** Moves a foot: n is 0 (left) or 1. */
function foot(p, n, body) {
  const walking = p.walk !== undefined, turn = (p.walk ?? 0) * Math.PI * 2 + n * Math.PI;
  const lift = walking ? Math.max(0, Math.sin(turn)) * 14 : Math.max(0, n ? p.step : -p.step) * 12;
  return at(walking ? -Math.cos(turn) * 9 : 0, (p.hang ? 7 : 0) - lift, n ? mirror(body) : body);
}
/** Someone with a head, a small body and two feet. Lying down lowers the head onto the ground. */
function standing(p, { arm, behind = "", body, shoe, head, low = 96, overBody = false, legsBehind = false, props = "", after = "" }) {
  const [back, front] = arms(p, arm), flat = 0.5 * p.rest;
  const torso = T(`translate(0,${404 * flat}) scale(1,${1 - flat})`, body);
  const feet = p.laptop || p.closed || p.rest > 0.3 ? "" : foot(p, 0, shoe) + foot(p, 1, shoe);
  return behind + (overBody ? "" : back) + (legsBehind ? feet + torso : torso + feet) + (overBody ? back : "")
    + T(`translate(0,${p.fy * 2 + low * p.rest}) rotate(${p.fr},200,290)`, head) + props + holding(p, arm.holdY - arm.liftBy * p.lift) + front + after;
}

// ---------- Quackers: the listening rubber duck ----------

function quackers(p) {
  const Y = "#ffd12e", O = "#ff7e29", WING = "#ffc31c";
  const walking = p.walk !== undefined, hop = walking || p.hang ? 10 : 0;
  const body = "M58,312 C56,246 118,214 200,214 C282,214 344,246 342,312 C340,374 296,404 200,404 C104,404 60,374 58,312Z";
  const lines = p.cross ? "M-18,-12 L18,20 M18,-12 L-18,20" : "M-20,-12 H18 M-20,3 H20 M-20,18 H6";
  const pad = (x, y, r) => T(`translate(${x},${y}) rotate(${r})`, S("M-34,-42 H34 V44 H-34Z", "#fffaf0", { k: 5, w: 6 }) + F("M-34,-42 H34 V-28 H-34Z", "#e2574c") + L("M-34,-42 H34 V44 H-34Z", 6) + L("M-20,-42 V-50 M0,-42 V-50 M20,-42 V-50") + L(lines, 5, "#8a7f76"));
  const pen = 5 * wave(p.i, 2), rest = "M66,304 C60,350 92,372 130,352 C146,344 140,328 126,328 C112,322 84,318 66,304Z";
  const wing = (d) => S(d, WING, { k: 9 });
  const [back, front] = arms(p, {
    from: [106, 300], w: 32, c: WING, fist: 21, stub: false, holdY: 322, liftBy: 96, glass: [250, 136], lies: false,
    places: { up: [26, 222], high: [22, 176], waveA: [8, 240], waveB: [24, 196], out: [18, 282], belly: [160, 330], chin: [152, 236], cheek: [112, 232], eye: [150, 150], brow: [138, 98], mouth: [168, 218], key: [112, 312], keyUp: [116, 300], down: [84, 356] },
    own: {
      side: (q, put, f) => ["", p.notes ? (put("x") === "x" ? pad(142, 322, -8) + wing(rest) : T(`translate(${190 + pen * 0.6},${326 + pen}) rotate(48)`, S("M-6,-40 H6 V8 L0,20 L-6,8Z", "#5bb7e8", { k: 3, w: 5, top: 2 })) + wing("M304,298 C300,340 246,354 206,338 C190,326 204,310 230,314 C256,312 282,306 304,298Z")) : put(wing("M76,284 C64,330 96,362 142,350 C152,342 146,330 136,326 C114,318 92,304 76,284Z"))],
      down: (q, put) => ["", put(wing("M76,288 C60,332 78,372 112,376 C124,370 120,356 114,348 C98,334 86,312 76,288Z"))],
      hip: (q, put) => ["", put(wing("M72,276 C34,300 44,346 104,350 C116,344 114,332 104,328 C84,322 80,300 72,276Z"))],
    },
  });
  // The beak opens for anything louder than a smile.
  const loud = { open: 20, laugh: 32, yawn: 36, o: 13 }[p.mouth], bend = { pout: -9, wobble: -7, flat: 0, small: 4, side: 3, grin: 15 }[p.mouth] ?? 8;
  const beak = loud ? S("M148,178 C162,154 238,154 252,178 C264,200 236,198 200,192 C164,198 136,200 148,178Z", O, { k: 7, w: 7 }) + gape(200, 193, loud > 14 ? 34 : 20, loud)
    : S("M144,182 C158,156 242,156 256,182 C270,210 236,216 200,214 C164,216 130,210 144,182Z", O, { k: 8, w: 7, inside: L(`M140,${194 - bend / 2} Q200,${194 + bend} 260,${194 - bend / 2}`) }) + L("M172,171 Q184,165 198,165", 6, "#ffd9b0");
  const lens = (x) => F(el(x, 136, 34), "#fff", 0.13) + L(el(x, 136, 34), 6) + L(`M${x - 18},122 q6,-10 16,-10`, 5, "#fff");
  const look = p.back ? "" : turned(p, cheeks(82, 187, "#ff8f45", p.blush * 0.6) + eye(p.eyes, -1, 150, 136, 17, "#c07a30", p) + eye(p.eyes, 1, 250, 136, 17, "#c07a30", p)
    + lens(150) + lens(250) + L("M184,130 Q200,120 216,130", 6) + (p.doubt ? L("M226,86 Q250,70 274,88 M124,98 L168,100", 7) : at(0, -14, brows(p.brow, 50, 136, 17))) + beak + (p.tear ? tear(272, 150 + p.tear * 24) : ""), 30);
  const h = el(200, 142, 106, 101);
  const head = (p.hat ? "" : S("M182,54 C164,28 180,8 206,12 C198,22 202,30 210,30 C220,24 232,30 230,38 C218,38 214,46 214,54Z", Y, { k: 6 })) + S(h, Y, { k: 16 }) + shine("M112,112 C122,78 148,58 178,54 C154,72 138,94 130,124 C124,136 108,128 112,112Z", 0.9)
    + band(p, h, 80, "#5bb7e8") + look + hat(p, 52);
  const web = S("M130,416 C128,396 172,392 178,416Z", O, { k: 4, w: 7 });
  const torso = S(body, Y, { k: 20, inside: F(el(200, 366, 78, 56), "#ffe27a", 0.8) + shine("M84,280 C94,254 118,240 142,236 C120,252 106,268 102,290 C98,300 80,300 84,280Z", 0.7) + both(L("M82,300 C78,336 96,360 122,364 M84,326 q14,16 30,18", 5, dark(Y, 0.35))) });
  return back + at(0, -hop, "" + torso
    + (p.laptop ? "" : both(S("M126,408 C124,384 184,384 182,408Z", O, { k: 4, w: 7 }))) + T(`translate(0,${p.fy * 2 + 40 * p.rest}) rotate(${p.fr},200,230)`, head)) + magnifier(p, 250, 136)
    + computer(p, "#e9604f", "#fff5dc", ICON.talk) + holding(p, 322 - 96 * p.lift) + front + (p.toss ? pad(38 - 6 * p.toss, 150 - 44 * p.toss, -20 * p.toss) : "");
}

// ---------- Yuzu: a capybara who never leaves the hot tub ----------

function yuzu(p) {
  const B = "#bd8351", W = "#e0a566", sink = 74 * p.rest;
  const skull = "M88,190 C86,110 112,62 200,62 C288,62 314,110 312,190 L314,238 C314,288 262,306 200,306 C138,306 86,288 86,238Z";
  const muzzle = "M124,206 C124,160 156,146 200,146 C244,146 276,160 276,206 V246 C276,282 244,292 200,292 C156,292 124,282 124,246Z";
  const kind = { open: "closed", wonder: "half", wide: "open", shine: "open", tight: "closed" }[p.eyes] ?? p.eyes;
  const say = { laugh: "open", grin: "cat", smile: "cat" }[p.mouth] ?? p.mouth;
  const fruit = at(200, 38 - (p.toss ?? 0), T(`rotate(${p.fr * 2 + (p.toss ?? 0) * 0.8})`, S(el(0, 0, 33, 28), "#ffbe2a", { k: 7, w: 7, inside: [[-10, 6], [4, 12], [12, 0], [-2, -4]].map(([x, y]) => F(el(x, y, 2.4), "#e08a10")).join("") }) + shine(el(-13, -11, 8, 5)) + S("M2,-26 C10,-52 42,-50 48,-40 C38,-24 18,-20 2,-26Z", "#69b04c", { k: 4, w: 6, inside: L("M6,-28 Q24,-40 42,-40", 3, "#3f7d33") })));
  const nose = S("M150,178 C150,154 250,154 250,178 C250,204 224,212 200,212 C176,212 150,204 150,178Z", "#4a2a22", { k: 5, w: 6, top: 0 }) + F(el(180, 180, 8, 10), "#1f0f0c") + F(el(220, 180, 8, 10), "#1f0f0c") + shine("M172,164 Q200,157 222,163 Q200,166 176,170Z", 0.5) + L("M200,212 V230", 6);
  const spot = kind === "half" ? 76 : 78;
  const look = p.back ? "" : turned(p, F(muzzle, "#e3bd90") + clip(muzzle, outside(muzzle, -12, -10, "#c4916a", 0.8)) + cheeks(87, 190, "#f08a72", p.blush) + nose + mouth(say, 200, 234) + eye(kind, -1, 200 - spot, 142, 15, "#a86b3c", p) + eye(kind, 1, 200 + spot, 142, 15, "#a86b3c", p)
    + at(0, 4, brows(p.brow === "angry" ? "soft" : p.brow, spot, 138, 14)) + (p.glasses ? both(F(el(122, 142, 27), "#fff", 0.2) + L(el(122, 142, 27), 7)) + L("M149,138 Q200,122 251,138", 7) : ""), 20);
  const fur = L("M150,84 l-5,14 M172,76 l-3,15 M228,76 l3,15 M250,84 l5,14 M104,212 l-10,8 M104,232 l-10,6 M296,212 l10,8 M296,232 l10,6", 5, dark(B, 0.45));
  const head = both(S("M102,98 C84,74 104,54 130,66 L144,90Z", dark(B, 0.2), { k: 4, inside: F(el(116, 80, 11, 9), "#7d4a35") })) + S(skull, B, { k: 18, inside: fur }) + clip(skull, look) + band(p, skull, 104, "#f5f0e6") + (p.sweat ? tear(320, 96 + 16 * p.sweat) : p.tear ? tear(300, 150 + 20 * p.tear) : "") + (p.hat ? hat(p, 60) : p.nofruit ? "" : fruit);
  const paw = (x, y = 0) => at(x, y, S("M-24,300 C-26,272 26,272 24,300 C20,316 -20,316 -24,300Z", dark(B, 0.12), { k: 5, w: 7, inside: L("M-7,318 V302 M8,318 V302", 4) }));
  const PLACES = { up: [36, 214], high: [30, 166], waveA: [22, 226], waveB: [38, 190], out: [24, 262], chin: [150, 266], belly: [158, 280], mouth: [160, 250], eye: [122, 160], brow: [118, 120], cheek: [96, 214] };
  const arm = (kind, m) => {
    if (kind === "none") return ["", ""]; let to = PLACES[kind], typing = kind === "keyUp" ? -9 : 0;
    if (p.hold) to = kind === "side" ? [164, 262 - 34 * p.lift] : to;
    if (p.glass && m) to = [46, 236];
    const put = (b) => (m ? mirror(b) : b);
    if (!to || p.rest > 0.3) return ["", put(paw(p.laptop || p.closed ? 104 : 100, typing))];
    const outward = to[0] < 60;
    return [put(limb(outward ? `M84,306 Q${to[0]},296 ${to[0]},${to[1]}` : `M96,312 Q${to[0] - 44},${to[1] + 34} ${to[0]},${to[1]}`, dark(B, 0.12), 25)), ""];
  };
  const [la, lp] = arm(p.L, 0), [ra, rp] = arm(p.R, 1);
  const rim = S("M44,286 H356 Q366,286 366,296 V308 Q366,318 356,318 H44 Q34,318 34,308 V296 Q34,286 44,286Z", W, { k: 6, inside: L("M60,304 h50 M140,298 h70 M250,306 h70", 3.5, dark(W, 0.35)) });
  const tub = S("M48,300 H352 L336,392 Q334,404 322,404 H78 Q66,404 64,392Z", W, { k: 16, inside: L("M96,300 L104,410 M148,300 L152,410 M200,300 V410 M252,300 L248,410 M304,300 L296,410", 5, dark(W, 0.5)) + F("M50,350 H350 V370 H50Z", "#8d97a8") + F("M50,350 H350 V356 H50Z", "#c5ccd8") });
  const legs = p.walk !== undefined || p.hang ? foot(p, 0, S("M112,416 V384 H164 V416Z", dark(B, 0.12), { k: 5, w: 7, inside: L("M130,418 v-12 M146,418 v-12", 4) })) + foot(p, 1, S("M112,416 V384 H164 V416Z", dark(B, 0.12), { k: 5, w: 7, inside: L("M130,418 v-12 M146,418 v-12", 4) })) : "";
  const steam = p.hang || p.walk !== undefined || p.ball ? "" : [[14, 176], [388, 166]].map(([x, y], n) => { const d = `M${x + 3 * wave(p.i, 1, n * 2)},${y - 7 * wave(p.i, 1, n * 2)} q-13,-13 0,-26 q13,-13 0,-26`; return L(d, 13, "#5aa9bd") + L(d, 6, "#d8f5fb"); }).join("");
  const suds = p.suds ? [[52, 262, 14], [350, 258, 17], [334, 230, 9], [72, 236, 8]].map(([x, y, r]) => S(el(x, y - 10 * p.suds, r), "#d8f5fb", { k: 3, w: 5 })).join("") : "";
  const lap = p.laptop || p.closed ? at(0, -84, computer(p, "#5e6f8e", "#ffd36b", ICON.star)) : "";
  return at(0, legs ? -14 : 0, at(0, 4, legs) + steam + T(`translate(0,${p.fy * 2 + sink}) rotate(${p.fr * 0.7},200,300)`, head) + magnifier(p, 278, 142) + la + ra + tub + rim + suds + lap + lp + rp + holding(p, 262 - 34 * p.lift));
}

// ---------- Lotl: an axolotl whose gills show its mood ----------

function lotl(p) {
  const B = "#ffb0c8", G = "#f2467f", VEIN = "#a5174f";
  const droop = p.gills ?? (p.brow === "worried" ? 32 : p.rest > 0.4 ? 18 : ["happy", "shine", "wide", "wonder"].includes(p.eyes) ? -14 : 0) + 4 * wave(p.i);
  const plume = (r, l, k) => T(`translate(98,150) rotate(${r - droop}) scale(${k})`, S(`M14,-12 C-20,-32 ${-l + 20},-30 ${-l},-8 C${-l + 6},-4 ${-l + 10},-2 ${-l + 4},6 C${-l + 34},20 -20,24 14,14Z`, G, { k: 6, to: "#ff86a8", inside: L(`M6,0 Q${-l / 2},-8 ${-l + 12},-4`, 5, VEIN) + Array.from({ length: 6 }, (_, i) => L(`M${-8 - (i * (l - 24)) / 6},-4 l-9,-17 M${-8 - (i * (l - 24)) / 6},-2 l-9,17`, 4, VEIN)).join("") }));
  const gills = both(plume(-34, 88, 0.95) + plume(36, 88, 0.95) + plume(0, 100, 1));
  const tail = T(`rotate(${4 * wave(p.i)},250,396)`, S("M236,386 C296,392 322,356 322,310 C322,264 346,236 392,226 C404,316 376,404 262,404 H236Z", G, { k: 9, to: "#ff86a8", inside: F("M236,384 C308,392 338,346 346,304 C352,274 368,250 396,226 C386,326 352,392 236,400Z", "#ffb9cd") + L("M340,250 l12,12 M326,280 l18,6 M322,314 l16,2 M314,344 l14,8 M390,290 l-20,-6 M380,326 l-22,-10 M360,358 l-18,-14 M330,384 l-12,-16", 4, VEIN) }));
  const skull = "M76,186 C70,104 126,66 200,66 C274,66 330,104 324,186 C322,254 270,290 200,290 C130,290 78,254 76,186Z";
  const head = gills + S(skull, B, { k: 18, to: "#ff9fbe", inside: [[158, 92, 9], [184, 82, 6], [232, 88, 10], [258, 102, 6], [210, 100, 5]].map(([x, y, r]) => F(el(x, y, r, r * 0.8), "#f2719a", 0.8)).join("") }) + shine("M100,140 C108,112 130,92 156,86 C134,104 122,122 118,146 C114,158 96,154 100,140Z", 0.8)
    + clip(skull, band(p, skull, 112, "#58c5d6") + face(p, { gap: 84, y: 182, r: 21, glow: "#e85a9a", mouthY: 216, smile: "wide", cheek: [92, 224, "#ff6f98"] })) + hat(p, 72);
  return standing(p, {
    arm: { from: [138, 306], w: 24, c: B, holdY: 330, liftBy: 70, glass: [284, 182] },
    behind: p.walk === undefined ? tail : mirror(tail),
    body: S("M132,276 C116,340 122,404 158,404 H242 C278,404 284,340 268,276Z", B, { inside: F(el(200, 356, 46, 48), "#ffe6ee") }),
    shoe: S("M122,405 C116,376 178,376 174,405Z", B, { k: 6, w: 7, inside: L("M140,406 v-10 M156,406 v-10", 4) }),
    head: head + magnifier(p, 284, 182), props: computer(p, "#58c5d6", "#fff0f5", ICON.star),
  });
}

// ---------- Wisp: a ghost on the night shift ----------

function wisp(p) {
  const B = "#f1ecff", H = "#6d4bff", N = "#4dfff0", t = wave(p.i);
  const calm = p.tight ? "M88,210 C80,110 130,62 200,62 C270,62 320,110 312,210 C314,290 334,330 360,366 C336,392 312,372 288,386 C262,404 240,376 212,390 C186,404 160,376 134,392 C110,402 92,380 48,392 C76,336 90,290 88,210Z"
    : `M84,214 C74,108 128,54 200,54 C272,54 322,108 314,214 C310,282 322,318 352,${338 + 4 * t} C376,${354 + 5 * t} 392,${336 + 7 * t} 384,${322 + 8 * t} C408,${350 + 6 * t} 382,396 336,394 C312,394 300,${380 - 3 * t} 288,372 C282,394 250,402 232,${376 + 3 * t} C216,402 178,400 170,${374 - 3 * t} C150,396 112,386 108,348 C94,316 88,270 84,214Z`;
  const [def, paint] = fade(B, "#a78bff", { from: 0.45 });
  const sheet = def + F(calm, paint) + clip(calm, outside(calm, -18, -12, "#8f74f0", 0.6) + outside(calm, 6, 6, "#fff")) + L(calm, 8);
  const pulse = 0.45 + 0.25 * wave(p.i, 2);
  const cans = L("M80,176 C70,2 330,2 320,176", 34) + L("M80,176 C70,2 330,2 320,176", 19, p.band ? "#ff9d5c" : H) + L("M92,120 C104,52 154,36 190,34", 6, "#b6a2ff")
    + both(S("M46,150 Q46,130 68,128 Q104,126 108,150 V218 Q104,240 68,238 Q46,236 46,216Z", H, { k: 9 }) + S(el(77, 184, 16, 30), "#3a21b0", { k: 0, w: 4, top: 0, inside: glow(77, 184, 27, N, pulse) }) + L("M77,170 V198", 8, "#8ffff4"));
  // Tired by nature: only a real surprise opens its eyes all the way.
  const kind = { open: "half", wonder: "half", shine: "open", wide: "open", happy: "closed" }[p.eyes] ?? p.eyes;
  const say = { smile: p.glad ? "small" : "flat", grin: "smile", laugh: "open" }[p.mouth] ?? p.mouth;
  const bags = kind === "half" && !p.back ? turned(p, both(F("M134,212 q16,7 32,0", "#c5b2ff") + L("M136,214 q14,6 28,0", 4, "#a68cf0"))) : "";
  const look = face({ ...p, eyes: kind, mouth: say }, { gap: 50, y: 184, r: 23, glow: "#a57bff", mouthY: 224, cheek: [70, 224, "#b08cff"] });
  const mug = (x, y) => at(x, y, L("M24,-8 q24,-4 20,16 q-6,16 -22,12", 15) + L("M24,-8 q24,-4 20,16 q-6,16 -22,12", 6, "#ff9d5c") + S("M-28,-24 H28 V22 Q28,34 14,34 H-14 Q-28,34 -28,22Z", "#ff9d5c", { k: 7, w: 7, inside: F("M-8,-2 c-8,-8 -16,2 0,16 c16,-14 8,-24 0,-16z", "#fff3e4") }) + F(el(0, -24, 28, 7), "#3f2418") + L(el(0, -24, 28, 7), 6) + L(`M-8,-44 q${-9 * t},-9 0,-18 M10,-44 q${9 * t},-9 0,-18`, 5, "#8f74f0"));
  const [back, front] = arms(p, {
    from: [106, 280], w: 20, c: B, fist: 16, lies: false, holdY: 300, liftBy: 52, glass: [250, 184],
    places: { up: [22, 252], high: [18, 200], waveA: [6, 250], waveB: [22, 220], out: [20, 286], chin: [164, 262], belly: [160, 316], mouth: [178, 244], eye: [150, 204], brow: [146, 152], down: [82, 336], side: [80, 326], hip: [84, 316], cheek: [112, 238] },
    own: { side: (q, put, f) => (p.mug && put("x") === "x" ? ["", mug(140, 302) + f(110, 310)] : [put(limb("M104,276 Q78,300 82,328", B, 20)), ""]) },
  });
  const sink = 58 * p.rest;
  const body = T(`translate(0,${404 * 0.22 * p.rest}) scale(1,${1 - 0.22 * p.rest})`, sheet);
  const note = (x, y, k) => T(`translate(${x},${y}) scale(${k})`, L("M0,30 V-14 L24,-22 V22", 15) + L("M0,30 V-14 L24,-22 V22", 6, N) + S(el(-8, 30, 12, 9), N, { k: 3, w: 5, top: 0 }) + S(el(16, 22, 12, 9), N, { k: 3, w: 5, top: 0 }));
  return at(0, -5 - 4 * t * (p.rest > 0.3 ? 0.4 : 1), back + body + T(`translate(0,${p.fy * 2 + sink}) rotate(${p.fr},200,250)`, at(0, 17 * p.rest, cans) + bags + look + hat(p, 34)) + magnifier(p, 250, 184 + sink)
    + computer(p, "#3a2c80", N, ICON.sound) + holding(p, 300 - 52 * p.lift) + front
    + (p.notes ? note(362, 74 + 6 * t, 0.8 + 0.15 * p.notes) + (p.notes > 1 ? note(20, 92 - 6 * t, 0.75) : "") : "") + (p.loud ? L("M24,116 l-14,-14 M20,150 H2 M376,116 l14,-14 M380,150 H398", 9, "#ff5f8a") : ""));
}

// ---------- Ember: a small dragon with a big temper ----------

function ember(p) {
  const B = "#e23a3f", D = "#a81c3c", H = "#ffe2ac";
  const flap = p.flap ?? 4 * wave(p.i);
  const wing = both(T(`rotate(${flap},136,286)`, S("M136,286 C120,216 70,166 4,150 C22,174 20,196 8,214 C34,208 46,222 42,244 C64,234 80,248 80,270 C98,262 112,276 118,300Z", "#ff8a3c", { to: "#c2243f", inside: L("M124,276 C100,220 64,184 14,158 M122,282 C96,240 70,222 24,212 M122,288 C104,266 84,258 58,246", 7, D) })));
  const f = 1 + 0.08 * wave(p.i, 2);
  const tail = S("M240,398 C330,418 380,366 358,304 L374,300 C408,376 344,430 240,408Z", B, { k: 8 })
    + T(`translate(366,304) scale(${2 - f},${f}) translate(-366,-304)`, S("M352,304 C334,276 356,262 356,234 C378,248 394,272 388,298 C384,316 360,318 352,304Z", "#ff7a1f", { k: 0, w: 7, top: 0, inside: F("M362,304 C354,288 366,280 366,264 C378,276 384,290 378,304Z", "#ffe45c") }));
  const heat = 0.8 + 0.15 * wave(p.i);
  const body = S("M126,276 C106,340 118,405 158,405 H242 C282,405 294,340 274,276Z", B, { inside: F("M156,280 C140,340 150,410 164,410 H236 C250,410 260,340 244,280Z", "#7a1430") + glow(200, 340, 70, "#ff8a1f", heat) + L("M152,312 Q200,330 248,312 M148,340 Q200,358 252,340 M150,368 Q200,386 250,368", 6, "#ffd23f") });
  const skull = "M84,180 C80,102 132,66 200,66 C268,66 320,102 316,180 C314,246 270,284 200,284 C130,284 86,246 84,180Z";
  const horn = S("M122,96 C88,82 70,44 84,-4 C100,34 132,50 168,66Z", H, { k: 8, to: "#e0964e", inside: L("M84,44 Q98,40 104,30 M98,68 Q114,62 122,48", 4, dark(H, 0.5)) });
  const broken = mirror(S("M122,96 C92,86 78,60 80,34 L92,42 L98,30 L108,42 C124,54 146,60 168,66Z", H, { k: 8, to: "#e0964e", inside: L("M98,68 Q114,62 122,48", 4, dark(H, 0.5)) }));
  const fold = p.brow === "worried" ? -22 : 0;
  const ear = both(T(`rotate(${fold},96,190)`, S("M92,158 L40,130 L60,166 L36,184 L60,200 L48,222 L98,212Z", D, { k: 8 })));
  const crest = S("M178,74 C176,44 190,26 200,14 C210,26 224,44 222,74 L212,104 H188Z", "#ffb02e", { k: 6, w: 7, to: "#ff6a2a" });
  // Its eyes are slits under heavy brows, unless something touches it.
  const soft = ["wide", "shine", "wonder", "half", "closed", "happy", "tight"], gentle = p.brow === "worried" || p.brow === "soft" || p.brow === "peer" || ["shine", "wide", "wonder", "happy", "closed", "tight"].includes(p.eyes);
  const slit = (side) => {
    const x = p.lx * 3 * side * -1;
    const b = S("M104,152 L170,172 C170,206 108,212 104,152Z", "#ffdf4d", { k: 0, w: 6, top: 0, to: "#ff8a1f", inside: F(el(146 - x, 179 + p.ly * 2, 7, 18)) + F(el(138 - x, 172 + p.ly * 2, 4, 5), "#fff") });
    return side < 0 ? b : mirror(b);
  };
  const one = (side) => {
    let k = p.eyes;
    if (k === "wink") k = side > 0 ? "happy" : "open";
    if (k === "peer") k = side > 0 ? "wide" : "half";
    if (k === "peek") k = side > 0 ? "open" : "closed";
    if (k === "lens") k = side > 0 ? "wide" : "open";
    return soft.includes(k) || p.brow === "worried" ? eye(k === "open" ? "wide" : k, side, 200 + 62 * side, 178, 21, "#ffae2e", p) : slit(side);
  };
  const lids = gentle ? brows(p.brow || (p.eyes === "closed" ? "" : "soft"), 62, 178, 23, 9) : both(F("M92,120 L176,152 L172,170 L98,146Z"));
  const smirk = L("M150,238 Q196,258 246,230 Q256,224 260,214", 7) + F("M222,241 L230,258 L240,236Z M166,244 L172,256 L180,248Z", "#fff") + L("M222,241 L230,258 L240,236 M166,244 L172,256 L180,248", 4);
  const say = p.fire ? gape(200, 224, 46, 34, true) : p.mouth === "smile" || p.mouth === "grin" ? smirk : mouth(p.mouth, 200, 234, { fangs: true });
  const spec = p.glasses ? both(F(el(138, 178, 37), "#fff", 0.2) + L(el(138, 178, 37), 7)) + L("M175,174 Q200,164 225,174", 7) : "";
  const look = p.back ? "" : turned(p, F("M128,226 C128,196 160,186 200,186 C240,186 272,196 272,226 C272,260 240,272 200,272 C160,272 128,260 128,226Z", "#f7685a", 0.9) + cheeks(96, 222, "#ff9a5c", p.blush * 0.8) + F(el(182, 204, 6, 8)) + F(el(218, 204, 6, 8)) + one(-1) + one(1) + lids + L("M256,122 L264,150 M281,204 L286,224 M275,216 l18,-5", 6, "#ffc2a8") + say + spec + (p.tear ? tear(286, 190 + p.tear * 24) : ""), 22);
  const head = ear + horn + broken + S(skull, B, { k: 18, inside: L("M182,122 q9,9 18,0 M200,122 q9,9 18,0 M191,136 q9,9 18,0", 5, D) + band(p, skull, 108, "#ffb02e") + look }) + (p.hat || p.band ? "" : crest) + shine("M104,134 C112,110 128,96 148,88 C132,104 124,118 120,138Z", 0.45) + hat(p, 72, 1.9);
  const claw = (x, y) => F(`M${x - 9},${y} l4,13 l5,-11z M${x + 2},${y + 1} l5,13 l5,-12z`, "#fff");
  const k = p.fire ?? 0;
  const fire = !k ? "" : T(`translate(200,250) scale(${k},${k}) translate(-200,-250)`, S("M172,250 C164,284 116,296 104,340 C98,370 112,390 130,398 C130,384 138,376 148,376 C150,394 164,406 184,408 C180,396 188,388 198,386 C202,400 214,408 232,406 C228,392 236,382 246,380 C254,388 256,396 254,404 C288,390 302,362 292,332 C282,296 236,284 228,250Z", "#ff6a1f", { k: 0, top: 0, to: "#ff9d2e", inside: F("M182,254 C178,296 142,316 140,350 C142,364 152,366 160,358 C162,376 176,386 188,382 C192,368 204,366 210,376 C220,382 236,376 236,362 C248,366 258,358 256,344 C250,314 222,298 218,254Z", "#ffc02e") + F("M190,254 C190,304 164,326 166,346 C178,362 190,340 200,354 C212,342 224,358 232,344 C230,322 210,304 210,254Z", "#fff6b8") }));
  return standing(p, {
    arm: { from: [132, 304], w: 25, c: B, claw, holdY: 330, liftBy: 64, glass: [262, 178], places: { side: [108, 346] } },
    behind: p.walk === undefined ? wing + tail : wing + mirror(tail), body, low: 104,
    shoe: S("M116,405 C108,370 178,370 174,405Z", B, { k: 6, w: 7 }) + F("M126,408 l5,-14 l7,14z M142,408 l5,-15 l7,15z M158,408 l5,-14 l7,14z", "#fff"),
    head: head + magnifier(p, 262, 178), props: computer(p, "#3b2030", "#ff9d2e", ICON.flame), after: fire,
  });
}

// ---------- Glitch: an old computer that woke up ----------

const PIXELS = {
  open: [[0, 0, 3, 4]], closed: [[0, 2, 3]], happy: [[-1, 2], [0, 1], [1, 0], [2, 1], [3, 2]], wide: [[-0.5, -0.5, 4, 5]], half: [[0, 1.6, 3, 2]],
  tight: [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4]], dead: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], shine: [[0, 0, 3, 4]],
};
const LIPS = {
  smile: [[5, 8], [6, 9, 4], [10, 8]], grin: [[4, 7.4], [5, 8.4], [6, 9.2, 4], [10, 8.4], [11, 7.4]], open: [[6, 7.6, 4, 2.2]], laugh: [[4.5, 7, 7], [5.5, 8, 5], [6.5, 9, 3]], yawn: [[6, 7, 4, 3.6]], o: [[7, 7.6, 2, 2]],
  small: [[7, 8.6, 2]], flat: [[6, 8.6, 4]], pout: [[5, 9.4], [6, 8.4, 4], [10, 9.4]], wobble: [[5, 8.8], [6, 8.2], [7, 8.8], [8, 8.2], [9, 8.8], [10, 8.2]], side: [[6, 8.8, 3], [9, 8]], tongue: [[5, 7.6], [6, 8.6, 4], [10, 7.6], [8, 9.6, 2]],
};
/** What runs on the screen: a pixel Glitch sprinting along the progress bar. n is 0 to 8. */
function jogger(px, n, paint) {
  const h = 0.5, x = 0.4 + n * 1.4, up = n % 2 ? 0.5 : 0, y = 6.4 - up, half = (c, cells) => px(c, cells.map(([a, b, w = 1, k = 1]) => [x + a * h, y + b * h, w * h, k * h]));
  const legs = [[[1, 7, 1, 1], [0, 8, 1, 1], [-1, 8, 1, 1], [6, 7, 1, 1], [7, 8, 2, 1]], [[2, 7, 1, 2], [3, 9, 2, 1], [5, 7, 1, 1], [4, 8, 1, 1]], [[1, 7, 2, 1], [0, 8, 1, 1], [5, 7, 2, 1], [6, 8, 2, 1]], [[3, 7, 1, 1], [2, 8, 1, 1], [4, 7, 1, 2], [4, 9, 2, 1]]][n % 4];
  const slide = (n * 1.7) % 4;
  return px("#2f9c70", [[0, 10.9, 16, 1.1]]) + px(paint, [[0, 10.9, x + 2, 1.1]])
    + px("#2f9c70", [[x - 2.2 - slide * 0.3, 7.2, 1.6, 0.5], [x - 2.8 + slide * 0.2, 8.4, 2, 0.5], [x - 1.9 - slide * 0.2, 9.6, 1.2, 0.5]].filter(([a]) => a > -1))
    + half("#ffe45c", [[4, -1, 1, 1], [0, 0, 8, 7], ...legs]) + half("#0b3a2c", [[1, 1, 6, 4]]) + half("#5dffa8", [[3, 2, 1, 2], [5, 2, 1, 2]]);
}
function glitch(p) {
  const B = "#efe3c2", M = "#8896a6", asleep = p.rest > 0.7, party = p.party;
  const paint = p.crash ? "#ffffff" : asleep ? "#3c9c72" : party ? "#ffe45c" : p.blush > 0.88 ? "#ffa9d4" : "#5dffa8";
  const [top, low] = p.crash ? ["#4a6cff", "#1c2fb0"] : asleep ? ["#0b2a22", "#04120f"] : party ? ["#7a2bbd", "#2a0f58"] : p.blush > 0.88 ? ["#8a2b6e", "#3a0f3c"] : ["#0f4a3a", "#06211d"];
  const px = (c, cells, dx = 0, dy = 0) => cells.map(([x, y, w = 1, h = 1]) => `<rect x="${((x + dx) * 12).toFixed(1)}" y="${((y + dy) * 12).toFixed(1)}" width="${w * 12 + 0.4}" height="${h * 12 + 0.4}" fill="${c}"/>`).join("");
  const sight = (side) => {
    let k = p.eyes;
    if (k === "wink") k = side > 0 ? "happy" : "open";
    if (k === "peek") k = side > 0 ? "open" : "closed";
    if (k === "lens") k = side > 0 ? "wide" : "open";
    if (k === "wonder") k = "wide";
    if (k === "peer") k = side > 0 ? "open" : "half";
    const cells = k === "tight" && side > 0 ? PIXELS.tight.map(([x, y]) => [2 - x, y]) : PIXELS[k];
    const dx = (side < 0 ? 2 : 11) + p.lx * 0.4 + p.turn * 1.6, dy = (p.jog === undefined && p.file === undefined ? 2 : p.file === undefined ? 0.5 : 1.1) + p.ly * 0.35 + p.fy * 0.06;
    return px(paint, cells, dx, dy) + (["open", "wide", "shine"].includes(k) ? px("#eafff3", k === "shine" ? [[0, 0], [2, 2.4]] : [[0, 0]], dx, dy) : "");
  };
  const frown = p.brow === "angry" ? px(paint, [[1, 0], [2, 0.5], [3, 1], [4, 1.4], [14, 0], [13, 0.5], [12, 1], [11, 1.4]]) : p.brow === "worried" ? px(paint, [[1.4, 1], [2.4, 0.5], [3.4, 0], [14, 1], [13, 0.5], [12, 0]], 0, -0.3) : "";
  const pink = p.blush > 0.88 && !p.crash ? px("#ff6fa8", [[1, 7, 2], [13, 7, 2]]) : "";
  const code = p.jog !== undefined ? jogger(px, p.jog, paint) : p.file !== undefined ? px("#2f9c70", [[1, 6.6, 3], [5, 6.6, 6], [2, 8, 4], [7, 8, 5], [2, 9.4, 2.4], [5.2, 9.4, 4], [10, 9.4, 3], [1, 10.8, 7]]) + px("#ffe45c", p.file === 1 ? [[2, 8, 4], [7, 8, 5]] : [[2, 9.4, 2.4], [5.2, 9.4, 4], [10, 9.4, 3]]) + (p.eyes === "peer" ? px(paint, [[11, 0], [12, -0.5, 2], [14, 0]]) : "") : p.pix ? p.pix.map(([c,l])=>px(c,l)).join("") : p.laptop ? px("#2f9c70", [[0, 0, 5], [6, 0, 3], [10, 0, 4], [0, 11, 7], [8, 11, 3]], -(p.i % 4) * 0.7) : p.crash ? px("#93a8ff", [[(p.i * 3) % 8, 6, 4], [5, 6.5, 3], [(p.i * 5) % 9, 6.9, 6, 0.6], [0, 0, 3, 0.6], [6, 11.4, 9, 0.6]]) + px("#ff5f8a", [[(p.i * 2) % 7, 5.4, 5, 0.6], [0, 8 - (p.i % 3), 2]]) : party ? px("#ff6fc4", [[0, 0], [15, 1], [0, 9], [14, 10], [8, 0]], p.i % 2 ? 0.8 : 0) + px("#5fe8ff", [[1, 6], [14.6, 6], [3, 10.5], [9, 11]], 0, p.i % 2 ? -0.8 : 0) : "";
  const scr = "M100,92 Q188,80 276,92 Q294,96 296,112 Q304,172 296,232 Q294,248 276,252 Q188,264 100,252 Q82,248 80,232 Q72,172 80,112 Q82,96 100,92Z";
  const [def, fillScr] = fade(top, low);
  const bezel = S("M90,80 H286 Q306,82 306,102 V246 Q306,262 286,264 H90 Q70,262 70,246 V102 Q70,82 90,80Z", dark(B, 0.32), { k: 0, w: 5, top: 0 });
  const front = p.back ? S("M96,96 H280 V250 H96Z", dark(B, 0.16), { k: 6, w: 6, inside: L("M120,126 H256 M120,148 H256 M120,170 H256 M120,192 H200", 8) + F(el(238, 218, 13)) })
    : bezel + def + F(scr, fillScr) + clip(scr, glow(188, 170, 120, paint, asleep ? 0.12 : 0.3) + at(92 + p.turn * 6, 98 + p.fy, code + pink + (p.noface ? "" : frown + sight(-1) + sight(1) + (p.jog === undefined && p.file === undefined ? px(paint, LIPS[p.mouth], p.turn * 1.6) : ""))) + Array.from({ length: 22 }, (_, i) => F(`M70,${86 + i * 8} H310 v2.5 H70Z`, "#000", 0.17)).join("") + shine("M76,100 Q120,84 176,84 L116,196 L70,216Z", 0.13)) + L(scr, 6)
      + (p.glasses ? [134, 242].map((x) => F(el(x, 146, 38), "#fff", 0.1) + L(el(x, 146, 38), 12) + L(el(x, 146, 38), 6, "#ff9d3c")).join("") + L("M172,142 Q188,134 204,142", 7) : "");
  const box = "M76,58 H300 Q324,58 324,82 V276 Q324,300 300,300 H76 Q52,300 52,276 V82 Q52,58 76,58Z";
  const side = "" && S("M300,58 L346,78 Q360,84 360,98 V258 Q360,270 348,276 L304,300Z", dark(B, 0.2), { k: 0, top: 0, inside: L("M334,120 V170 M346,122 V168", 5) });
  const spring = (d) => L(d, 24) + L(d, 12, M) + L(d, 12).replace('stroke-linecap="round"', 'stroke-dasharray="4 8"');
  const lower = 92 * p.rest;
  const leg = (x, n) => foot({ ...p, step: p.step * 1.5 }, n, n ? mirror(shin(x)) : shin(x));
  const shin = (x) => L(`M${x},${296 + lower} V376`, 28) + L(`M${x},${296 + lower} V376`, 14, M) + S(`M${x - 34},404 C${x - 38},372 ${x + 26},364 ${x + 30},404Z`, "#e2574c", { k: 6, inside: F(`M${x - 40},393 H${x + 40} V410 H${x - 40}Z`, "#fff") + L(`M${x - 8},378 l7,8 M${x + 3},377 l7,8`, 4, "#fff") });
  const lamp = p.crash ? (p.i % 2 ? "#ff4d5a" : "#ffb8bd") : "#ffb02e", sway = 5 * wave(p.i);
  const wire = `M188,56 C184,32 ${212 + sway},38 ${210 + sway},16`;
  const aerial = p.hat ? "" : L(wire, 12) + L(wire, 5, M) + S(el(210 + sway, 12, 13), lamp, { k: 4, w: 6 });
  const plug = p.noplug ? "" : L("M330,290 C372,320 330,356 366,374", 13) + T("translate(372,382) rotate(-40)", S("M-14,-12 H12 V12 H-14Z", M, { k: 4, w: 6 }) + L("M12,-5 H24 M12,6 H24", 6));
  const [back, hands] = arms(p, {
    from: [58, 226], c: "#ff9d3c", hand: "#ff9d3c", draw: spring, stub: false, lies: false, holdY: 336, liftBy: 84, glass: [242, 146],
    places: { side: [24, 298], down: [30, 306], hip: [22, 284], up: [18, 142], high: [22, 92], waveA: [2, 168], waveB: [18, 130], out: [2, 226], chin: [150, 282], belly: [150, 318], mouth: [160, 244], eye: [128, 160], brow: [122, 96], cheek: [92, 220], key: [108, 314], keyUp: [110, 302] },
  });
  const badge = T("translate(80,64) rotate(-8)", S("M-22,2 L-8,-8 L-4,-22 L6,-10 L20,-10 L11,1 L16,14 L2,9 L-10,16 L-9,3Z", "#ff6fc4", { k: 4, w: 5 }));
  const shell = side + S(box, B, { k: 10, inside: F("M52,270 H324 V300 H52Z", dark(B, 0.16)) + L("M76,280 h60 M76,290 h40", 4, dark(B, 0.45)) }) + front + S(el(276, 284, 7), "#ffb02e", { k: 2, w: 4, top: 0 }) + S(el(298, 284, 7), p.crash ? "#ff4d5a" : "#5dffa8", { k: 2, w: 4, top: 0 })
    + (p.band ? L("M52,74 H324", 26) + L("M50,74 H326", 13, "#ff6fc4") : badge);
  const bolts = p.crash && p.i % 3 !== 1 ? both(L("M14,84 l14,14 l-16,4 l14,16", 14) + L("M14,84 l14,14 l-16,4 l14,16", 7, "#ffc93c")) : "";
  return T(`rotate(${p.fr * 0.55 + (p.crash ? -5 : 0)},200,404)`, (p.laptop ? "" : leg(140, 0) + leg(240, 1)) + at(12, lower, (p.rest > 0.1 ? "" : plug) + aerial + back + shell + hat(p, 54) + magnifier(p, 242, 146)) + computer(p, "#59687d", "#5dffa8", ICON.prompt) + holding(p, 336 - 84 * p.lift) + at(0, lower, hands)) + bolts;
}

// ---------- Tapi: brown sugar milk tea, and one pearl who got out ----------

function tapi(p) {
  const M = "#eec398", low = 8 * p.rest, tilt = p.fr * 0.6 + (p.spill ? 6 : 0) + 7 * p.rest;
  const heap = [[136, 380], [166, 386], [198, 382], [230, 386], [260, 378], [148, 354], [180, 358], [212, 356], [244, 354], [166, 334], [228, 334]];
  const loose = [[150, 336], [180, 322], [214, 330], [250, 320], [262, 350], [154, 362], [190, 352], [228, 360], [176, 384], [212, 388], [250, 382]];
  const k = p.bounce ?? 0;
  const pearl = ([x, y], n) => {
    const [ax, ay] = loose[n], px = x + (ax - x) * k + 1.5 * wave(p.i, 1, n), py = y + (ay - y) * k + 2 * wave(p.i, 1, n * 1.7) * (0.4 + k);
    return F(el(px, py, 17), "#2a100c") + F(el(px + 2, py + 3, 12.7), "#57261a") + F(el(px, py - 1, 13.2), "#3a1710") + shine(el(px - 5, py - 6, 4.5, 3.5), 0.9);
  };
  const streak = (x, w, y) => F(`M${x},136 C${x - 6},200 ${x + 12},220 ${x + 4},${y} C${x + 8},${y + 12} ${x + w},${y + 10} ${x + w - 2},${y - 4} C${x + w + 8},220 ${x + w - 6},190 ${x + w + 4},136Z`, "#8a4520", 0.62);
  const friend = p.nofriend ? () => "" : (x, y, glad, shy) => S(el(x, y, 27, 25), "#4a1e14", { k: 7, w: 7, top: 3 }) + shine(el(x - 10, y - 11, 6, 4)) + (glad ? L(`M${x - 14},${y + 1} q5,-8 10,0 M${x + 4},${y + 1} q5,-8 10,0`, 4, "#fff") : shy ? L(`M${x - 14},${y - 2} q5,6 10,0 M${x + 4},${y - 2} q5,6 10,0`, 4, "#fff") : F(el(x - 9, y, 3.6, 4.6), "#fff") + F(el(x + 9, y, 3.6, 4.6), "#fff")) + F(el(x - 16, y + 8, 5, 3), "#ff8a8a") + F(el(x + 16, y + 8, 5, 3), "#ff8a8a");
  const glad = ["happy", "tight", "wink"].includes(p.eyes), shy = p.eyes === "closed" || p.rest > 0.5;
  const cup = "M92,142 H308 L284,374 Q281,398 256,398 H144 Q119,398 116,374Z";
  const [back, front] = arms(p, {
    from: [108, 264], w: 19, c: M, fist: 16, stub: false, lies: false, holdY: 322, liftBy: 58, glass: [252, 240],
    places: { side: [74, 308], down: [82, 324], hip: [88, 312], up: [46, 200], high: [52, 164], waveA: [30, 214], waveB: [46, 184], out: [34, 256], chin: [160, 292], belly: [160, 324], mouth: [174, 284], eye: [146, 258], brow: [142, 206], cheek: [130, 282] },
    own: { hip: (q, put) => [put(limb("M108,262 Q44,286 104,318", M, 19)), ""] },
  });
  const mug = S("M80,116 H320 Q330,116 330,126 V136 Q330,148 318,148 H82 Q70,148 70,136 V126 Q70,116 80,116Z", "#ffffff", { k: 6 });
  const jump = p.pop ?? 0, bob = 3 * wave(p.i);
  const look = face(p, { gap: 52, y: 240, r: 21, glow: "#c46a3a", mouthY: 270, smile: "cat", cheek: [66, 276, "#ff7f7f"] });
  const stub = limb("M158,390 V399", M, 17);
  const body = T(`translate(0,${low}) rotate(${tilt},200,400)`, (p.laptop ? "" : foot(p, 0, stub) + foot(p, 1, stub)) + back + (p.hat ? "" : S("M222,64 L244,-26 L280,-18 L258,66Z", "#ff7da6", { k: 6, inside: L("M222,46 L276,30 M230,10 L284,-6", 11, "#fff") }))
    + S("M94,120 C98,76 146,54 200,54 C254,54 302,76 306,120Z", "#ffffff", { k: 10, inside: F("M96,122 C110,84 142,96 156,84 C176,66 206,86 222,78 C250,70 262,94 284,92 L310,122Z", "#fff1dc") + L("M118,108 C134,94 150,102 164,94 M200,96 C218,88 236,98 252,92", 5, "#e8c49a") }) + shine("M116,100 C124,82 144,70 164,66 C148,78 138,88 132,104Z", 0.9)
    + S(cup, M, { k: 16, to: "#d9955f", inside: F(`M80,136 H320 V166 Q290,${186 + bob} 256,170 Q222,${156 - bob} 190,176 Q150,${190 + bob} 80,164Z`, "#fff1dc") + streak(104, 22, 232) + streak(272, 24, 218) + streak(142, 12, 196) + streak(238, 13, 190) + heap.map(pearl).join("") + shine("M110,150 L126,330 Q127,340 134,340 L122,150Z", 0.75) + [[288, 250], [282, 276], [292, 206]].map(([x, y]) => F(el(x, y, 5, 7), "#fff", 0.75)).join("") })
    + mug + band(p, "M70,116 H330 V210 H70Z", 178, "#ff7da6") + at(0, p.fy, look) + hat(p, 52) + (p.spill || p.hat ? "" : friend(132 - 14 * jump, 48 - 20 * jump, glad, shy)) + magnifier(p, 252, 240));
  const puddle = p.spill ? S("M310,398 C302,382 330,386 342,380 C356,370 392,380 398,396 C396,410 316,411 310,398Z", "#d9955f", { k: 4, w: 6 }) + friend(356, 364 + 2 * wave(p.i), false, p.i % 4 === 3) + tear(388, 330 + 6 * (p.i % 4)) : "";
  return body + puddle + computer(p, "#ff9dbb", "#fff5e8", ICON.heart) + holding(p, 322 - 58 * p.lift) + front;
}

// ---------- Spike: a cactus who says no ----------

function spike(p) {
  const B = "#5cb85f", R = "#dd6f42", kind = { open: "half", wonder: "half", shine: "open", wide: "open" }[p.eyes] ?? p.eyes;
  const spine = (x, y) => L(`M${x},${y} l-9,-7 M${x},${y} l0,-11 M${x},${y} l9,-7`, 4, "#fffbe0");
  const TIPS = { side: [236, 176], down: [246, 206], hip: [250, 186], up: [212, 128], high: [200, 104], waveA: [220, 142], waveB: [208, 114], out: [216, 160] };
  const limbs = [p.L, p.R].map((place, n) => {
    let [y, tip] = p.rest > 0.3 ? [250, 214] : TIPS[place] ?? [224, 164];
    if (n) [y, tip] = [y - 18, tip - 20];
    tip += 2 * wave(p.i, 1, n);
    const wag = place === "waveA" ? -8 : place === "waveB" ? 8 : 0, d = `M120,${y} H76 V${tip}`;
    const b = T(`rotate(${wag},110,${y})`, L(d, 58) + L(d, 42, dark(B)) + at(-4, -3, L(d, 31, B)) + L(`M70,${tip} V${y - 8}`, 5, light(B)) + spine(72, tip - 4) + spine(88, tip + 24));
    return n ? mirror(b) : b;
  }).join("");
  const bloom = p.bloom ?? (p.rest > 0.5 ? 0.75 : 1.05), angry = p.no;
  const flower = p.hat ? "" : T(`translate(206,${48 - 14 * Math.max(0, bloom - 1.05)}) rotate(${-8 + 5 * wave(p.i) + (angry ? 30 : 0)}) scale(${bloom})`, [0, 60, 120, 180, 240, 300].map((a) => T(`rotate(${a})`, S("M0,-4 C-16,-14 -14,-34 0,-38 C14,-34 16,-14 0,-4Z", "#ff6fa8", { k: 4, w: 6 / bloom, to: "#ff9dc4", inside: L("M0,-8 V-24", 2.5, "#d12f74") }))).join("") + S(el(0, 0, 11), "#ffd23f", { k: 3, w: 5 / bloom }));
  const trunk = "M112,336 V152 C112,86 152,50 200,50 C248,50 288,86 288,152 V336Z";
  const ridges = L("M150,64 C134,150 136,270 146,336 M200,52 V336 M250,64 C266,150 264,270 254,336", 5, dark(B, 0.42)) + L("M158,70 C143,150 145,270 154,336 M207,56 V336", 4, light(B, 0.32));
  // It frowns at everything, and only a few things win it over.
  const happy = p.glad || kind === "happy", lids = p.brow === "worried" ? brows("worried", 44, 196, 20, 8) : p.brow === "soft" || happy ? L("M126,158 L174,166 M272,142 Q250,134 226,146", 11) : kind === "closed" && p.rest ? "" : both(F(angry ? "M122,138 L188,166 L182,184 L124,158Z" : "M124,150 L184,164 L180,180 L125,168Z"));
  const say = angry ? "grit" : p.mouth === "smile" ? (happy ? "smile" : "pout") : p.mouth === "small" && !p.rest ? "flat" : { grin: "side", laugh: "open" }[p.mouth] ?? p.mouth;
  const look = p.back ? "" : turned(p, cheeks(62, 232, "#ff8f7a", p.blush) + eye(kind, -1, 156, 196, 19, "#2f9a6a", p) + eye(kind, 1, 244, 196, 19, "#2f9a6a", p) + lids + mouth(say, 200, 240)
    + (p.glasses ? both(F(el(156, 196, 34), "#fff", 0.18) + L(el(156, 196, 34), 7)) + L("M190,192 Q200,186 210,192", 7) : "") + (p.tear ? tear(262, 206 + p.tear * 24) : ""), 18);
  const pot = S("M106,350 H294 L276,392 Q273,405 260,405 H140 Q127,405 124,392Z", R, { k: 10, inside: L("M232,350 l-10,16 l14,10 l-8,16", 4, dark(R, 0.5)) + T("translate(160,378) rotate(-24)", F("M-18,-7 H18 V7 H-18Z", "#ffe0b8") + F("M-6,-7 H6 V7 H-6Z", "#f0b988")) }) + S("M94,316 H306 V352 H94Z", "#ee8a58", { k: 8 });
  const sign = p.sign ? T(`translate(344,${286 - (p.signUp ?? 0)}) rotate(${angry ? -7 + 3 * wave(p.i, 2) : 8})`, L("M0,24 V112", 17) + L("M0,24 V112", 7, "#a86a3c") + S("M-52,-32 H52 V28 H-52Z", "#d9a066", { k: 6, w: 7 }) + at(0, -2, write(p.sign, "#12352c", 1.25, 8))) : "";
  const [, front] = arms({ ...p, L: ["up", "high", "out", "side", "down", "hip", "waveA", "waveB"].includes(p.L) && !(p.hold && p.L === "side") ? "none" : p.L, R: ["up", "high", "out", "side", "down", "hip", "waveA", "waveB"].includes(p.R) && !p.glass && !(p.hold && p.R === "side") ? "none" : p.R }, {
    from: [122, 300], w: 22, c: B, fist: 18, stub: false, lies: false, holdY: 292, liftBy: 34, glass: [244, 196],
    places: { none: [0, 0], chin: [168, 268], belly: [160, 300], mouth: [176, 254], eye: [150, 214], brow: [146, 160], cheek: [130, 244] },
    own: { none: () => ["", ""] },
  });
  const plant = T(`translate(0,${p.fy}) rotate(${p.fr * 0.6 + 5 * p.rest},200,330)`, limbs + S(trunk, B, { k: 18, inside: ridges }) + [[128, 130], [270, 124], [126, 282], [272, 278], [178, 112], [228, 104], [176, 294], [226, 296]].filter(([, y]) => !p.band || y > 140).map(([x, y]) => spine(x, y)).join("") + band(p, trunk, 122, "#ee5a4a") + flower + look + hat(p, 54) + magnifier(p, 244, 196));
  const hop = p.walk !== undefined ? 6 * Math.abs(wave(p.i, 1)) : 0;
  return at(0, -hop, plant + pot + computer(p, "#e8e0c8", "#ff6fa8", ICON.star) + holding(p, 292 - 34 * p.lift) + sign + front) + (p.no ? both(L("M30,84 l-18,-18 M76,50 l-8,-24", 10, "#ff5a3c")) : "");
}

// ---------- Zero: the visor does the talking ----------

function zero(p) {
  const H = "#2c3a72", K = "#f5c4a2", N = "#3dffc0", V = "#9a6bff", LOW = "#1f2a5c";
  const hood = "M66,186 C56,84 118,22 206,24 C292,28 344,92 334,186 C334,262 280,304 200,304 C120,304 66,262 66,186Z";
  const hole = "M96,190 C92,118 138,78 200,78 C262,78 308,118 304,190 C302,248 262,276 200,276 C138,276 98,248 96,190Z";
  const [vd, vp] = fade(p.fault ? "#7a1240" : "#123a5e", p.fault ? "#ff4d6d" : "#0a1b38", { x: 0.6 });
  const visor = "M100,158 Q200,142 300,158 L296,196 Q292,214 272,214 H232 Q214,214 208,200 Q200,190 192,200 Q186,214 168,214 H128 Q108,214 104,196Z";
  const glyph = (side) => {
    let k = p.eyes;
    if (k === "wink") k = side > 0 ? "happy" : "open";
    if (k === "peer") k = side > 0 ? "wide" : "half";
    if (k === "peek") k = side > 0 ? "open" : "closed";
    if (k === "lens") k = side > 0 ? "wide" : "open";
    const x = 200 + side * 58 + p.lx * 3, y = 188 + p.ly * 2, l = (d, w = 8) => L(d, w, p.fault ? "#ffffff" : N);
    if (p.fault && k !== "closed") return l(`M${x - 13},${y - 13} l26,26 M${x + 13},${y - 13} l-26,26`);
    if ((p.laptop||p.code) && !p.glasses && (k === "open" || k === "half")) { const s = (p.i % 4) * 7; return clip(visor, [0, 1, 2, 3].map((n) => l(`M${x - 28},${y - 22 + n * 14 - (s % 14)} h${18 + ((n * 13 + p.i * 7) % 30)}`, 5)).join("")); }
    if (k === "open") return l(`M${x - 5},${y - 8} v16 M${x + 7},${y - 8} v16`, 7);
    if (k === "happy") return l(`M${x - 19},${y + 8} Q${x},${y - 20} ${x + 19},${y + 8}`, 9);
    if (k === "closed") return l(`M${x - 16},${y + 3} h32`);
    if (k === "half") return l(`M${x - 18},${y - 6} h36 M${x - 6},${y + 6} h12`, 7);
    if (k === "tight") return l(`M${x + side * 13},${y - 12} L${x - side * 11},${y} L${x + side * 13},${y + 12}`);
    if (k === "shine") return F(`M${x},${y - 20} Q${x + 3},${y - 3} ${x + 20},${y} Q${x + 3},${y + 3} ${x},${y + 20} Q${x - 3},${y + 3} ${x - 20},${y} Q${x - 3},${y - 3} ${x},${y - 20}Z`, N);
    return l(el(x, y, 13), 7); // wide, wonder
  };
  const glare = F("M120,150 H140 L116,216 H100Z", "#fff", 0.2) + F("M232,150 H246 L226,216 H214Z", "#fff", 0.2);
  const say = { smile: p.glad ? "smile" : "flat", grin: "side", laugh: "open", small: "flat" }[p.mouth] ?? p.mouth;
  const hair = S("M97,184 C92,112 140,74 204,74 C258,74 304,106 303,184 C298,174 291,166 282,160 C279,167 272,172 263,175 C261,167 254,161 244,157 C240,165 231,171 219,174 C213,166 203,160 190,156 C185,165 175,172 160,175 C159,168 154,163 146,160 C138,170 120,177 97,184Z", V, { k: 9, w: 7, to: "#6b3fe0", inside: L("M128,120 C146,96 176,88 206,90 M176,140 C184,120 200,112 214,110 M236,138 C240,124 252,120 262,122", 5, "#d6c2ff") });
  const inner = p.back ? L("M200,40 C196,120 200,220 200,300", 5, dark(H, 0.4)) : F(hole, "#141a3e") + S(hole, K, { k: 0, w: 6, top: 0, inside: outside(hole, 12, 16, "#c98a86", 0.75) + turned(p, cheeks(72, 236, "#ff8f7a", p.blush) + mouth(say, 200, 244) + (p.tear ? tear(268, 206 + 16 * p.tear) : "") + vd + F(visor, vp) + clip(visor, glare + glyph(-1) + glyph(1)) + L(visor, 7), 14) }) + clip(hole, at(p.turn * 6, 0, hair)) + L(hole, 7);
  const head = S(hood, H, { k: 20, to: LOW, inside: L("M72,170 C76,86 128,38 204,38 C280,40 326,96 328,170", 6, N) + band(p, hood, 78, "#ff5f8a") }) + inner + hat(p, 34)
    + (p.rest > 0.2 ? "" : L(`M172,298 q${-6 + 2 * wave(p.i)},16 -2,30 M228,298 q${6 + 2 * wave(p.i)},16 2,30`, 7, "#eef1ff") + F(el(170, 332, 5, 7), N) + F(el(230, 332, 5, 7), N));
  const pocket = "M136,308 Q96,338 138,350";
  const peace = (x, y) => L(`M${x - 7},${y - 10} l-9,-32 M${x + 8},${y - 10} l8,-30`, 22) + L(`M${x - 7},${y - 10} l-9,-32 M${x + 8},${y - 10} l8,-30`, 10, K);
  const screen = (x, y, r, text, k) => T(`translate(${x},${y}) rotate(${r})`, S("M-40,-26 H40 V26 H-40Z", "#10204a", { k: 0, w: 12, top: 0 }) + L("M-40,-26 H40 V26 H-40Z", 4, N) + write(text, N, k ?? 1.05, 6));
  const drift = 4 * wave(p.i), tags = !p.tags ? "" : p.tags === "ok" ? screen(30, 326 + drift, -8, "OK") : p.tags === "err" ? screen(26, 56 + drift, -10, "!?") + screen(370, 60 - drift, 10, "404", 0.9) : screen(20, 66 + drift, -10, "{}") + screen(370, 262 - drift, 8, "/>");
  return standing(p, {
    arm: { from: [138, 306], w: 30, c: H, hand: K, holdY: 334, liftBy: 74, glass: [258, 184], fist: 17,
      places: { up: [54, 226], high: [44, 182], waveA: [28, 240], waveB: [44, 206], out: [40, 284], eye: [138, 214], brow: [120, 132], chin: [168, 280], mouth: [180, 264] },
      own: {
        side: (q, put) => [put(limb(pocket, H, 30)), ""], hip: (q, put) => [put(limb(pocket, H, 30)), ""],
        grab: (q, put, f) => ["", put(limb("M136,304 Q58,300 60,220", H, 30) + f(66, 206))],
        peace: (q, put, f) => [put(limb("M136,306 Q60,312 46,272", H, 30) + peace(44, 250) + f(44, 250)), ""],
      } },
    body: S("M138,280 C112,304 108,340 112,366 H288 C292,340 288,304 262,280Z", H, { k: 14, to: LOW, inside: F("M100,352 H300 V370 H100Z", "#18204a") }) + (p.laptop || p.back ? "" : S("M152,322 H248 L260,360 H140Z", "#24305f", { k: 5, w: 5 }) + at(200, 342, L("M-12,-7 l8,7 l-8,7 M2,8 h12", 5, N))),
    shoe: L("M172,356 V384", 42) + L("M172,356 V384", 28, "#454d6e") + S("M128,404 C122,372 196,366 198,404Z", "#eef1ff", { k: 7, inside: F("M120,394 H204 V410 H120Z", N) + L("M154,382 l10,8 M166,378 l8,9", 4, V) }),
    head: head + magnifier(p, 258, 184), low: 92, legsBehind: true, props: computer(p, "#1a2150", N, ICON.prompt), after: tags,
  });
}

// ---------- Hana: a proud little oni ----------

function hana(p) {
  const K = "#ffd5bd", H = "#3f2a7c", R = "#e8304a", G = "#ffc136", sway = 4 * wave(p.i) + (p.up ? 5 : 0);
  const club = (x, y, r) => T(`translate(${x},${y}) rotate(${r})`, L("M0,52 V0", 26) + L("M0,52 V0", 13, "#8a4a2c") + L("M-6,14 L6,22 M-6,28 L6,36", 4, G) + S("M-18,4 L-30,-104 Q-28,-128 0,-130 Q28,-128 30,-104 L18,4Z", "#5b647c", { k: 9 }) + [[-14, -104], [10, -108], [-2, -80], [16, -72], [-14, -56], [6, -42], [-8, -22], [10, -14]].map(([a, b]) => S(`M${a - 7},${b + 5} L${a},${b - 9} L${a + 7},${b + 5}Z`, G, { k: 2, w: 3.5, top: 0 })).join(""));
  const pig = T(`rotate(${sway},100,130)`, S("M92,118 C36,88 -2,132 12,196 C20,232 14,268 0,288 C22,290 38,278 46,264 C46,280 40,292 34,300 C70,290 88,250 82,210 C80,184 90,168 110,160Z", H, { to: "#8a3fae", inside: L("M70,128 C38,136 28,168 36,204 C40,222 36,240 30,250 M84,140 C62,152 54,180 58,208", 5, "#a98cf0") })) + S("M72,104 L104,98 L114,136 L84,146Z", G, { k: 5, w: 7 });
  const skull = "M94,192 C92,128 138,96 200,96 C262,96 308,128 306,192 C304,252 262,280 200,280 C138,280 96,252 94,192Z";
  const amber = (side) => {
    let k = p.eyes;
    if (k === "wink") k = side > 0 ? "happy" : "open";
    if (k === "peer") k = side > 0 ? "open" : "half";
    if (k === "peek") k = side > 0 ? "open" : "closed";
    if (k === "lens") k = side > 0 ? "wide" : "open";
    const x = 200 + 54 * side;
    if (p.rage) return S(el(x, 190, 30, 32), "#ffffff", { k: 4, w: 7, top: 0 }) + F(el(x - side * (6 + 2 * wave(p.i, 2)), 192, 8, 11));
    if (["closed", "happy", "tight"].includes(k)) return eye(k, side, x, 194, 24, G, p);
    if (k === "half") return eye(k, side, x, 194, 25, "#ff9a2e", p);
    const dx = p.lx * 2.5, dy = p.ly * 2.5, big = k === "open" ? 1 : 1.08;
    const shape = "M121,184 C123,156 166,152 171,178 C173,214 156,226 144,226 C128,226 119,210 121,184Z", m = (b) => (side < 0 ? b : mirror(b)), ex = 148 - dx * side, ey = 192 + dy;
    return T(`translate(${x},190) scale(${big}) translate(${-x},-190)`, m(S(shape, "#ffffff", { k: 0, w: 0, top: 0, inside: F(el(ex, ey, 19, 30), "#d9480f") + F(el(ex, ey + 14, 15, 18), "#ffc02e") + F(el(ex, ey - 2, 7, 15)) }) + L("M118,182 C122,150 164,146 174,172", 10) + L("M118,182 l-9,-7", 6) + L("M130,224 q14,6 26,-2", 4))
      + shine(el(x + 8 + dx, 178 + dy, 8, 9), 1) + shine(el(x - 9 + dx, 206 + dy, 4.5), 1) + (k === "shine" ? shine(el(x + 9 + dx, 204 + dy, 5), 1) : ""));
  };
  const smirk = L("M170,238 Q202,260 234,232", 7) + F("M212,247 L219,262 L227,241Z", "#fff") + L("M212,247 L219,262 L227,241", 4);
  const say = p.rage ? grit(200, 240, 38) : p.mouth === "smile" || p.mouth === "grin" ? smirk : mouth(p.mouth, 200, 238, { fangs: true });
  const fringe = "M84,196 C70,104 128,62 200,62 C272,62 330,104 316,196 C310,176 300,162 286,148 C286,156 282,162 274,168 C268,152 254,140 236,134 C238,152 230,168 212,164 C206,152 196,142 184,134 C176,150 162,160 144,166 C144,158 138,150 130,146 C110,158 94,174 84,196Z";
  const horn = S("M112,98 C86,66 84,20 106,-14 C114,26 136,48 166,66 C146,70 126,82 112,98Z", R, { k: 7, to: "#ffb03a", inside: L("M92,36 Q104,34 112,24 M96,60 Q112,54 124,42 M108,82 Q126,74 140,60", 4, dark(R, 0.4)) });
  const flower = at(290, 92, [0, 72, 144, 216, 288].map((a) => T(`rotate(${a})`, S("M0,-3 C-13,-10 -11,-26 0,-28 C11,-26 13,-10 0,-3Z", "#ff9dc4", { k: 3, w: 5 }))).join("") + S(el(0, 0, 7), G, { k: 2, w: 4 }));
  const cap = el(200, 176, 120, 112), glossy = L("M112,116 C132,88 164,78 196,78 M118,132 C124,122 132,114 140,108 M246,84 C268,92 286,106 294,124", 7, "#b79bff") + L("M184,136 C186,118 194,104 206,96 M236,136 C234,118 240,106 250,100", 4, "#2a1a58");
  const look = p.back ? S("M84,196 C70,104 128,62 200,62 C272,62 330,104 316,196 C316,256 262,292 200,290 C138,292 84,256 84,196Z", H, { to: "#6a3a9e", inside: glossy + L("M200,90 V280", 5, "#2a1a58") })
    : S(skull, K, { k: 14, w: 7, inside: outside(skull, -2, 22, "#e79a98", 0.8) + (p.rage ? F("M90,90 H310 V178 Q200,150 90,178Z", "#ff3d3d", 0.42) : "") + turned(p, cheeks(74, 232, "#ff7a7a", p.blush) + amber(-1) + amber(1) + (p.rage || !p.brow ? "" : at(0, 8, brows(p.brow, 54, 196, 24, 7))) + say + (p.glasses ? both(F(el(146, 192, 38), "#fff", 0.16) + L(el(146, 192, 38), 7)) + L("M184,188 Q200,180 216,188", 7) : "") + (p.tear ? tear(280, 200 + 22 * p.tear) : ""), 14) })
      + S(fringe, H, { to: "#6a3a9e", inside: glossy });
  const head = both(pig) + S(cap, H, { k: 0 }) + look + band(p, "M80,60 H320 V190 H80Z", 128, "#fff7ea") + (p.band ? S(el(200, 111, 12), R, { k: 3, w: 0 }) : "") + both(horn) + flower + hat(p, 66, 1.8) + magnifier(p, 254, 190);
  const robe = S("M146,276 C122,304 112,336 106,366 H294 C288,336 278,304 254,276Z", R, { k: 14, inside: F("M96,358 H304 V372 H96Z", "#fff") + [122, 152, 182, 212, 242, 272].map((x) => F(`M${x - 14},372 C${x - 16},352 ${x - 2},350 ${x},334 C${x + 12},348 ${x + 18},358 ${x + 12},372Z`, G)).join("") })
    + (p.back ? "" : F("M168,274 L200,320 L232,274Z", "#fff") + L("M164,274 L200,322 L236,274", 6) + L("M176,276 L200,308 L224,276", 4, R)) + S("M118,320 H282 L286,346 H114Z", G, { k: 6, w: 7 }) + L("M150,322 v22 M250,322 v22", 4, dark(G, 0.4))
    + S("M200,332 C170,310 158,322 160,334 C160,348 174,352 200,334 C226,352 240,348 240,334 C242,322 230,310 200,332Z", "#ff8fb1", { k: 4, w: 6 }) + S(el(200, 333, 9), "#ff8fb1", { k: 3, w: 5 });
  const mark = (w, c) => [0, 90, 180, 270].map((a) => T(`rotate(${a})`, L("M7,-26 Q7,-7 26,-7", w, c))).join("");
  const armed = p.club && !p.own && p.rest < 0.3, high = ["up", "high", "waveA", "waveB", "out"].includes(p.R);
  const hipArm = (put, f) => ["", put(limb("M138,306 Q84,320 118,350", R, 34) + f(130, 354))];
  return standing(p, {
    arm: { from: [138, 306], w: 34, c: R, hand: K, holdY: 334, liftBy: 76, glass: [254, 190], fist: 17,
      places: { up: [66, 238], high: [52, 196], waveA: [40, 248], waveB: [54, 214], out: [48, 288], eye: [140, 214], brow: [126, 150], chin: [166, 278], mouth: [180, 262] },
      own: {
        side: (q, put, f) => (armed && put("x") !== "x" ? ["", mirror("") + club(342 + sway * 0.3, 262, 24 + sway * 0.5) + limb("M262,306 Q318,330 326,300", R, 34) + mirror(f(74, 288))] : hipArm(put, f)),
        hip: (q, put, f) => hipArm(put, f), down: (q, put, f) => hipArm(put, f),
      } },
    behind: armed && high ? club(352, p.R === "high" ? 136 : 172, 14 + sway) : "", overBody: true, legsBehind: true, body: robe, low: 98,
    shoe: L("M176,358 V388", 34) + L("M176,358 V388", 20, K) + S("M146,392 H200 V400 H146Z", "#a8623a", { k: 2, w: 6, top: 2 }) + L("M158,404 v3 M188,404 v3", 9) + L("M176,376 L162,390 M176,376 L190,390", 5, R),
    head, props: computer(p, "#4a1c3c", G, ICON.star),
    after: p.rage ? T(`translate(34,50) rotate(12) scale(${1 + 0.12 * wave(p.i, 2)})`, mark(15) + mark(7, "#ff3d4d")) + L("M360,40 l14,-16 M380,70 l18,-8", 8, "#ff3d4d") : "",
  });
}

// ---------- how each of them differs from the shared poses ----------

const DROPS = [0.15, 0.5, 1, 0.8, 0.5, 0.9, 0.6, 0.3];
const CALM = ["idle", "notice", "talk"]; // when there is a hand free for a prop
/** Changes everybody shares: sparks for the happy moments, a spray for the sneeze. */
const shared = (id, i) => ({
  ...(id === "success" || id === "celebrate" ? { drops: DROPS[i], glad: true } : {}), ...(id === "sneeze" ? { spray: true } : {}),
  ...(["petted", "love", "proud", "phew", "pop-in", "comfort", "tickled", "morning", "bye", "friend"].includes(id) ? { glad: true } : {}),
});
const HERO = {
  quackers: (id, i) => ({
    ...(CALM.includes(id) || id === "error" ? { notes: true } : {}),
    ...(id === "error" ? { cross: true, doubt: true, brow: "", tear: 0, L: "side", R: "side", eyes: i === 4 ? "closed" : "half", mouth: ["flat", "side", "flat", "flat", "small", "side", "flat", "pout"][i], fr: -8 + 2 * wave(i), lx: 0.5 } : {}),
    ...(id === "success" && i ? { toss: [0, 0.6, 1.3, 0.7, 0.3, 1, 0.6, 0.2][i] } : {}), ...(id === "think" ? { notes: true, L: "side" } : {}),
  }),
  yuzu: (id, i) => ({
    lean: (POSES[id][i].lean ?? 0) * 0.5, up: (POSES[id][i].up ?? 0) * 0.55,
    ...(id === "idle" && (i === 3 || i === 4) ? { eyes: "half", lx: 0 } : {}),
    ...(id === "error" ? { eyes: "half", brow: "", tear: 0, mouth: "cat", sweat: 0.2 + i * 0.22, lx: [-2, -2, 0, 2, 2, 2, 0, -1][i] } : {}),
    ...(id === "success" || id === "celebrate" ? { toss: [0, 12, 26, 14, 6, 22, 10, 2][i], suds: 0.4 + 0.6 * DROPS[i] } : {}),
  }),
  lotl: (id, i) => ({
    ...(id === "idle" && i > 4 ? { fr: 1.5 * wave(i) } : {}),
    ...(id === "error" ? { gills: 30 + 5 * wave(i), L: "cheek", R: "cheek", ...(i ? {} : { eyes: "shine" }) } : {}), ...(id === "success" ? { gills: [-6, -18, -28, -8, -14, -26, -16, -10][i] } : {}),
  }),
  wisp: (id, i) => ({
    ...(CALM.includes(id) ? { mug: true, notes: id === "idle" ? 1 : 0 } : {}), ...(id === "daydream" ? { notes: 2 } : {}),
    ...(id === "error" ? { tight: true, L: "up", R: "up", tear: 0, brow: "", loud: i % 4 < 2, eyes: ["tight", "tight", "tight", "closed", "half", "half", "tight", "tight"][i], mouth: ["wobble", "wobble", "pout", "pout", "flat", "o", "wobble", "pout"][i] } : {}),
  }),
  ember: (id, i) => ({
    ...(id === "error" ? { tear: 0, L: "down", R: "down", brow: i > 5 ? "worried" : "angry", eyes: i === 6 ? "half" : "open", mouth: ["flat", "pout", "laugh", "laugh", "laugh", "o", "flat", "pout"][i], fire: [0, 0, 0.55, 1, 0.92, 0.4, 0, 0][i], sq: [0.97, 1.03, 0.99, 0.95, 0.96, 0.98, 0.97, 0.97][i] } : {}),
    ...(id === "sneeze" && i === 3 ? { spray: false, drops: 0, fire: 0.45 } : {}), ...(["success", "celebrate", "pop-in"].includes(id) ? { flap: i % 2 ? 16 : -6 } : {}), ...(id === "picked-up" ? { flap: 9 * wave(i, 1, 1) } : {}),
  }),
  glitch: (id, i) => ({
    ...(id === "error" ? { crash: true, tear: 0, brow: "", eyes: i === 4 ? "closed" : "dead", mouth: i % 3 ? "pout" : "wobble", fr: 3 * wave(i, 2) } : {}), ...(id === "success" || id === "celebrate" ? { party: true } : {}),
    ...(id === "idle" ? { R: "side", fr: 1.5 * wave(i) } : {}),
  }),
  tapi: (id, i) => ({
    ...(id === "error" ? { spill: true } : {}), ...(id === "success" || id === "celebrate" ? { bounce: DROPS[i], pop: DROPS[i] } : {}), ...(id === "tickled" ? { bounce: 0.6, pop: i % 2 ? 0.5 : 0.1 } : {}),
    ...(id === "sleep" ? { fr: 0 } : {}),
  }),
  spike: (id, i) => ({
    ...(CALM.includes(id) || id === "think" ? { sign: id === "think" ? "?" : "no" } : {}), ...(id === "think" ? { R: "side" } : {}),
    ...(id === "error" ? { no: true, sign: "NO!", tear: 0, brow: "angry", L: "up", R: "up", bloom: 0.8, eyes: i === 4 ? "closed" : "shine", sq: 0.98 + 0.02 * wave(i, 2), signUp: i % 2 ? 5 : 0 } : {}),
    ...(id === "success" ? { sign: "ok", bloom: 1.05 + 0.6 * DROPS[i], signUp: 5 * DROPS[i] } : {}), ...(["petted", "love", "celebrate"].includes(id) ? { bloom: 1.35 + 0.1 * wave(i) } : {}),
  }),
  zero: (id, i) => ({
    lean: (POSES[id][i].lean ?? 0) * 0.7, ...(CALM.includes(id) ? { tags: "code" } : {}),
    ...(id === "error" ? { fault: true, tags: "err", L: "grab", R: "grab", tear: 0, brow: "" } : {}),
    ...(id === "success" ? { tags: "ok", ...(i > 2 ? { L: "side", R: "peace", mouth: "grin", up: [0, 0, 0, 0, 0, 5, 0, 0][i] } : {}) } : {}),
  }),
  hana: (id, i) => ({
    ...([...CALM, "success", "celebrate", "proud", "walk", "wait"].includes(id) ? { club: true } : {}), ...(id === "talk" && i === 2 ? { R: "side", L: "out" } : {}),
    ...(id === "proud" ? { R: "side" } : {}), ...(id === "error" ? { rage: true, tear: 0, brow: "", L: "hip", R: "hip", sq: 0.98 + 0.02 * wave(i, 2), fr: 1.5 * wave(i, 2) } : {}),
  }),
};

const notes = (x, y, k, c) => T(`translate(${x < 200 ? x : x - 14},${y}) scale(${k * 0.85})`, L("M0,12 V-14 L22,-20 V6", 13) + L("M0,12 V-14 L22,-20 V6", 5, c) + F(el(-5, 13, 11, 9)) + F(el(17, 7, 11, 9)) + F(el(-5, 13, 7, 5.5), c) + F(el(17, 7, 7, 5.5), c));
const pixel = (x, y, k, c) => { const d = `M${x - 11 * k},${y - 11 * k} h${22 * k} v${22 * k} h${-22 * k}Z`; return L(d, 9) + F(d, x < 200 ? "#ff6fc4" : k > 1 ? "#5fe8ff" : c); };
export const AVATARS = {
  quackers: { ink: "#4a2408", shade: "#c2410c", draw: quackers, fx: "#ff9d2e" },
  yuzu: { ink: "#38200f", shade: "#5a1f3a", draw: yuzu, fx: "#ffd25e", size: 0.44 },
  lotl: { ink: "#5e1a3c", shade: "#8a2be2", draw: lotl, fx: "#8fe8f2" },
  wisp: { ink: "#241a52", shade: "#4c2bd6", draw: wisp, fx: "#4dfff0", fxShape: notes },
  ember: { ink: "#2f0716", shade: "#5a0c5e", draw: ember, fx: "#ffb02e", size: 0.425 },
  glitch: { ink: "#1c2433", shade: "#3b2a7a", draw: glitch, fx: "#ffe45c", fxShape: pixel, size: 0.44 },
  tapi: { ink: "#45200f", shade: "#7a1f3a", draw: tapi, fx: "#ffb6cf", size: 0.425 },
  spike: { ink: "#12352c", shade: "#0b3a6e", draw: spike, fx: "#ffd23f", size: 0.44 },
  zero: { ink: "#0f1230", shade: "#1a0a5e", draw: zero, fx: "#3dffc0", size: 0.44 },
  hana: { ink: "#2c0a24", shade: "#5a0a6e", draw: hana, fx: "#ffc136", size: 0.425 },
};
const posed = (name, id, i, pose) => { const { p, ...things } = firstScene(name, id, i, pose); return { ...pose, ...p, ...things }; };
const memo = {};
/** The 36 x 8 poses of one avatar. */
export const artOf = (name) => (memo[name] ??= Object.fromEntries(Object.entries(POSES).map(([id, list]) => [id, list.map((f, i) => (posed(name, id, i, { ...REST, ...f, ...shared(id, i), ...HERO[name](id, i) })))])));
export const drawOf = (name) => frame(AVATARS[name]);
export const gallerySheet = (name) => sheetSvg(ACTIONS, { art: artOf(name), draw: drawOf(name), defs: "" });

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [, , name, out] = process.argv;
  if (!AVATARS[name] || !out) throw new Error(`node tools/make-sheets/gallery.mjs ${Object.keys(AVATARS).join("|")} out.png`);
  renderPng(gallerySheet(name), SHEET_W, SHEET_H, path.resolve(out));
}
