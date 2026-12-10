// Run: node --test app/tests/config.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { NUDGE, INTERACTION, ATTENTION_REPEAT, CALM_ERRORS, applyUiTimings } from "../src/config.ts";

const SETTINGS = {
  nudgeAfterSecs: 90,
  nudgeCooldownSecs: 120,
  rapidClickCount: 5,
  rapidClickWindowSecs: 2,
  clickHopWhenIdle: false,
  wanderEnabled: false,
  slowRepeatEnabled: false,
  slowRepeatAfterSecs: 700,
  slowRepeatSecs: 400,
  calmErrorCount: 4,
  calmErrorWindowSecs: 200,
};

test("settings in seconds become the millisecond values the pet reads", () => {
  applyUiTimings(SETTINGS);
  assert.equal(NUDGE.afterIdleMs, 90_000);
  assert.equal(NUDGE.cooldownMs, 120_000);
  assert.equal(INTERACTION.rapidClickCount, 5);
  assert.equal(INTERACTION.rapidClickWindowMs, 2_000);
  assert.equal(INTERACTION.clickHopWhenIdle, false);
  assert.equal(INTERACTION.wanderEnabled, false);
  assert.equal(ATTENTION_REPEAT.slowingEnabled, false);
  assert.equal(ATTENTION_REPEAT.slowAfterMs, 700_000);
  assert.equal(ATTENTION_REPEAT.slowIntervalMs, 400_000);
  assert.equal(CALM_ERRORS.count, 4);
  assert.equal(CALM_ERRORS.windowMs, 200_000);
});

test("applying the defaults restores the shipped test values", () => {
  applyUiTimings({
    nudgeAfterSecs: 60,
    nudgeCooldownSecs: 300,
    rapidClickCount: 4,
    rapidClickWindowSecs: 3,
    clickHopWhenIdle: true,
    wanderEnabled: true,
    slowRepeatEnabled: true,
    slowRepeatAfterSecs: 600,
    slowRepeatSecs: 300,
    calmErrorCount: 3,
    calmErrorWindowSecs: 300,
  });
  assert.equal(NUDGE.afterIdleMs, 60_000);
  assert.equal(CALM_ERRORS.windowMs, 300_000);
});
