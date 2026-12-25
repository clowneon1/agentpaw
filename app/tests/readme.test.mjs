// The README's links and commands must keep working for people who want to contribute.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../../", import.meta.url);
const readme = fs.readFileSync(new URL("README.md", root), "utf8");

test("every link to a file or heading in the README leads somewhere", () => {
  const headings = [...readme.matchAll(/^#+ (.+?)\r?$/gm)].map((m) => `#${m[1].toLowerCase().replace(/ /g, "-")}`);
  for (const [, to] of readme.matchAll(/\]\((?!https?:)([^)]+)\)/g))
    assert.ok(to.startsWith("#") ? headings.includes(to) : fs.existsSync(new URL(to, root)), to);
});

test("the README sends pull requests to develop and characters to agentpaw-avatars", () => {
  const part = readme.split("## Contribute")[1].split("\n## ")[0];
  assert.match(part, /upstream\/develop/);
  assert.match(part, /base branch to `develop`/);
  assert.match(part, /agentpaw-avatars#send-it-in/);
});
