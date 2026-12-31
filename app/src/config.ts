// Tunable timings and thresholds for the UI. Change values here and reload.
// These are the defaults; the settings file overrides them (see applyUiTimings).

// Idle nudge: one subtle cue when the pet has been idle and untouched.
export const NUDGE = {
  afterIdleMs: 80_000, // before the pet falls asleep at 2 min
  cooldownMs: 600_000, // 10 min between nudges
  checkEveryMs: 5_000,
};

// Clicks on the cat when nothing needs attention.
export const INTERACTION = {
  clickHopWhenIdle: true, // an idle pet reacts to clicks (petted, tickled); other states always do
  rapidClickCount: 4, // this many clicks inside the window count as rapid
  rapidClickWindowMs: 3_000, // rapid clicks tickle instead of petting
  tiredClickCount: 10, // this many clicks inside the window wear the pet out
  tiredClickWindowMs: 6_000,
  wanderEnabled: true, // an idle pet now and then walks a little way along the screen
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

// The settings file (see app/src-tauri/src/settings.rs) can change the values above.
// Times there are in seconds; here they are milliseconds.
export interface UiTimings {
  nudgeAfterSecs: number;
  nudgeCooldownSecs: number;
  rapidClickCount: number;
  rapidClickWindowSecs: number;
  clickHopWhenIdle: boolean;
  wanderEnabled: boolean;
  slowRepeatEnabled: boolean;
  slowRepeatAfterSecs: number;
  slowRepeatSecs: number;
  calmErrorCount: number;
  calmErrorWindowSecs: number;
}

/** Copies the settings into the live objects. Readers see the change on their next check. */
export function applyUiTimings(u: UiTimings): void {
  NUDGE.afterIdleMs = u.nudgeAfterSecs * 1000;
  NUDGE.cooldownMs = u.nudgeCooldownSecs * 1000;
  INTERACTION.rapidClickCount = u.rapidClickCount;
  INTERACTION.rapidClickWindowMs = u.rapidClickWindowSecs * 1000;
  INTERACTION.clickHopWhenIdle = u.clickHopWhenIdle;
  INTERACTION.wanderEnabled = u.wanderEnabled ?? true;
  ATTENTION_REPEAT.slowingEnabled = u.slowRepeatEnabled;
  ATTENTION_REPEAT.slowAfterMs = u.slowRepeatAfterSecs * 1000;
  ATTENTION_REPEAT.slowIntervalMs = u.slowRepeatSecs * 1000;
  CALM_ERRORS.count = u.calmErrorCount;
  CALM_ERRORS.windowMs = u.calmErrorWindowSecs * 1000;
}
