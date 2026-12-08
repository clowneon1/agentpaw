// Tunable timings and thresholds for the UI. Change values here and reload.
// Production values are in the comments. Test values are active where noted.

// Idle nudge: one subtle cue when the pet has been idle and untouched.
export const NUDGE = {
  afterIdleMs: 60_000, // production: 15 min (test value)
  cooldownMs: 300_000, // production: 30 min between nudges (test value)
  checkEveryMs: 5_000,
};

// Clicks on the cat when nothing needs attention.
export const INTERACTION = {
  clickHopWhenIdle: true, // a small hop when the idle pet is clicked
  rapidClickCount: 4, // this many clicks inside the window count as rapid
  rapidClickWindowMs: 3_000, // rapid clicks get no extra reaction
};

// Attention cues that need action (wait, error) repeat until clicked.
export const ATTENTION_REPEAT = {
  slowingEnabled: true,
  slowAfterMs: 600_000, // 10 min without a click
  slowIntervalMs: 300_000, // repeat every 5 min once slowed
  slowStates: ["wait"], // which states slow down (proposed: wait only)
};

// Repeated errors: after this many, the cat stays calm (no hop, no repeat).
export const CALM_ERRORS = {
  count: 3,
  windowMs: 300_000, // 5 min
};
