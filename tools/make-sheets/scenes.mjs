// What makes each of the twenty gallery avatars itself: how its face, ears, trunk or screen act, and
// the small things around it, for every action. Nobody has hands: the face does the acting, and
// everybody faces you. gallery.mjs draws the first ten and soft.mjs the second ten.
//
// Things are lists such as ["idea", x, y, ["?", colour]]; `put` in props.mjs draws them. "on" moves
// with the body, "behind" and "front" stay where they are.

export const wave = (i, cycles = 1, shift = 0) => Math.sin((i / 8) * Math.PI * 2 * cycles + shift);
const HAPPY = ["success", "celebrate", "proud", "friend", "pop-in", "love"];
const DESK = ["work", "focus", "start-work", "sleepy-owl", "reading"];
const LOW = ["sleep", "fall-asleep"];

const zz = (i, x, y, c) => [["zz", x + 4 * wave(i), y + 8 - i * 2, c]];
const stars = (i, c, spots) => spots.map(([x, y, k], n) => ["spark", x, y - 5 * wave(i, 1, n * 2), k * (0.85 + 0.3 * wave(i, 2, n * 2)), c]);
const bang = (i, x, y, c, k = 1.25) => [["pop", "!", x, y - 7 * Math.abs(wave(i, 2)), k * (1 + 0.08 * wave(i, 2)), c]];
/** The thought: dots first, then what it is about. */
const idea = (i, x, y, what) => [["idea", x, y - 3 * wave(i), i < 3 && what[0] !== "..." ? ["...", what[1] ?? "#5d4a44"] : what]];

// ---------- the first ten: poses for gallery-kit.mjs ----------

const STARS = [[24, 90, 1.1], [380, 70, 1.2], [404, 140, 0.7]];
const FIRST = {
  quackers: { star: "#ffb02e", bang: [22, 66, "#ff9d2e"], z: [338, 40, "#c98a2c"], think: (i) => idea(i, 366, 20, ["?", "#e2574c"]), run: { mouth: "small" } },
  yuzu: { star: "#ffd25e", bang: [22, 66, "#ff9d2e"], z: [338, 20, "#7a4a2a"], think: (i) => idea(i, 366, 24, ["...", "#38200f"]), thinks: { eyes: "half" }, run: { eyes: "wide", mouth: "cat" } },
  lotl: { star: "#8fe8f2", bang: [200, 14, "#f2467f", 1], z: [338, 26, "#a5174f"], think: (i) => [[330, 70, 8], [352, 38, 13], [372, -10, 20]].map(([x, y, r], n) => ["bubble", x + 3 * wave(i, 1, n), y - 5 * wave(i, 1, n * 2), r]), run: { mouth: "wide" } },
  wisp: { star: "#4dfff0", bang: [22, 66, "#ff9d5c"], z: [338, 40, "#6d4bff"], think: (i) => idea(i, 372, 14, ["...", "#6d4bff"]), thinks: { eyes: "half" }, run: { eyes: "half", mouth: "smile" } },
  ember: { star: "#ffb02e", bang: [22, 66, "#ffb02e"], z: [346, 16, "#a81c3c"], think: (i) => [["puff", 338 + 2 * wave(i), 26 - 2 * i, 0.5 + 0.03 * i], ["puff", 372 - 3 * wave(i), -8 - 2 * i, 0.8 + 0.03 * i]], thinks: { eyes: "half", brow: "angry", mouth: "flat" }, run: { mouth: "smile" } },
  glitch: { star: "#ffe45c", bang: [22, 66, "#ff9d3c"], z: [364, 56, "#3b2a7a"], think: () => [], run: { mouth: "smile" } },
  tapi: { star: "#ffb6cf", bang: [22, 66, "#ff7da6"], z: [346, 40, "#8a4520"], think: (i) => [["pop", "?", 356, 50 - 4 * wave(i), 0.9, "#8a4520"]], run: { mouth: "cat" } },
  spike: { star: "#ffd23f", bang: [22, 66, "#ff6fa8"], z: [336, 30, "#1f6a4c"], think: (i) => idea(i, 366, 26, ["...", "#12352c"]), thinks: { eyes: "half", brow: "" }, run: { mouth: "flat" } },
  zero: { star: "#3dffc0", bang: [22, 66, "#3dbfa0"], z: [342, 24, "#6b3fe0"], think: (i) => idea(i, 374, 8, ["...", "#2c3a72"]), thinks: { eyes: "half" }, run: { mouth: "side" } },
  hana: { star: "#ffc136", bang: [20, 40, "#e8304a", 1.05], z: [352, 0, "#8a3fae"], think: (i) => idea(i, 384, -14, ["?", "#e8304a"]), thinks: { brow: "" }, run: { mouth: "smile" } },
};
export const FIRST_IDS = Object.keys(FIRST);

const HOURGLASS = (i) => {
  const left = 3 - Math.min(3, i >> 1), fall = i % 2 ? 4.4 : 4.9;
  return [["#5dffa8", [[4, 1, 8], [5, 2, 6], [6, 3, 4], [7, 4, 2], [7, 5.5, 2], [6, 7, 4], [5, 8, 6], [4, 9, 8]]], ["#ffe45c", [[7, fall, 1, 1], [5.5 + (3 - left) * 0.5, 2, left + 2, 0.8], [8 - (4 - left) / 1, 8.2, (4 - left) * 2, 0.8]]]];
};
// Reading, the way Mochi and Slime do it: round glasses, the same laptop, and the eyes follow the lines.
const READ = [{ lx: -4 }, { lx: -1 }, { lx: 3, brow: "soft" }, { lx: 5, brow: "soft" }, { eyes: "closed" }, { lx: -1, ly: 5, fy: 4 }, { eyes: "shine", mouth: "smile", blush: 0.95 }, { lx: -3 }];
const CALM = { wisp: "half", ember: "half", yuzu: "wide" };
const FOUND = { yuzu: { eyes: "wide" }, spike: { mouth: "side", glad: true }, wisp: { mouth: "side" }, zero: { eyes: "happy", glad: true }, glitch: { eyes: "happy", blush: 0.6 } };

/** One of the first ten in one frame. pose is what everybody does there; the result changes it. */
export function firstScene(id, action, i, pose) {
  const me = FIRST[id], p = { L: "none", R: "none", notes: false, mug: false, club: false, tags: "", noplug: true, sign: "", turn: (pose.turn ?? 0) * 0.3 }, on = [], behind = [], front = [];
  const pearl = (x, y, k, how) => { p.nofriend = true; on.push(["pearl", x, y, k, how]); };
  const lid = pose.closed ? "shut" : pose.laptop ? "open" : null;
  if (action === "error") return { p: { L: "none", R: "none", notes: false, noplug: true, turn: 0, ...(id === "lotl" || id === "tapi" ? { eyes: pose.eyes === "open" ? "shine" : pose.eyes, brow: "worried" } : {}) }, on, behind, front };
  if (["spike"].includes(id) && ["idle", "friend", "talk", "proud"].includes(action)) p.sign = "no";
  if (id === "hana" && (HAPPY.includes(action) || action === "idle") && !(action === "pop-in" && i < 2)) behind.push(["club", 330, 330, 14 + 2 * wave(i), 0.9]);

  if (action === "think") {
    Object.assign(p, { brow: "soft", mouth: "small", fr: 4 + 2 * wave(i), ly: -3, ...me.thinks });
    if (pose.eyes === "closed") p.eyes = "closed";
    if (id === "glitch") Object.assign(p, { noface: true, fr: 4 * wave(i), pix: HOURGLASS(i) });
    if (id === "lotl") p.gills = 8 + 4 * wave(i);
    if (id === "tapi") pearl(296, -18 + 5 * wave(i), 0.9);
    front.push(...me.think(i));
  }
  if (DESK.includes(action)) {
    if (action === "work") Object.assign(p, me.run, { eyes: pose.eyes === "half" ? "closed" : me.run.eyes ?? "open", mouth: me.run.mouth, lx: pose.lx * 0.7, ly: 3, brow: "" });
    if (action === "focus") Object.assign(p, { mouth: pose.mouth === "tongue" ? "side" : pose.mouth });
    if (action === "sleepy-owl" && pose.mouth === "pout") p.eyes = "tight";
    if (action === "reading") Object.assign(p, { eyes: CALM[id] ?? "open", mouth: "small", brow: "", blush: 0.6, lx: 0, ly: 3, glasses: true, ...READ[i] }, i === 6 ? FOUND[id] : null);
    if (id === "lotl") p.gills = (action === "work" ? -6 : 4) + 5 * wave(i);
    if (id === "yuzu" && lid) { Object.assign(p, { laptop: false, closed: false }); on.push(["desk", 340, "#5e6f8e", ["star", "#ffd36b"], 0.82, lid === "shut" ? 0.08 : 1]); }
    if (id === "tapi" && lid === "open") pearl(262, 288 - (action === "work" ? 3 * Math.abs(wave(i, 2)) : 0), 0.78);
    if (action === "work") {
      if (id === "wisp") on.push(["note", 366 + 4 * wave(i), 84 - 3 * i, "#4dfff0"]);
      if (id === "ember") on.push(["puff", 116 - 2 * (i % 4), 238 - 5 * (i % 4), 0.3 + 0.06 * (i % 4)], ["puff", 284 + 2 * (i % 4), 238 - 5 * (i % 4), 0.3 + 0.06 * (i % 4)]);
      if (id === "lotl") on.push(["bubble", 30, 86 - 4 * i, 10], ["bubble", 46 + 3 * wave(i), 50 - 5 * (i % 4), 7]);
      if (id === "spike") on.push(["memo", 286, 112, 8 + 3 * wave(i)]);
    }
    // Glitch is the computer: everything runs on its own screen.
    if (id === "glitch") {
      Object.assign(p, { laptop: false, closed: false });
      if (action === "work" || action === "focus") Object.assign(p, { jog: i, lx: (i - 4) * 0.55, step: i % 2 ? 0.35 : -0.35, ly: 1 });
      else if (action === "start-work") Object.assign(p, i < 3 ? { file: 1 } : { jog: i - 3, step: i % 2 ? 0.35 : -0.35 });
      else p.file = i < 4 ? 1 : 2;
    }
  }
  if (action === "searching") Object.assign(p, { glass: [6 * wave(i), 4 * wave(i, 1, 1)], lx: 2 * wave(i), brow: id === "spike" ? "" : "soft", mouth: id === "ember" ? "smile" : pose.mouth }, id === "lotl" ? { gills: -20 + 4 * wave(i) } : null);
  if (action === "wait") {
    Object.assign(p, { eyes: i === 6 ? "shine" : "wide", brow: id === "hana" ? "angry" : "soft", mouth: id === "yuzu" || id === "wisp" ? "o" : id === "spike" ? "small" : pose.mouth }, id === "spike" ? { eyes: "open" } : null, id === "lotl" ? { gills: -26 + 5 * wave(i, 2) } : null);
    front.push(...bang(i, ...me.bang));
  }
  if (action === "success") {
    Object.assign(p, { drops: 0, toss: id === "quackers" ? 0 : pose.toss });
    front.push(...stars(i, me.star, STARS));
  }
  if (action === "sleep") {
    Object.assign(p, { z: undefined }, id === "yuzu" ? { mouth: "cat", nofruit: true } : null, id === "lotl" ? { gills: 20 + 3 * wave(i) } : null);
    if (id === "quackers") behind.push(["water", 200, 388, 164 + 6 * wave(i)]);
    if (id === "yuzu") on.push(["towel", 200, 146 + 2 * wave(i)]);
    if (id === "ember") front.push(["puff", 330 + i, 66 - 3 * i, 0.3 + 0.04 * i]);
    if (id === "tapi") pearl(338, 378, 0.85, "asleep");
    if (id === "hana") behind.push(["club", 300, 392, 82, 0.72]);
    front.push(...zz(i, ...me.z));
  }
  if (action === "love") p.hold = undefined; // the app draws the heart
  if (action === "celebrate") Object.assign(p, { back: false, turn: 0, fr: [0, -7, 0, 7, 0, 0, -6, 6][i], eyes: i === 2 ? "shine" : pose.eyes ?? "happy" });
  if (action === "daydream" && id === "wisp") behind.push(["moon", 366, 40 + 3 * wave(i), 0.62]);
  return { p, on, behind, front };
}

// ---------- the second ten: poses for soft/stage.js ----------

const FLOWER = [122, 112, 0.95];
const SECOND = {
  bada: { desk: ["#cfd6e4", ["fish", "#7fa6d3"], 1], bang: [24, 60, "#e8705f"], z: [346, 56, "#75698f"], idea: [354, 40, ["fish", "#7fb2d3"]], stars: [[20, 60, 1], [378, 60, 1.05]] },
  puddle: { desk: ["#f3b8ae", ["carrot"], 0.66], bang: [60, 150, "#e8705f"], z: [330, 150, "#b8544c"], idea: [356, 100, ["?", "#b8544c"]] },
  quilt: { desk: ["#d9b08a", ["daisy", "#fdf3dc"], 1], bang: [50, 90, "#e8705f"], z: [334, 110, "#4f7468"], idea: [350, 70, ["...", "#4f7468"]] },
  pippin: { desk: ["#a5cf84", ["leaf", "#fffaf0"], 0.74], bang: [54, 150, "#e8705f"], z: [330, 150, "#b9772a"] },
  berry: { desk: ["#f7c6bf", ["berry"], 0.64], bang: [40, 140, "#e8705f"], z: [330, 140, "#8e3340"], idea: [350, 100, ["?", "#e2574c"]] },
  blub: { desk: ["#bcd4e8", ["drop", "#fffaf0"], 0.68], bang: [54, 170, "#e8705f"], z: [322, 172, "#6d7a92"], idea: [336, 122, ["...", "#6d7a92"]] },
  nimbus: { desk: ["#cfc4e6", ["cloud", "#fffaf0"], 0.6], bang: [44, 150, "#e8705f"], z: [332, 130, "#75698f"], idea: [346, 110, ["?", "#75698f"]], stars: [] },
  socks: { desk: ["#e8b27a", ["bone", "#fff6e6"], 0.92], bang: [30, 60, "#e8705f"], z: [336, 70, "#8a5434"], idea: [362, 30, ["bone", "#d9924f"]] },
  genda: { desk: ["#9fb3e0", ["flower"], 0.9], bang: [36, 76, "#e8705f"], z: [330, 80, "#5f6d92"], idea: [354, 48, ["?", "#5f6d92"]], stars: [] },
  pocket: { desk: ["#e6b98a", ["seed", "#f5ead2"], 0.92], bang: [38, 130, "#e8705f"], z: [330, 130, "#9a5b33"], idea: [352, 96, ["seed", "#f5ead2"]] },
};
export const SECOND_IDS = Object.keys(SECOND);
const DOWN = "M202,214 C202,244 201,262 202,284", UP = "M202,214 C202,262 226,286 262,276 C296,264 300,226 296,196";
const glance = [{ look: -4 }, { look: -1 }, { look: 3, mood: "lift" }, { look: 5, mood: "lift" }, { mood: "closed" }, { look: -1, turn: [0, 9] }, { mood: "happy" }, { look: -3 }];

/** Small parts that are theirs alone: ears, leaf, trunk, tongue, seed. */
const PARTS = {
  puddle(action, i, on, p) {
    const s = 4 * wave(i), ears = (a, b = a, x = 42) => [[200 - x, 234, -a - s], [200 + x, 234, b + s]];
    if (action === "error") return { flat: 1, ears: [[104, 350, -84 - s], [296, 350, 84 + s]] };
    const laid = { sleep: 1, "fall-asleep": i / 7, "wake-up": Math.max(0, 1 - i / 3), bye: Math.max(0, (i - 3) / 4) }[action];
    if (laid) return { ears: [[158 - 18 * laid, 234 + 6 * laid, -14 - 62 * laid - s / 2], [242 + 18 * laid, 234 + 6 * laid, 14 + 62 * laid + s / 2]] };
    const xt = { ears: action === "think" ? ears(16, 52) : action === "wait" || action === "searching" || action === "notice" ? ears(3) : HAPPY.includes(action) ? ears(24 + 12 * wave(i, 2)) : action === "petted" || action === "worried" ? ears(52) : action === "landing" && i < 3 ? ears(50) : ears(14) };
    return p.desk ? { ...xt, nofeet: 1 } : xt;
  },
  pippin(action, i, on, p) {
    if (action === "error") return { tip: 9 + 2 * wave(i), weep: 1 };
    if (action === "hatched") return { noleaf: 1 };
    return { tip: action === "think" ? 4 : LOW.includes(action) ? 7 : 0, ...((action === "success" || action === "celebrate") && p.up > 4 ? { leafUp: 1, tip: -8 } : {}) };
  },
  nimbus: (action) => (action === "error" ? { grey: 1, droop: 1, rain: 1 } : {}),
  socks(action, i) {
    if (action === "error") return { sad: 1 };
    const up = ["wait", "searching", "success", "celebrate", "proud", "talk"].includes(action) || (["friend", "notice", "pop-in"].includes(action) && i > 1) || (action === "wake-up" && i > 5);
    return { ...(up ? { earsUp: 1 } : {}), ...(["work", "success", "walk", "ball"].includes(action) ? { tongue: 1 } : {}) };
  },
  genda(action, i, on) {
    if (["error", "picked-up", "landing"].includes(action)) return undefined;
    if (action === "idle" || action === "wait" || HAPPY.includes(action)) {
      if (action !== "success") on.push(["flower", action === "wait" ? 308 : 296, (action === "wait" ? 158 : 168) + 2 * wave(i), action === "wait" ? 1.4 : 1.25]);
      return { up: 1, trunk: UP };
    }
    if (action !== "hatched") on.push(["flower", ...FLOWER]);
    return { trunk: DOWN };
  },
  pocket(action, i, on) {
    if (["error", "picked-up"].includes(action)) return undefined;
    if (["idle", "friend", "pop-in", "proud", "talk"].includes(action)) on.push(["seed", 200, 122, 3 * wave(i), 1.15]);
    if (action === "success" || action === "celebrate") on.push(["seed", 200, 122, 0], ["seed", 200 + 2 * wave(i, 2), 86, 8, 0.92], ["seed", 202 - 4 * wave(i, 2), 54, -6, 0.84]);
    return { noseed: 1 };
  },
};

/** What each of the second ten does when something breaks. */
const BROKE = {
  puddle: (i) => ({ p: { k: 0.94, mood: i === 4 ? "closed" : "sad", mouth: "wob", h: 1 + 0.05 * wave(i) } }),
  pippin: (i) => ({ p: { mood: i === 4 ? "closed" : "sad", mouth: i > 4 ? "sad" : "o", h: 1 + 0.015 * wave(i) }, front: [[52, 190], [34, 260], [62, 326], [342, 190], [364, 262], [338, 328]].map(([x, y], n) => ["rain", x - ((i + n * 3) % 8) * 1.4, y - 20 + ((i + n * 3) % 8) * 5]) }),
  berry: (i) => ({ p: { mood: i === 5 ? "closed" : "sad", mouth: "wob", h: 0.95 + 0.012 * wave(i, 2), dx: i % 2 ? 1.5 : -1.5 }, on: [["drop", 272, 276 + 4 * i, 0.8]], front: [["leaf", [120, 104, 74, 60, 84, 84, 84, 84][i], [180, 226, 268, 310, 352, 366, 366, 366][i], [0, -30, 10, -50, -30, -70, -70, -70][i]]] }),
  blub: (i) => ({ p: { mouth: i % 4 === 3 ? "wob" : "sad", h: [1, 0.97, 1, 0.96, 0.93, 0.96, 1.02, 1][i], dx: i % 2 ? 1.5 : -1.5 }, behind: [["water", 200, 374, 156 + 2 * i]], on: [["drop", 136, 290 + 4 * (i % 5), 1.1], ["drop", 266, 290 + 4 * ((i + 2) % 5), 1]] }),
  nimbus: (i) => ({ p: { mood: i === 4 ? "closed" : "sad", mouth: "sad", up: 22 + 4 * wave(i) }, front: [[64, 340], [108, 356], [156, 362], [244, 362], [292, 356], [336, 340]].map(([x, y], n) => ["rain", x - ((i + n * 3) % 8), y - 18 + ((i + n * 3) % 8) * 4]) }),
  socks: (i) => ({ p: { mood: i === 4 ? "closed" : "sad", mouth: i === 3 || i === 7 ? "wob" : "sad", rot: 2 * wave(i), h: 0.98 + 0.012 * wave(i, 2) }, on: [["drop", 292, 206 + 5 * i, 0.9]] }),
};
/** Colours that show on the white of a cloud. */
const DREAM = { daisy: "#f29bb0", leaf: "#8fbf6c", drop: "#7fb2d3", cloud: "#b9add6", bone: "#d9924f" };
const SPARKS = [[34, 120, 1.05], [368, 96, 1.15], [384, 160, 0.7]];

/** One of the second ten in one frame: the finished pose, given what everybody does there. */
export function secondScene(id, action, i, pose) {
  const me = SECOND[id], broke = action === "error" ? BROKE[id]?.(i) : null, on = [...(broke?.on ?? [])], behind = [...(broke?.behind ?? [])], front = [...(broke?.front ?? [])];
  const p = { ...pose, ...broke?.p };
  if (p.desk) {
    const [c, mark, k] = me.desk;
    p.turn = [0, 5];
    front.push(["desk", 390, c, mark, k, p.desk]);
  }
  if (action === "work") p.look = [-2, 0, 2, 3, 0, 1, 0, -1][i];
  if (action === "work" && ["blub", "quilt", "nimbus"].includes(id) === false && i === 6) p.mood = "happy";
  if (action === "reading") Object.assign(p, { mood: "open", mouth: undefined }, glance[i]);
  if (action === "think") {
    p.fx = [];
    if (id === "bada") p.mouth = undefined;
    if (me.idea) front.push(...idea(i, ...me.idea));
    if (id === "pippin") front.push(["drop", 322, 216 + 5 * i, 1.1], ["drop", 334, 256 + 5 * ((i + 4) % 8), 0.9], ["drop", 74, 226 + 5 * ((i + 2) % 8), 0.9]);
  }
  if (action === "daydream") {
    const [, [what, c]] = me.desk, [x, y] = me.idea ?? [350, 104];
    p.fx = [];
    front.push(["idea", x, y + 3 * wave(i), i < 2 || i === 7 ? ["...", "#75698f"] : [what, DREAM[what] ?? c ?? ""]]);
  }
  if (action === "wait") { p.fx = []; front.push(...bang(i, ...me.bang)); }
  if (action === "sleep") { p.fx = []; front.push(...zz(i, ...me.z)); }
  if (action === "success") {
    p.fx = [];
    behind.push(...stars(i, "#ffd873", me.stars ?? SPARKS));
    if (id === "nimbus") behind.push(["rainbow", 236]);
    if (id === "puddle") { p.up = [0, 26, 46, 8, 0, 26, 0, 0][i]; behind.push(["shade", 200, 384, 104 - p.up * 0.5]); }
    if (id === "blub") on.push(["ball", 200, 144 - [0, 4, 14, 24, 10, 0, 4, 0][i], 1]);
    if (id === "genda") for (const [n, [x, y]] of [[250, 120], [290, 96], [330, 120], [352, 170], [318, 74], [270, 60], [224, 70]].entries()) front.push(["petal", x + (x - 280) * 0.05 * i, y - 14 * Math.sin((i / 7) * Math.PI) + 3 * i, n * 50 + 20 * i]);
  }
  if (action === "sleep" && id === "blub") on.push(["bubble", 222, 296, 14 + 4 * wave(i)]);
  if (action === "sleep" && id === "pocket") front.push(["seed", 330, 366, 60]);
  if (id === "blub" && !p.glass && !p.mag && (p.mood === "open" || p.mood === "wide")) p.mood = undefined; // its own big eyes
  const xt = PARTS[id]?.(action, i, on, p);
  if (id === "nimbus" && !["error", "landing", "picked-up", "idle"].includes(action) && !p.desk) p.up = (p.up ?? 0) + 6 + 3 * wave(i);
  return { ...p, ...(xt ? { xt } : {}), ...(on.length ? { on } : {}), ...(behind.length ? { behind } : {}), ...(front.length ? { front } : {}) };
}
