import test from "node:test";
import assert from "node:assert/strict";
import { newestNsis } from "./nsis.mjs";

test("the newest versioned NSIS wins over the old plain folder", () => {
  assert.equal(newestNsis(["NSIS", "NSIS-3.9", "NSIS-3.13", "NSIS-plugins", "WixTools314"]), "NSIS-3.13");
  assert.equal(newestNsis(["NSIS", "NSIS-plugins"]), "NSIS");
  assert.throws(() => newestNsis(["NSIS-plugins"]), /no NSIS/);
});
