// Run: node --test app/tests/attention.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ATTENTION_MESSAGES, pickMessage, cueFor, needsAttention, shouldNudge, nudgeAfterMs, fadeAfterMs, repeatIntervalMs, isRapidClicks, isRepeatedErrors } from "../src/attention.ts";

test("message list has 10 to 20 distinct short messages", () => {
  assert.ok(ATTENTION_MESSAGES.length >= 10 && ATTENTION_MESSAGES.length <= 20);
  assert.equal(new Set(ATTENTION_MESSAGES).size, ATTENTION_MESSAGES.length);
  for (const m of ATTENTION_MESSAGES) {
    assert.ok(m.length > 0 && m.length <= 24, `length of "${m}"`);
  }
});

test("messages never read like a yes/no prompt", () => {
  for (const m of ATTENTION_MESSAGES) {
    assert.ok(!/\b(yes|no|approve|deny|allow)\b/i.test(m), `prompt-like text: ${m}`);
  }
});

test("pickMessage returns an element of the list, chosen by rng", () => {
  const list = ["a", "b", "c"];
  assert.equal(pickMessage(list, () => 0), "a");
  assert.equal(pickMessage(list, () => 0.5), "b");
  assert.equal(pickMessage(list, () => 0.999999), "c");
  // rng of exactly 1 must not index past the end
  assert.equal(pickMessage(list, () => 1), "c");
});

test("pickMessage with the default rng always returns a list member", () => {
  for (let i = 0; i < 200; i++) {
    assert.ok(ATTENTION_MESSAGES.includes(pickMessage(ATTENTION_MESSAGES)));
  }
});

test("cues: wait hops twice and repeats; error hops once and repeats; success hops once, no repeat", () => {
  assert.deepEqual(cueFor("wait"), { hops: 2, repeatMs: 60_000 });
  assert.deepEqual(cueFor("error"), { hops: 1, repeatMs: 60_000 });
  assert.deepEqual(cueFor("success"), { hops: 1, repeatMs: null });
});

test("idle, sleep, work and think show no cue", () => {
  for (const s of ["idle", "sleep", "work", "think"]) {
    assert.deepEqual(cueFor(s), { hops: 0, repeatMs: null }, s);
  }
});

test("needsAttention stops once the user has clicked", () => {
  assert.equal(needsAttention("wait", false), true);
  assert.equal(needsAttention("wait", true), false);
  assert.equal(needsAttention("error", false), true);
  assert.equal(needsAttention("success", false), false);
  assert.equal(needsAttention("idle", false), false);
});

test("idle nudge waits for the idle time, then respects the cooldown", () => {
  const after = 60_000;
  const cooldown = 300_000;
  assert.equal(shouldNudge("idle", 59_000, null, after, cooldown), false);
  assert.equal(shouldNudge("idle", 60_000, null, after, cooldown), true);
  assert.equal(shouldNudge("idle", 90_000, 100_000, after, cooldown), false);
  assert.equal(shouldNudge("idle", 90_000, 300_000, after, cooldown), true);
});

test("idle nudge never fires while working or waiting for the user", () => {
  for (const s of ["work", "think", "wait", "error", "success", "sleep"]) {
    assert.equal(shouldNudge(s, 999_999, null, 60_000, 300_000), false, s);
  }
});

test("repeat slows to the slow interval only after the threshold, and only when slowing is on", () => {
  assert.equal(repeatIntervalMs(60_000, 599_000, 600_000, 300_000, true), 60_000);
  assert.equal(repeatIntervalMs(60_000, 600_000, 600_000, 300_000, true), 300_000);
  assert.equal(repeatIntervalMs(60_000, 900_000, 600_000, 300_000, false), 60_000);
});

test("rapid clicks: N clicks inside the window, older clicks ignored", () => {
  const now = 10_000;
  assert.equal(isRapidClicks([8_000, 9_000, 9_500], now, 4, 3_000), false);
  assert.equal(isRapidClicks([7_000, 8_000, 9_000, 9_500], now, 4, 3_000), true);
  assert.equal(isRapidClicks([1_000, 2_000, 3_000, 4_000], now, 4, 3_000), false);
});

test("repeated errors: N errors inside the window", () => {
  const now = 400_000;
  assert.equal(isRepeatedErrors([100_000, 200_000], now, 3, 300_000), false);
  assert.equal(isRepeatedErrors([150_000, 200_000, 300_000], now, 3, 300_000), true);
  assert.equal(isRepeatedErrors([10_000, 20_000, 30_000], now, 3, 300_000), false);
});

test("the nudge always comes before the pet falls asleep", () => {
  assert.equal(nudgeAfterMs(120_000, 180_000), 120_000);
  assert.equal(nudgeAfterMs(900_000, 600_000), 400_000, "an old 15 min nudge moves before a 10 min sleep");
  assert.equal(nudgeAfterMs(30_000, 600_000), 30_000);
});

test("only a sleeping pet fades, after the hide time, and never while saying something", () => {
  assert.equal(fadeAfterMs("sleep", 300_000, false), 300_000);
  assert.equal(fadeAfterMs("sleep", 0, false), null, "0 never hides");
  assert.equal(fadeAfterMs("sleep", 300_000, true), null);
  for (const s of ["idle", "think", "work", "wait", "success", "error"]) assert.equal(fadeAfterMs(s, 300_000, false), null, s);
});

test("Hide sleeping pets fades a sleeper at once, also when it never fades by itself, and no other", () => {
  assert.equal(fadeAfterMs("sleep", 180_000, false, true), 0);
  assert.equal(fadeAfterMs("sleep", 0, false, true), 0);
  for (const s of ["idle", "think", "work", "wait", "success", "error"]) assert.equal(fadeAfterMs(s, 180_000, false, true), null, s);
});
