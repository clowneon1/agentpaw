// The 36 actions of the crayon avatars, 8 poses each. No hands ever touch the body: feelings show in
// the face, in how the body squashes and stretches, and in the few things around it.
//
// h height (1 = normal), lean and press bend the body, rot and flip turn it, up lifts it off the ground,
// mood is the eyes, mouth the mouth, look moves the pupils, sway moves ears, leaf, sock or flower.

export const IDS = ["bada", "puddle", "quilt", "pippin", "berry", "blub", "nimbus", "socks", "genda", "pocket"];
/** Which way the laptop, the mug and the ball are: 1 is right, -1 is left (those who look left). */
const SIDE = { bada: 1, puddle: -1, quilt: 1, pippin: 1, berry: -1, blub: -1, nimbus: -1, socks: 1, genda: 1, pocket: 1 };

const wave = (i, cycles = 1, shift = 0) => Math.sin((i / 8) * Math.PI * 2 * cycles + shift);
const eight = (f) => Array.from({ length: 8 }, (_, i) => f(i));
const pick = (list, i) => list[i] ?? undefined;
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const zs = (i) => [["z", "mark", [6 * wave(i), 6 - i * 2.2], 0.8 + 0.04 * i], ["z", "mark", [26 + 5 * wave(i, 1, 1), -22 - i * 2.2], 0.55 + 0.03 * i]];
const sparks = (i, k = 1) => [["spark", 24 - 4 * wave(i), 150 - 10 * wave(i, 1, 1), k * (0.9 + 0.35 * wave(i, 2))], ["spark", 376 + 4 * wave(i), 120 + 10 * wave(i), k * (0.95 + 0.35 * wave(i, 2, 2))], ["spark", 366, 176 - 8 * wave(i), k * (0.5 + 0.2 * wave(i, 2, 4)), "#ffe7a8"]];
const CONFETTI = [[30, 20, "#f58d98"], [92, -6, "#8fc7e8"], [150, 24, "#ffd873"], [214, -10, "#a5cf84"], [282, 14, "#c9b6ea"], [346, -4, "#f5a45c"], [378, 60, "#8fc7e8"], [18, 96, "#ffd873"], [372, 150, "#f58d98"], [26, 190, "#a5cf84"]];
const confetti = (i) => CONFETTI.map(([x, y, col], n) => ["bit", x + 7 * wave(i, 1, n), y + ((i * 14 + n * 9) % 60), 1.15, col]);
const hearts = (i, n = 2) => [["heart", "mark", [4 * wave(i), 4 - 3 * (i % 4)], 0.9 + 0.05 * (i % 4)], ["heart", "mark", [28, -20 - 3 * (i % 4)], 0.6], ["heart", 40, 120 - 4 * (i % 4), 0.75]].slice(0, n);
const ticks = (i, y = 230) => [["tick", 26, y + 4 * wave(i, 2), 1, 70], ["tick", 34, y - 30, 0.8, 50], ["tick", 374, y - 4 * wave(i, 2), 1, -70], ["tick", 366, y - 30, 0.8, -50]];
const typing = (i) => [["tick", "desk", [112 + 8 * (i % 2), 288 - 4 * (i % 3)], 0.6], ["tick", "desk", [134 - 6 * (i % 2), 280 + 4 * (i % 3)], 0.6]];

const SHARED = {
  idle: (i) => ({ h: 1 + 0.018 * wave(i), sway: wave(i), v: "own", mood: pick([, , , "half", "closed"], i), fx: [] }),
  "fall-asleep": (i) => ({ h: [1, 1.06, 1.02, 0.96, 0.93, 0.9, 0.87, 0.86][i], rot: [0, 0, 1, 3, 0, 0, 0, 0][i], sway: -i / 8, mood: ["half", "tight", "half", "closed", "half", "closed", "closed", "closed"][i], mouth: pick([, "yawn", "o"], i), fx: i > 5 ? zs(i) : [] }),
  sleep: (i) => ({ h: 0.87 + 0.03 * wave(i), mood: "closed", mouth: pick([, , , , "o", "o"], i), sway: 0.5 * wave(i), fx: zs(i) }),
  "wake-up": (i) => ({ h: [0.86, 0.88, 0.92, 0.97, 1.1, 1.05, 0.98, 1][i], rot: [0, 0, -2, 2, 0, i % 2 ? 2 : 0, 0, 0][i], sway: [0, 0, 0, 0, 1, -1, 0.4, 0][i], mood: ["closed", "half", "half", "closed", "tight", "tight", "closed", "open"][i], mouth: pick([, , , , "yawn", "o"], i), fx: i === 0 ? zs(3) : i === 7 ? sparks(1, 0.7) : [] }),
  think: (i) => ({ h: 1 + 0.012 * wave(i), rot: [-3, -4, -3, 0, 2, 4, 2, -1][i], mood: ["open", "open", "open", "half", "half", "open", "wide", "open"][i], look: [-5, -6, 4, 6, 5, 0, 0, -3][i], mouth: ["flat", "flat", "o", "flat", "flat", "smirk", "o", "flat"][i], sway: 0.6 * wave(i), fx: i === 6 ? [["bang", "mark", [4, -2], 0.9]] : i > 2 && i < 6 ? [["ask", "mark", [4, -4 - 2 * (i % 2)], 0.95]] : [["dot", "mark", [-8, 6], 0.8], ...(i > 0 && i < 3 ? [["dot", "mark", [12, -4], 1]] : []), ...(i === 2 ? [["dot", "mark", [34, -16], 1.2]] : [])] }),
  "pop-in": (i) => ({ k: [0.62, 0.8, 0.96, 1, 1, 1, 1, 1][i], h: [0.8, 1.08, 1.03, 1.08, 0.84, 1.02, 1, 1][i], up: [0, 0, 0, 34, 0, 0, 0, 0][i], rot: [0, 0, 0, 0, 0, -6, 6, 0][i], sway: [0, 1, 0, -1, 1, -1, 1, 0][i], mood: ["wide", "wide", "open", "happy", "tight", "happy", "happy", "happy"][i], mouth: pick([, "o", "open", "big", , "open", "open"], i), fx: i > 2 && i < 7 ? sparks(i) : [] }),
  work: (i) => ({ laptop: "open", h: [1, 0.97, 1.01, 0.965, 1, 0.975, 1.015, 0.985][i], rot: [1, 0, 1, 0, 3, 1, 0, 1][i], sway: 0.7 * wave(i, 2), mood: ["open", "open", "half", "open", "closed", "open", "happy", "open"][i], toward: [5, 5, 5, 6, 0, 6, 0, 4][i], mouth: pick([, , "flat", , , "smirk"], i), fx: i === 4 ? [] : typing(i) }),
  bye: (i) => ({ h: [1, 1, 1, 1.05, 1, 0.94, 0.88, 0.86][i], rot: [0, -7, 7, 0, 0, 0, 0, 0][i], flip: i === 4 ? 0.5 : 1, sway: [0, -1, 1, 0, 0, 0, 0, 0][i], mood: ["open", "happy", "happy", "tight", "half", "half", "closed", "closed"][i], mouth: pick([, "open", "open", "yawn"], i), fx: i > 5 ? zs(i) : [] }),
  wait: (i) => ({ h: [1, 1.03, 0.96, 1.05, 0.93, 1.07, 0.92, 1][i], up: [0, 0, 6, 0, 0, 26, 0, 0][i], rot: [0, -6, 6, 0, -5, 0, 0, 3][i], sway: wave(i, 2), mood: ["open", "wide", "wide", "wide", "open", "wide", "open", "open"][i], mouth: pick([, "open", "open", , , "big", "open"], i), fx: [["bang", "mark", [4, -6 - 5 * Math.abs(wave(i, 2))], 1.05 + 0.15 * wave(i, 2)]] }),
  petted: (i) => ({ h: [1.02, 0.95, 0.9, 0.97, 0.94, 0.94, 1, 0.99][i], press: [0, 16, 26, 10, 18, 18, 0, 4][i], lean: [0, 0, 0, 0, -13, 13, 5, 0][i], sway: [0, -0.5, -1, 0, -1, 1, 0.5, 0][i], mood: ["wide", "closed", "happy", "happy", "happy", "happy", "happy", "half"][i], mouth: pick([, , , , , "open"], i), fx: i > 2 ? hearts(i, i > 4 ? 2 : 1) : [] }),
  success: (i) => ({ h: [0.93, 1.09, 1.07, 0.82, 1.02, 1.08, 0.9, 1.01][i], up: [0, 24, 40, 0, 0, 24, 0, 0][i], rot: [0, 0, 4, 0, -5, 0, 0, 2][i], sway: [0, 1, -1, 1, -1, 1, -0.5, 0][i], mood: "happy", mouth: pick([, "big", "big", , "open", "big", "open"], i), fx: [...sparks(i), ...(i > 1 ? hearts(i, 1) : [])] }),
  tickled: (i) => ({ h: [1.05, 0.96, 0.92, 0.94, 0.88, 0.86, 0.98, 1][i], up: i === 0 ? 14 : 0, rot: [0, 3, -8, 8, -11, 9, 2, 0][i], lean: [0, 0, 12, -12, 14, -10, 0, 0][i], sway: i % 2 ? 1 : -1, mood: ["wide", "tight", "tight", "tight", "tight", "tight", "happy", "happy"][i], mouth: ["o", "wob", "big", "big", "big", "open", "open", undefined][i], fx: i > 0 && i < 6 ? ticks(i) : [] }),
  "picked-up": (i) => ({ v: "pick", pull: 1 + 0.022 * wave(i, 1, 1), rot: [0, -2, -3.4, -2, 0.3, 2, 3.4, 2][i], sway: wave(i), mood: i === 5 ? "closed" : "wide" }),
  walk: (i) => ({ h: [0.95, 1.03, 1.04, 0.99, 0.95, 1.03, 1.04, 0.99][i], up: [0, 9, 13, 5, 0, 9, 13, 5][i], rot: [3, 5, 2, -1, -3, -1, 2, 4][i], lean: 7, step: [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7][i], sway: wave(i, 2), mood: i === 5 ? "happy" : "open", ahead: 5 }),
  landing: (i) => ({ v: i === 1 || i === 2 ? "drop" : "x", up: [16, 0, 0, 0, 0, 0, 0, 0][i], h: [1.07, 0.7, 0.8, 1.06, 0.96, 1.015, 0.99, 1][i], sway: [1, -1, -0.5, 0.6, -0.3, 0.2, 0, 0][i], mood: ["wide", "tight", "tight", "wide", "closed", "open", "open", "happy"][i], mouth: pick(["o", "wob", "wob"], i), fx: i === 1 ? [["puff", 24, 366, 0.9], ["puff", 376, 366, 0.9]] : i === 2 ? [["puff", 16, 356, 0.6], ["puff", 384, 356, 0.6]] : [] }),
  hatched: (i) => ({ prop: undefined, k: 0.9, shells: true, shell: [0, 5, -5, 5, 0, 3, -6, 9][i], h: [0.84, 0.9, 0.98, 0.98, 1.04, 0.97, 1, 1][i], rot: [0, 0, -3, 3, 0, 0, -5, 3][i], sway: 0.6 * wave(i), mood: ["closed", "half", "open", "open", "wide", "happy", "happy", "happy"][i], look: [0, 0, -6, 6, 0, 0, 0, 0][i], mouth: pick([, , "o", "o", "open", , "open", "open"], i), fx: i > 5 ? sparks(i, 0.7) : [] }),
  notice: (i) => ({ h: [0.96, 1, 1.02, 1.05, 1.02, 0.97, 1, 1.03][i], up: i === 7 ? 10 : 0, rot: [0, 0, -2, 0, 7, 3, 0, -5][i], sway: [0, 0.4, 0.8, 1, -1, 0, 0.4, -0.8][i], mood: ["closed", "half", "open", "wide", "wide", "happy", "open", "happy"][i], look: [0, -5, -5, 0, 0, 0, 0, 0][i], mouth: pick([, , , "o", , , , "open"], i), fx: i === 3 ? [["bang", "mark", [4, -6], 1]] : i > 5 ? hearts(i, 1) : [] }),
  reading: (i) => ({ laptop: "open", glass: 1, h: [1, 0.985, 1, 0.99, 1.02, 0.96, 1, 1.005][i], rot: [0, 1, 1, 0, -2, 4, 0, 0][i], sway: 0.4 * wave(i), mood: ["open", "open", "open", "half", "closed", "half", "happy", "open"][i], look: [-5, 0, 5, -5, 0, 2, 0, -4][i], mouth: pick([, "flat", "o", "flat", , "flat"], i), fx: [] }),
  scratch: (i) => ({ h: [1, 1.07, 0.98, 0.97, 0.95, 0.94, 1.02, 1][i], rot: [0, 0, 0, 6, 9, 5, -5, 0][i], lean: [0, 0, 0, 0, 7, -7, 8, 0][i], sway: [0, 0, 0, 1, -1, 1, -1, 0][i], mood: ["half", "tight", "half", "open", "happy", "tight", "tight", "happy"][i], mouth: pick(["o", "yawn", , , , "open"], i), fx: i > 3 && i < 7 ? [["tick", "mark", [0, 20 + 5 * (i % 2)], 0.9, -40], ["tick", "mark", [18, 36 - 5 * (i % 2)], 0.8, -70]] : [] }),
  searching: (i) => ({ mag: [[0, 0], [-7, 3], [-3, 5], [8, 1], [4, 9], [0, 3], [2, -2], [3, 0]][i], h: 1 + 0.015 * wave(i, 2), rot: [0, -4, -2, 4, 5, 0, -5, 0][i], sway: 0.6 * wave(i), mood: ["open", "open", "half", "open", "open", "wide", "half", "open"][i], look: [0, -4, -2, 4, 2, 0, -3, 1][i], mouth: pick(["flat", , "flat", , "flat", "o", "flat"], i), fx: i === 5 ? [["bang", "mark", [0, 0], 0.9]] : [] }),
  ball: (i) => ({ prop: ["ball", [150, 146, 160, 172, 150, 140, 138, 146][i], [357, 357, 357, 322, 357, 357, 344, 357][i], i * 45], h: [1, 0.84, 1.03, 1.06, 0.86, 1, 0.96, 1.02][i], up: [0, 0, 4, 22, 0, 0, 0, 0][i], rotAhead: [2, -3, 7, 5, 8, 3, 5, 0][i], sway: i % 2 ? 1 : -1, mood: ["wide", "keen", "open", "happy", "tight", "open", "happy", "happy"][i], toward: 5, mouth: pick([, , "open", "big", , , , "open"], i), fx: i === 3 ? sparks(i, 0.7) : i === 6 ? hearts(i, 1) : [] }),
  focus: (i) => ({ laptop: "open", band: 1, h: [0.98, 0.955, 0.985, 0.95, 0.98, 0.955, 1.04, 0.97][i], rotAhead: [3, 4, 3, 4, 3, 5, 0, 4][i], sway: wave(i, 4, 1), mood: i === 6 ? "happy" : "keen", toward: 5, mouth: ["flat", "flat", "o", "flat", "flat", "smirk", "open", "flat"][i], fx: [...typing(i), ["tick", "desk", [152, 292 + 5 * (i % 2)], 0.7], ...(i === 6 ? [["spark", "desk", [150, 262], 0.9]] : [])] }),
  daydream: (i) => ({ h: 0.985 + 0.015 * wave(i, 1, 1), lean: 13 * wave(i), rot: 3 * wave(i), sway: wave(i, 1, -0.6), mood: ["half", "half", "open", "half", "closed", "closed", "closed", "half"][i], look: [0, -3, -5, 4, 0, 0, 0, 0][i], fx: [["puff", "mark", [6, -4 - 3 * wave(i)], 1.15], ["dot", "mark", [-14, 24], 0.7], ...(i > 2 && i < 7 ? [["heart", "mark", [4, -4 - 3 * wave(i)], 0.45]] : [])] }),
  "start-work": (i) => ({ laptop: ["shut", "half", "open", "open", "open", "open", "open", "open"][i], h: [0.97, 1.02, 1.03, 1.08, 0.94, 1.01, 0.97, 1][i], rot: [0, 0, 0, 0, -4, 3, 1, 0][i], sway: [0, 0.5, 1, 0, -1, 1, 0.5, -0.5][i], mood: ["open", "wide", "happy", "tight", "happy", "keen", "open", "happy"][i], toward: 5, mouth: pick([, "o", "open", "o", , "flat"], i), fx: i === 2 ? [["spark", "desk", [150, 264], 0.9]] : i > 5 ? typing(i) : [] }),
  sneeze: (i) => ({ h: [1, 1.04, 1.09, 0.8, 0.93, 1.04, 0.99, 1][i], rotAhead: [0, -3, -6, 9, 4, 0, 0, 0][i], sway: [0, 0, 0.5, -2, 1, 0, 0, 0][i], mood: ["half", "closed", "tight", "tight", "closed", "wide", "closed", "happy"][i], mouth: pick(["wob", "o", "yawn", "big", "flat", "o"], i), fx: i === 3 ? [["drop", "face", [44, 14], 1.2], ["drop", "face", [62, 0], 1], ["drop", "face", [66, 24], 0.8], ["drop", "face", [84, 10], 0.7]] : [] }),
  phew: (i) => ({ h: [1.03, 1.02, 1.05, 0.93, 0.9, 0.93, 1, 0.985][i], rot: [0, 4, 0, 0, 0, -3, 2, 0][i], sway: [0, 0, 0, -1, -0.6, 0.6, 0, 0][i], mood: ["half", "closed", "tight", "closed", "closed", "half", "happy", "happy"][i], mouth: pick(["flat", "flat", "o", "o", , , "open"], i), fx: i < 3 ? [["sweat", "mark", [-4, 22 + 6 * i], 1]] : i < 5 ? [["puff", "face", [64 + 12 * (i - 3), 6], 0.9 - 0.2 * (i - 3)]] : [] }),
  morning: (i) => (i === 4 ? { sip: true, mood: "closed", h: 0.98, rot: -3 } : { prop: ["mug", 150, 360 - (i === 3 ? 3 : 0), i === 3 ? 6 : 0], h: [0.95, 1.05, 1.11, 0.96, 1, 1.02, 1, 1.01][i], rot: [0, 0, -3, 3, 0, 0, 0, 3][i], sway: [0, 0, 1, -1, 0, 0, 0.4, 0][i], mood: ["half", "tight", "tight", "closed", "closed", "happy", "open", "happy"][i], mouth: pick([, "yawn", "yawn", "wob", , "o"], i), fx: i === 7 ? sparks(i, 0.7) : [] }),
  worried: (i) => ({ h: [0.96, 0.97, 0.94, 0.95, 0.99, 0.97, 0.92, 0.95][i], dx: i % 2 ? 2.5 : -2.5, rot: [0, -2, 2, 0, 0, 1, 0, 0][i], sway: -0.6 + 0.4 * wave(i, 2), mood: ["sad", "sad", "sad", "tight", "sad", "sad", "closed", "sad"][i], look: [0, -4, 5, 0, 0, 0, 0, 2][i], mouth: ["wob", "flat", "sad", "wob", "o", "wob", "sad", "sad"][i], fx: [["sweat", "mark", [-4, 14 + 4 * (i % 4)], 0.95]] }),
  "sleepy-owl": (i) => ({ laptop: "open", h: [0.97, 0.9, 1.07, 0.96, 0.95, 0.9, 1, 0.97][i], up: i === 2 ? 8 : 0, rotAhead: [2, 9, 0, -2, 0, -6, 5, 2][i], sway: [0, -1, 1.5, 0, 0, -0.6, 1.5, 0][i], mood: ["half", "closed", "wide", "tight", "half", "closed", "tight", "half"][i], toward: 4, mouth: pick(["flat", , "o", "wob", "yawn", , "wob", "flat"], i), fx: i === 1 || i === 5 ? zs(i) : i === 2 ? [["bang", "mark", [4, -4], 0.9]] : i === 7 ? typing(i) : [] }),
  proud: (i) => ({ h: [1.05, 1.06, 1.09, 1.07, 1.05, 1.06, 1.1, 1.05][i], up: i === 2 ? 8 : 0, rot: [-2, -3, 0, -5, -4, 3, -3, -1][i], sway: 0.6 * wave(i), mood: ["closed", "happy", "happy", "closed", "half", "wink", "happy", "closed"][i], mouth: ["smirk", "smirk", "open", "smirk", "smirk", "smirk", "open", "smirk"][i], fx: sparks(i, 0.8) }),
  talk: (i) => ({ h: [1.01, 0.985, 1.03, 0.98, 1.02, 1.03, 0.97, 1.01][i], rot: [0, 0, -4, 4, 0, 5, 0, -2][i], sway: 0.8 * wave(i, 2), mood: ["open", "open", "wide", "open", "happy", "open", "closed", "open"][i], mouth: ["open", "flat", "big", "o", "big", "open", undefined, "open"][i], fx: i % 2 || i === 4 ? [["tick", "mark", [-2, 18], 0.8, 40], ["tick", "mark", [12, 38], 0.8, 70]] : [["tick", "mark", [6, 14], 0.95, 40], ["tick", "mark", [20, 36], 0.95, 70]] }),
  celebrate: (i) => ({ h: [1.05, 1, 1, 1, 1.09, 0.84, 1.02, 1.06][i], up: [6, 8, 12, 8, 42, 0, 0, 10][i], flip: [1, 0.55, -0.98, 0.55, 1, 1, 1, 1][i], rot: [0, 0, 0, 0, 0, 0, -9, 7][i], sway: [1, -1, 1, -1, 1, -1, 1, -1][i], mood: i === 6 ? "wink" : "happy", mouth: ["big", "open", "open", "open", "big", "open", "open", "big"][i], fx: confetti(i) }),
  friend: (i) => ({ h: [1, 1.02, 1.05, 1, 1, 1.07, 0.92, 1][i], up: i === 5 ? 28 : 0, rot: [0, 2, 3, -7, 7, 0, -5, 0][i], sway: [0, 0.4, 0.8, -1, 1, 1, -1, 0][i], mood: ["open", "wide", "wide", "happy", "happy", "happy", "happy", "open"][i], look: [6, 6, 6, 0, 0, 0, 0, 0][i], mouth: pick([, "o", "open", "big", "big", "big", "open"], i), fx: i === 2 ? [["bang", "mark", [4, -4], 0.95]] : i > 2 && i < 7 ? [["tick", 376, 210, 0.9, -70], ["tick", 370, 180 + 5 * (i % 2), 0.8, -45], ["heart", "mark", [4, -4 - 3 * (i % 2)], 0.7]] : [] }),
  comfort: (i) => ({ ...(i < 4 ? { prop: ["mug", [150, 122, 118, 146][i], [360, 356, 357, 360][i], 0] } : {}), k: [1, 1, 1, 1, 1, 1.05, 1.06, 1][i], h: [1, 0.98, 0.95, 1, 1.04, 0.95, 0.94, 1.01][i], rot: [0, 3, 0, 0, 0, 4, -3, 0][i], sway: 0.5 * wave(i), mood: ["open", "open", "closed", "happy", "open", "closed", "happy", "open"][i], fx: i > 3 ? hearts(i, i > 4 ? 2 : 1) : [] }),
  love: (i) => ({ h: [1, 0.96, 1.02, 0.97, 1.02, 0.98, 0.95, 1.03][i], rot: [0, 0, 0, 0, 0, 7, -4, 0][i], lean: 5 * wave(i), sway: 0.7 * wave(i), mood: ["open", "closed", "happy", "closed", "happy", "happy", "happy", "wide"][i], mouth: pick([, , , , , , "open", "open"], i), fx: [["heart", "mark", [6, -2 - 2 * (i % 2)], [0.5, 0.8, 1.2, 1.5, 1.75, 1.7, 1.2, 1.4][i]], ...(i > 2 ? [["heart", 34, 150 - 8 * (i % 3), 0.75]] : []), ...(i > 4 ? [["heart", 60, 104 - 8 * (i % 3), 0.55]] : [])] }),
};

// What each of them does when something breaks.
const ERROR = {
  bada: (i) => ({ k: [0.84, 0.9, 0.97, 1, 1, 1, 0.97, 0.9][i], mood: i === 4 ? "closed" : undefined }), // comes closer and stares
  puddle: (i) => ({ h: 1 + 0.07 * wave(i), sway: wave(i) }), // melts
  quilt: (i) => ({ h: 1 + 0.02 * wave(i), look: [0, -8, -8, 0, 8, 8, 0, 0][i], dx: i % 2 ? 1.5 : -1.5 }), // hides, looks around
  pippin: (i) => ({ h: 1 + 0.015 * wave(i), sway: wave(i), rain: (i % 4) / 4 }), // it rains
  berry: (i) => ({ roll: 0.42 * wave(i), dx: 0.42 * wave(i) * 118 }), // rolls away
  blub: (i) => ({ h: [1, 0.97, 1, 0.96, 0.93, 0.96, 1.02, 1][i], dx: i % 2 ? 1.5 : -1.5, rot: [0, 0, 0, 1, 2, 1, 0, 0][i] }), // sobs
  nimbus: (i) => ({ h: 1 + 0.015 * wave(i), rain: (i % 4) / 4, dx: 3 * wave(i) }), // rains
  socks: (i) => ({ h: 1 + 0.012 * wave(i, 2), sway: [0, 1, 1.6, 1, 0, -0.6, -0.8, -0.4][i], rot: [0, 2, 3, 3, 1, 0, -1, 0][i], k: [1, 1.01, 1.04, 1.04, 1.02, 1, 1, 1][i] }), // offers you the sock
  genda: (i) => ({ peek: [0, -18, -52, -52, -40, -8, 6, 4][i], look: [0, 0, 0, 0, 0, -4, 4, 0][i], sway: 0.6 * wave(i), h: [1, 1, 0.97, 0.96, 0.97, 1, 1.01, 1][i] }), // hides behind the flower
  pocket: (i) => ({ h: [1.04, 1, 1.02, 0.98, 0.97, 0.99, 1.01, 1.03][i], dx: i % 2 ? 2.5 : -2.5, mood: i === 4 ? "tight" : undefined }), // dropped everything
};
// Small things that are theirs alone.
const OWN = {
  nimbus: { idle: (i) => ({ mood: undefined, h: 1 + 0.02 * wave(i), up: 4 + 5 * wave(i) }) },
  puddle: { sleep: (i) => ({ h: 0.76 + 0.03 * wave(i) }) },
  bada: { love: (i) => ({ k: 0.94 + 0.012 * i }) },
};

/** All 36 actions of one avatar: { id: [8 poses] }. */
export function movesOf(id) {
  const side = SIDE[id];
  const finish = (action, i, pose) => {
    const { toward, ahead, rotAhead, ...p } = { ...pose, ...OWN[id]?.[action]?.(i) };
    if (toward !== undefined) p.look = toward * side;
    if (ahead !== undefined) p.look = ahead * side;
    if (rotAhead !== undefined) p.rot = rotAhead * side;
    if (action === "walk" && side < 0) p.flip = -1; // everyone walks to the right
    return clean(p);
  };
  const all = Object.fromEntries(Object.entries(SHARED).map(([action, f]) => [action, eight((i) => finish(action, i, f(i)))]));
  all.error = eight((i) => clean({ broke: true, ...ERROR[id](i) }));
  return all;
}
