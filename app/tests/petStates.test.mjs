// Run: node --test app/tests/petStates.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  ANIMS,
  SUMMARY,
  ALERT_STATES,
  summaryFor,
  isBusy,
  poseFor,
  bubbleFor,
  viewFor,
  projectOf,
} from "../src/petStates.ts";

test("each window picks its own project's view; unknown projects are asleep", () => {
  const views = [
    { project: "", state: "idle", text: null },
    { project: "app", state: "work", text: "app: running Bash" },
  ];
  assert.deepEqual(viewFor(views, "app"), views[1]);
  assert.deepEqual(viewFor(views, ""), views[0]);
  assert.deepEqual(viewFor(views, "other"), { project: "other", state: "sleep", text: null });
  assert.deepEqual(viewFor([], "app"), { project: "app", state: "sleep", text: null });
});

test("projectOf reads only a string; anything else is the main window", () => {
  assert.equal(projectOf("desktop-pet"), "desktop-pet");
  assert.equal(projectOf(undefined), "");
  assert.equal(projectOf(42), "");
  assert.equal(projectOf(null), "");
});

const STATES = ["sleep", "idle", "success", "think", "work", "wait", "error"];

test("a click calms any busy state into idle; sleep stays asleep", () => {
  for (const s of ["wait", "error", "success", "think", "work"]) {
    assert.equal(isBusy(s), true, s);
    assert.equal(poseFor(s, false), s, `${s} before click`);
    assert.equal(poseFor(s, true), "idle", `${s} after click`);
  }
  assert.equal(isBusy("idle"), false);
  assert.equal(poseFor("sleep", true), "sleep");
});

test("bubble: wait shows the cue until clicked, then the summary, under the pet's name", () => {
  assert.deepEqual(bubbleFor("wait", false, "Psst", "needs your input", "Mochi"), {
    title: "Mochi",
    text: "Psst",
    alert: true,
  });
  assert.deepEqual(bubbleFor("wait", true, "Psst", "needs your input", "Mochi"), {
    title: "Mochi",
    text: "needs your input",
    alert: false,
  });
});

test("bubble text with a colon is not split, and no name means no title", () => {
  assert.deepEqual(bubbleFor("success", false, "x", "note: done"), { title: null, text: "note: done", alert: false });
});

test("bubble: work and think show the stage the whole time, never as an alert", () => {
  const working = { title: "Flora", text: "editing App.tsx", alert: false };
  assert.deepEqual(bubbleFor("work", false, "x", "editing App.tsx", "Flora"), working);
  assert.deepEqual(bubbleFor("work", true, "x", "editing App.tsx", "Flora"), working);
  assert.deepEqual(bubbleFor("think", false, "x", "thinking", "Flora"), { title: "Flora", text: "thinking", alert: false });
  assert.equal(bubbleFor("work", false, "x", null).text, SUMMARY.work, "fixed label without session text");
});

test("bubble: error is an alert until clicked; idle has none; sleep says zzz", () => {
  assert.equal(bubbleFor("error", false, "x", null).alert, true);
  assert.equal(bubbleFor("error", true, "x", null).alert, false);
  assert.equal(bubbleFor("idle", true, "x", null), null);
  assert.equal(bubbleFor("sleep", false, "x", null).text, "zzz");
});

test("bubble without session text uses the fixed label and no title", () => {
  assert.deepEqual(bubbleFor("wait", true, "x", null), {
    title: null,
    text: SUMMARY.wait,
    alert: false,
  });
});

test("summaryFor prefers the session text and falls back to the fixed label", () => {
  assert.equal(summaryFor("wait", "needs your input in api"), "needs your input in api");
  assert.equal(summaryFor("wait", null), SUMMARY.wait);
  assert.equal(summaryFor("sleep", null), "zzz");
  assert.equal(summaryFor("idle", null), undefined);
});
const COLS = 8;
const ROWS = 9;

test("every bridge state has an animation", () => {
  for (const s of STATES) {
    assert.ok(ANIMS[s], `missing animation for ${s}`);
  }
});

test("by default each action has its own row, rows 0 to 6 in order, all 8 frames", () => {
  const order = ["idle", "sleep", "think", "work", "wait", "success", "error"];
  assert.deepEqual(order.map((s) => ANIMS[s].row), [0, 1, 2, 3, 4, 5, 6]);
  for (const s of order) assert.deepEqual([ANIMS[s].start, ANIMS[s].frames], [0, COLS], s);
  assert.equal(order.length, STATES.length, "every state is in the order");
});

test("animations stay inside the 8x9 sheet", () => {
  for (const s of STATES) {
    const a = ANIMS[s];
    assert.ok(Number.isInteger(a.row) && a.row >= 0 && a.row < ROWS, `${s} row ${a.row}`);
    assert.ok(a.start >= 0 && a.start < COLS, `${s} start ${a.start}`);
    assert.ok(a.frames >= 1 && a.start + a.frames <= COLS, `${s} frames ${a.frames} from ${a.start}`);
    assert.ok(a.fps > 0, `${s} fps`);
  }
});

test("wait and error are the alert states, and have summaries", () => {
  assert.deepEqual(ALERT_STATES, ["wait", "error"]);
  assert.equal(SUMMARY.wait, "Action required: check Claude Code");
  assert.ok(SUMMARY.success);
});

test("no summary text reads like a yes/no prompt", () => {
  for (const text of Object.values(SUMMARY)) {
    assert.ok(!/\b(yes|no|approve|deny|allow)\b/i.test(text), `unexpected prompt text: ${text}`);
  }
});

test("saved poses replace the defaults for their states only", async () => {
  const { resolveAnims, ANIMS, STATES } = await import("../src/petStates.ts");
  const resolved = resolveAnims({ work: { row: 2, start: 1, frames: 4, fps: 5 } });
  assert.deepEqual(resolved.work, { row: 2, start: 1, frames: 4, fps: 5 });
  for (const s of STATES.filter((s) => s !== "work")) assert.deepEqual(resolved[s], ANIMS[s], s);
  assert.deepEqual(resolveAnims(undefined), ANIMS);
});

test("say: a calm bubble under the pet's name, in the window it is for or in every pet", async () => {
  const { sayBubble, saidTo, SAY_POSE } = await import("../src/petStates.ts");
  assert.deepEqual(sayBubble("Hi Bhavishya!", "Flora"), { title: "Flora", text: "Hi Bhavishya!", alert: false });
  assert.equal(sayBubble("hi").title, null);
  assert.equal(saidTo({ project: "api" }, "api"), true);
  assert.equal(saidTo({ project: "api" }, "web"), false);
  assert.equal(saidTo({ project: "" }, "web"), true, "no project: every pet");
  assert.equal(SAY_POSE, "wait", "the paw-raised wave");
});

test("every state but success has gentle movement, and each has its CSS", async () => {
  const { LIFE, STATES } = await import("../src/petStates.ts");
  const css = (await import("node:fs")).readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
  for (const s of STATES) {
    if (s === "success") {
      assert.equal(LIFE[s], null, "success has its hop instead");
      continue;
    }
    assert.ok(LIFE[s], s);
    assert.ok(css.includes(`.life-${LIFE[s]} {`), `CSS for ${LIFE[s]}`);
  }
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.ok(reduced.replace(/\s+/g, " ").includes(".pet-life { animation: none !important;"), "still with reduced motion");
});

test("a waiting starter pet names the project; other pets use the message", async () => {
  const { STARTER, waitMessage } = await import("../src/petStates.ts");
  assert.equal(waitMessage(STARTER, "api: needs your input", "Over here!"), "api: needs your input");
  assert.equal(waitMessage(STARTER, null, "Over here!"), "Over here!");
  assert.equal(waitMessage("api", "needs your input", "Over here!"), "Over here!");
});
