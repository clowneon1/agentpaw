// Tunable timings for the UI. Change values here and reload.
// Production values are in the comments. Test values are active.

// Idle nudge: one subtle cue when the pet has been idle and untouched.
export const NUDGE = {
  afterIdleMs: 60_000, // production: 15 min
  cooldownMs: 300_000, // production: 30 min between nudges
  checkEveryMs: 5_000,
};
