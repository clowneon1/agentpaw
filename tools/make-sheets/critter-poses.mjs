// What Slime and Claude do in each frame of the 36 actions, 8 frames each, in the order described
// in app/src/actions.ts. One library for both: critters.mjs turns each pose into jelly or limbs.
// Each frame lists only what differs from REST in critters.mjs.
//
// Motion stays small: breathing and swaying follow a sine, so loops have no seam, and only
// hops, landings and celebrations move more than a few pixels.

/** A sine over the 8 frames: -1 to 1, back at its start after frame 8. */
const wave = (i, cycles = 1, shift = 0) => Math.sin((i / 8) * Math.PI * 2 * cycles + shift);
/** Every frame: the base pose, then the movement, then what is special about the frame. */
const play = (base, move, frames) => frames.map((f, i) => ({ ...base, ...move(i), ...f }));
const still = () => ({});
const breathe = (size) => (i) => ({ sq: 1 + size * wave(i), fy: -1.5 * wave(i) });

const ASLEEP = { rest: 1, eyes: "closed", mouth: "small" };
const DESK = { laptop: true, L: "key", R: "key", ly: 3 };
/** Typing: the arms take turns and the body nods along. */
const typing = (i) => ({ sq: 1 + 0.012 * wave(i, 1), fy: 1.2 * wave(i, 1), [i % 2 ? "L" : "R"]: "keyUp" });

export const ART = {
  // ---- Page A ----
  idle: play({}, breathe(0.022), [
    {}, { lx: 1 }, { lx: 2 }, { eyes: "half", lx: 1 }, { eyes: "closed" }, { lx: -1 }, { lx: -2 }, { lx: -1 },
  ]),
  "fall-asleep": [
    { eyes: "half", mouth: "small", sq: 0.99 },
    { eyes: "tight", mouth: "yawn", sq: 1.05, fy: -3 },
    { eyes: "half", mouth: "o", sq: 1.02, fr: 3 },
    { eyes: "half", mouth: "small", rest: 0.2, fy: 4, fr: 5 },
    { eyes: "half", mouth: "small", rest: 0.5, fy: 4, fr: 3 },
    { eyes: "half", mouth: "small", rest: 0.8, fy: 2 },
    { ...ASLEEP, rest: 0.95 },
    { ...ASLEEP, mouth: "smile", blush: 0.85 },
  ],
  sleep: play(ASLEEP, (i) => ({ sq: 1 + 0.028 * wave(i), fy: -wave(i), z: i / 8 }), [
    {}, { blush: 0.7 }, { mouth: "smile", blush: 0.8 }, { mouth: "smile", blush: 0.8 }, { mouth: "o", blush: 0.7 }, { mouth: "o" }, {}, {},
  ]),
  "wake-up": [
    { ...ASLEEP },
    { ...ASLEEP, rest: 0.9, eyes: "peek" },
    { rest: 0.6, eyes: "half", mouth: "flat" },
    { rest: 0.25, eyes: "closed", R: "eye", mouth: "small", fr: -3 },
    { sq: 1.07, eyes: "tight", mouth: "yawn", L: "high", R: "high", fy: -3 },
    { sq: 1.04, eyes: "happy", mouth: "grin", L: "up", R: "up", fy: -2 },
    { sq: 0.98, eyes: "half" },
    { sq: 1.01, eyes: "shine", mouth: "grin" },
  ],
  think: play({ eyes: "wonder", brow: "soft", mouth: "o", R: "chin", lx: 1, ly: -1 },
    (i) => ({ lean: 4 + 2 * wave(i), fr: 4 + 2 * wave(i), sq: 1.01 + 0.012 * wave(i, 1, 1) }), [
      {}, { lx: 2 }, { lx: 2, mouth: "small" }, { mouth: "small" }, { eyes: "closed", mouth: "small" }, { lx: -1 }, { lx: -2 }, { lx: -1 },
    ]),
  "pop-in": [
    { sq: 0.72, eyes: "wide", mouth: "small" },
    { sq: 0.86, eyes: "wide", mouth: "o" },
    { sq: 1.08, up: 3, mouth: "grin", L: "out", R: "out" },
    { sq: 1.05, up: 12, eyes: "shine", mouth: "laugh", L: "up", R: "up" },
    { sq: 0.92, mouth: "open", L: "out", R: "out" },
    { sq: 1.02, R: "waveA", mouth: "laugh" },
    { R: "waveB", eyes: "happy", mouth: "grin", lean: 2 },
    { eyes: "shine", mouth: "grin" },
  ],
  work: play(DESK, typing, [
    {}, { mouth: "small" }, { lx: 1, mouth: "small" }, { lx: 2 }, { eyes: "half", lx: 1 }, { mouth: "tongue", lx: -1 }, { mouth: "tongue", lx: -2 }, { lx: -1 },
  ]),
  bye: [
    {},
    { R: "waveA", mouth: "grin" },
    { R: "waveB", eyes: "happy", mouth: "grin", lean: 2 },
    { eyes: "tight", mouth: "yawn", sq: 1.03 },
    { eyes: "half", turn: 0.5, rest: 0.25, mouth: "small" },
    { eyes: "half", turn: 0.25, rest: 0.6, mouth: "small" },
    { ...ASLEEP, rest: 0.9 },
    { ...ASLEEP, mouth: "smile", blush: 0.85 },
  ],
  wait: play({ eyes: "shine", mouth: "open" }, still, [
    { R: "up" },
    { R: "waveA", sq: 0.97, brow: "soft" },
    { R: "waveB", up: 5, sq: 1.03, brow: "soft" },
    { R: "waveA", up: 2, brow: "soft" },
    { R: "up", sq: 0.98, fr: 4, mouth: "smile" },
    { L: "up", R: "up", up: 7, sq: 1.03, mouth: "laugh" },
    { L: "out", R: "waveA", sq: 0.96 },
    { R: "up", sq: 1.01 },
  ]),
  petted: [
    { eyes: "shine", ly: -2, sq: 1.02 },
    { eyes: "half", sq: 0.95, fy: 2 },
    { eyes: "happy", sq: 0.9, fy: 3, blush: 0.95 },
    { eyes: "happy", sq: 0.97, mouth: "grin", blush: 0.95 },
    { eyes: "happy", sq: 0.94, lean: -4, fr: -4, mouth: "grin", blush: 1 },
    { eyes: "happy", sq: 0.94, lean: 4, fr: 4, mouth: "grin", blush: 1 },
    { eyes: "happy", sq: 1.02, lean: 1, mouth: "grin", blush: 1 },
    { eyes: "half", blush: 0.95 },
  ],
  success: play({ eyes: "happy", mouth: "laugh" }, still, [
    { sq: 0.95, mouth: "grin", L: "out", R: "out" },
    { sq: 1.06, up: 8, L: "up", R: "up", drops: 0.35 },
    { sq: 1.04, up: 15, L: "high", R: "high", drops: 0.8 },
    { sq: 0.92, L: "out", R: "out" },
    { sq: 1.01, lean: -3, L: "up", R: "up" },
    { sq: 1.04, up: 7, lean: 3, L: "up", R: "up", drops: 0.5 },
    { sq: 0.95, eyes: "shine", mouth: "grin", L: "out", R: "out" },
    { eyes: "shine", mouth: "grin" },
  ]),
  tickled: play({ blush: 0.95, mouth: "laugh", eyes: "tight" }, still, [
    { eyes: "wide", mouth: "o", up: 5, sq: 1.04 },
    { mouth: "grin", sq: 0.95, L: "belly", R: "belly" },
    { lean: -6, fr: -4, step: 0.6, L: "belly", R: "out" },
    { lean: 6, fr: 4, step: -0.6, L: "out", R: "belly" },
    { eyes: "happy", lean: -8, fr: -6, sq: 0.95, step: 1, L: "belly", R: "up" },
    { sq: 0.88, lean: 2, fy: 2, L: "belly", R: "belly" },
    { eyes: "half", mouth: "open", sq: 1.01 },
    { eyes: "happy", mouth: "grin", tear: 0.3 },
  ]),
  error: play({ brow: "worried", mouth: "pout", sq: 0.96, L: "down", R: "down" }, (i) => ({ fy: 2 + wave(i) }), [
    {},
    { eyes: "half", mouth: "wobble", sq: 0.95 },
    { eyes: "shine", mouth: "wobble", tear: 0.2, sq: 0.94 },
    { eyes: "closed", tear: 0.8, sq: 0.92, fy: 5 },
    { eyes: "closed", mouth: "flat", sq: 0.93, fy: 4 },
    { eyes: "half", mouth: "o", sq: 0.95 },
    { eyes: "shine", ly: -2, tear: 0.4, sq: 0.97 },
    { eyes: "shine", mouth: "small", sq: 0.965 },
  ]),
  "picked-up": play({ hang: 1, L: "down", R: "down" }, (i) => ({ swing: 5 * wave(i), step: wave(i, 1, 1) }), [
    { hang: 0.5, eyes: "wide", mouth: "o" },
    { eyes: "wide", mouth: "o" },
    { eyes: "wide", mouth: "small" },
    { mouth: "small", brow: "soft" },
    { eyes: "closed", mouth: "small" },
    { mouth: "smile" },
    { eyes: "happy", mouth: "smile" },
    { eyes: "happy", mouth: "grin" },
  ]),
  // Two small hops to the right. The app moves the window meanwhile.
  walk: play({ turn: 0.75 }, (i) => {
    const hop = Math.abs(wave(i));
    return { up: 5 * hop, sq: 0.97 + 0.06 * hop, lean: 3 + 2 * wave(i, 2), walk: i / 8 };
  }, [{}, {}, { mouth: "open" }, { mouth: "open" }, {}, { eyes: "happy" }, { eyes: "happy", mouth: "open" }, {}]),
  landing: [
    { up: 14, sq: 1.07, eyes: "wide", mouth: "o", L: "up", R: "up" },
    { sq: 0.78, eyes: "tight", mouth: "flat", L: "out", R: "out" },
    { up: 4, sq: 1.07, eyes: "wide", mouth: "o", L: "out", R: "out" },
    { sq: 0.93, mouth: "small" },
    { sq: 1.02, lean: -4, eyes: "tight", mouth: "small" },
    { lean: 4, sq: 0.99, eyes: "tight", mouth: "small" },
    { lean: -1, eyes: "closed" },
    { mouth: "grin" },
  ],
  hatched: play({ shells: true, hat: true }, (i) => ({ hatR: -6 + 3 * wave(i) }), [
    { eyes: "closed", mouth: "small", sq: 0.9 },
    { eyes: "half", mouth: "o", sq: 0.94 },
    { turn: -0.5, mouth: "open", eyes: "wide", sq: 0.98 },
    { turn: 0.5, mouth: "open", eyes: "wide" },
    { eyes: "shine", mouth: "o", sq: 1.02 },
    { eyes: "half", blush: 1, fr: 3 },
    { R: "waveA", mouth: "open", blush: 0.9 },
    { R: "waveB", eyes: "shine", mouth: "laugh", blush: 0.9, sq: 1.02 },
  ]),
  notice: [
    { ly: 3, turn: -0.4, mouth: "small" },
    { turn: -0.6, eyes: "wide", mouth: "small", sq: 1.03 },
    { turn: -0.2, mouth: "small", brow: "soft", sq: 1.03 },
    { eyes: "wonder", mouth: "o", sq: 1.04 },
    { eyes: "wonder", mouth: "small", fr: 6, lean: 3, sq: 1.02 },
    { eyes: "shine", fr: 3, lean: 1, blush: 0.85 },
    { eyes: "shine", mouth: "grin", blush: 1, sq: 0.98 },
    { R: "waveA", eyes: "happy", mouth: "open", blush: 0.9, sq: 1.02 },
  ],

  // ---- Page B ----
  reading: play({ ...DESK, glasses: true, mouth: "small" }, breathe(0.012), [
    { lx: -3 }, { lx: -1 }, { lx: 2, brow: "soft" }, { lx: 3, brow: "soft" }, { eyes: "closed", R: "brow" }, { lx: -1, fy: 4 }, { eyes: "shine", mouth: "smile" }, { lx: -2, R: "keyUp" },
  ]),
  scratch: [
    { eyes: "half", mouth: "o" },
    { eyes: "tight", mouth: "yawn", sq: 1.05, fy: -3 },
    { eyes: "half", mouth: "small", sq: 0.99 },
    { R: "brow", fr: 4, lean: 2 },
    { R: "brow", eyes: "happy", mouth: "tongue", fr: 7, lean: 4, sq: 0.97 },
    { R: "eye", eyes: "happy", mouth: "tongue", fr: 5, lean: 3, sq: 0.98 },
    { eyes: "closed", fr: -4, lean: -3 },
    { eyes: "happy", mouth: "grin", blush: 0.8 },
  ],
  searching: play({ mouth: "small", eyes: "lens" }, (i) => ({ glass: [-26 + 4 * wave(i), 2 * wave(i, 1, 1)], lx: 2 * wave(i) }), [
    {}, { brow: "soft" }, { brow: "soft" }, {}, { fy: 2, ly: 2 }, { mouth: "o", sq: 1.02 }, { fr: 3, mouth: "side" }, { fr: 1 },
  ]),
  ball: [
    { turn: 0.5, ball: [80, -13], ly: 3, eyes: "wide" },
    { turn: 0.6, ball: [80, -13], sq: 0.88, ly: 2 },
    { turn: 0.5, ball: [78, -20], sq: 1.02, lean: 1, eyes: "shine", mouth: "open", R: "out" },
    { turn: 0.6, ball: [80, -13], up: 6, sq: 1.04, lean: 5, mouth: "laugh" },
    { turn: 0.3, ball: [52, -13], sq: 0.9, eyes: "happy", mouth: "laugh" },
    { hold: "ball", sq: 1.01, mouth: "open", ly: 3 },
    { hold: "ball", eyes: "happy", mouth: "grin", blush: 0.95, sq: 0.97, fy: 2 },
    { hold: "ball", eyes: "shine", mouth: "grin" },
  ],
  focus: play({ ...DESK, band: true, brow: "angry", mouth: "flat" }, typing, [
    {}, { mouth: "tongue" }, { mouth: "tongue", lx: 1 }, { ly: 1, lx: 2 }, { eyes: "half" }, { mouth: "side" }, { eyes: "shine", mouth: "grin", brow: "soft" }, { mouth: "small" },
  ]),
  daydream: play({ eyes: "half" }, (i) => ({ lean: -4 * wave(i), fr: -4 * wave(i) }), [
    {}, { mouth: "small" }, { eyes: "wonder", mouth: "small", ly: -2, blush: 0.8 }, { eyes: "wonder", ly: -2, blush: 0.8 }, { eyes: "closed", blush: 0.9 }, { eyes: "closed", blush: 0.9 }, { mouth: "small" }, {},
  ]),
  "start-work": [
    { closed: true, L: "belly", R: "belly", eyes: "shine", mouth: "grin" },
    { closed: true, L: "key", R: "key", eyes: "wide", mouth: "o", ly: 3 },
    { ...DESK, eyes: "shine", mouth: "laugh" },
    { ...DESK, L: "up", R: "up", eyes: "happy", mouth: "grin", sq: 1.03 },
    { ...DESK, eyes: "happy", lean: -3, sq: 0.98 },
    { ...DESK, L: "keyUp", R: "keyUp", mouth: "small", brow: "soft" },
    { ...DESK, L: "keyUp", mouth: "small" },
    { ...DESK, R: "keyUp", mouth: "grin" },
  ],
  sneeze: [
    { eyes: "half", mouth: "wobble", brow: "worried" },
    { eyes: "tight", mouth: "small", fy: -2, sq: 1.03 },
    { eyes: "tight", mouth: "yawn", fy: -4, sq: 1.07, lean: -2 },
    { eyes: "tight", mouth: "open", fy: 5, sq: 0.86, lean: 3, drops: 0.6 },
    { eyes: "closed", mouth: "flat", fy: 2, sq: 0.97 },
    { eyes: "wide", mouth: "o", sq: 1.02 },
    { eyes: "closed", mouth: "small", R: "mouth" },
    { eyes: "half", mouth: "grin", blush: 1, fr: 3 },
  ],
  phew: [
    { eyes: "half", mouth: "flat", brow: "worried", sq: 1.02 },
    { eyes: "closed", mouth: "flat", R: "brow", sq: 1.02 },
    { eyes: "closed", mouth: "yawn", brow: "worried", sq: 1 },
    { eyes: "closed", mouth: "small", sq: 0.93, fy: 3, L: "down", R: "down" },
    { eyes: "half", sq: 0.94, lean: -2, L: "down", R: "down" },
    { eyes: "half", mouth: "o", sq: 0.96, R: "waveA" },
    { eyes: "happy", mouth: "open", sq: 0.99 },
    { mouth: "smile", sq: 1 },
  ],
  morning: play({ hold: "mug" }, still, [
    { eyes: "half", mouth: "small" },
    { eyes: "tight", mouth: "yawn", sq: 1.03 },
    { eyes: "tight", mouth: "grin", sq: 1.06, R: "high" },
    { eyes: "closed", mouth: "wobble", sq: 1.02, R: "up", lean: 2 },
    { eyes: "closed", mouth: "small", lift: 1, sq: 0.99 },
    { eyes: "happy", blush: 0.95, sq: 0.98, lift: 0.3 },
    { brow: "soft", mouth: "small" },
    { eyes: "shine", mouth: "grin", sq: 1.01 },
  ]),
  worried: play({ brow: "worried", mouth: "pout", L: "belly", R: "belly" }, (i) => ({ sq: 0.97 + 0.012 * wave(i, 2), lean: 1.5 * wave(i) }), [
    {}, { ly: -2 }, { lx: -3, turn: -0.2 }, { lx: -3, turn: -0.25, mouth: "wobble" }, { eyes: "shine", mouth: "small" }, { eyes: "shine", mouth: "smile" }, { eyes: "closed", mouth: "o", sq: 0.95 }, { mouth: "small" },
  ]),
  "sleepy-owl": play({ ...DESK, eyes: "half", mouth: "small" }, still, [
    {},
    { eyes: "closed", sq: 0.94, fy: 4, fr: 3 },
    { eyes: "wide", mouth: "o", sq: 1.04, fy: -2 },
    { eyes: "closed", L: "eye", R: "eye", mouth: "pout" },
    { mouth: "yawn", sq: 1.02 },
    { R: "chin", fr: 6, lean: 3, sq: 0.97 },
    { eyes: "tight", mouth: "flat", lean: -3, fr: -4 },
    { L: "keyUp", mouth: "flat", sq: 0.99 },
  ]),
  proud: play({ mouth: "grin", L: "hip", R: "hip", fy: -3 }, (i) => ({ sq: 1.04 + 0.015 * wave(i) }), [
    {}, { eyes: "happy" }, { eyes: "happy", up: 4 }, { eyes: "closed", mouth: "side", fy: -5 }, { eyes: "peek", mouth: "side", fy: -4 }, { eyes: "wink", fr: 4 }, { eyes: "shine" }, { eyes: "shine", sq: 1.035 },
  ]),
  talk: play({}, (i) => ({ sq: 1 + 0.015 * wave(i, 2), fy: -wave(i, 2) }), [
    { mouth: "open" },
    { mouth: "small", brow: "soft" },
    { mouth: "laugh", R: "out" },
    { mouth: "o", fr: 4, lean: 2 },
    { mouth: "laugh", eyes: "happy" },
    { mouth: "open", L: "out", R: "out" },
    { eyes: "happy", fy: 3, sq: 0.97 },
    { eyes: "shine", mouth: "open", fr: -3, lean: -1 },
  ]),
  celebrate: play({ eyes: "happy", mouth: "laugh" }, still, [
    { L: "high", R: "high", sq: 1.04, up: 2 },
    { turn: 1, L: "out", R: "out", up: 4 },
    { back: true, L: "out", R: "out", up: 6, sq: 1.03 },
    { turn: -1, L: "out", R: "out", up: 4 },
    { L: "high", R: "high", up: 15, sq: 1.06, step: 0.7, drops: 0.8 },
    { L: "out", R: "out", sq: 0.9 },
    { L: "up", R: "out", lean: -5, fr: -4, sq: 1.01, step: 0.5 },
    { L: "high", R: "high", lean: 2, fr: 3, sq: 1.03 },
  ]),
  friend: [
    { turn: 0.4, mouth: "small", lx: 2 },
    { turn: 0.7, eyes: "wide", mouth: "o", lx: 2, sq: 1.03 },
    { turn: 0.7, eyes: "shine", mouth: "laugh", sq: 1.01 },
    { turn: 0.7, R: "waveA", mouth: "laugh", lean: 2 },
    { turn: 0.7, L: "up", R: "waveB", mouth: "laugh", sq: 0.96 },
    { turn: 0.6, L: "up", R: "up", up: 9, sq: 1.05, eyes: "happy", mouth: "laugh" },
    { turn: 0.5, R: "waveA", eyes: "happy", mouth: "grin", sq: 0.97 },
    { turn: 0.1, R: "waveB", mouth: "grin" },
  ],
  comfort: [
    { hold: "tea" },
    { hold: "tea", lift: -0.2, mouth: "open", sq: 0.98 },
    { hold: "tea", eyes: "closed", fy: 3, sq: 0.98 },
    { teaDown: true, turn: -0.3, ly: 3, lean: -2 },
    { teaDown: true, L: "out", R: "out", eyes: "shine", mouth: "open", sq: 1.03 },
    { teaDown: true, L: "out", R: "out", eyes: "happy", mouth: "grin", sq: 0.95, fy: 2 },
    { teaDown: true, L: "belly", R: "belly", eyes: "closed", blush: 0.95, sq: 0.98 },
    { teaDown: true, eyes: "shine", brow: "soft" },
  ],
  love: [
    { blush: 0.9 },
    { eyes: "shine", blush: 0.9, L: "belly", R: "belly", sq: 0.98 },
    { hold: "heart", eyes: "shine", blush: 0.9, sq: 1.01, lift: 0.1 },
    { hold: "heart", eyes: "closed", blush: 1, sq: 1.02, lift: 0.2 },
    { hold: "heart", eyes: "happy", mouth: "grin", blush: 1, sq: 1.02, lift: 0.3 },
    { hold: "heart", eyes: "happy", mouth: "grin", blush: 1, lean: 4, fr: 5, lift: 0.3 },
    { eyes: "happy", blush: 1, R: "mouth", lean: -2, fr: -3, sq: 0.98 },
    { eyes: "shine", mouth: "grin", blush: 1 },
  ],
};
