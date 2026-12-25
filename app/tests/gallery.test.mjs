// Run: node --test app/tests/gallery.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { INSTALLED, newIds, searchGallery, seenAfter, sizeText, usedCategories } from "../src/gallery.ts";

const avatar = (id, name, categories, tags = [], description = "") => ({
  id, name, categories, tags, description, author: "someone", license: "MIT", preview: "", sheet: { bytes: 1 },
});
const catalog = {
  categories: [
    { id: "animals", name: "Animals" },
    { id: "pets", name: "Pets" },
    { id: "robots", name: "Robots" },
    { id: "food", name: "Food" },
  ],
  avatars: [
    avatar("cat", "Cat", ["animals", "pets"], ["sleepy"]),
    avatar("fox", "Fox", ["animals"], ["forest"], "A very big tail."),
    avatar("robo-dog", "Robo Dog", ["robots", "pets"]),
    avatar("elan", "Élan", ["animals"]),
  ],
};
const found = (query, category = "") => searchGallery(catalog, query, category).map((a) => a.id);

test("an empty search shows everything", () => {
  assert.deepEqual(found("  "), ["cat", "fox", "robo-dog", "elan"]);
});

test("search looks at names, tags, descriptions and category names, ignoring case and accents", () => {
  assert.deepEqual(found("FOX"), ["fox"]);
  assert.deepEqual(found("sleep"), ["cat"]);
  assert.deepEqual(found("big tail"), ["fox"]);
  assert.deepEqual(found("pets"), ["cat", "robo-dog"]);
  assert.deepEqual(found("elan"), ["elan"]);
  assert.deepEqual(found("dragon"), []);
});

test("every word must match, in any order", () => {
  assert.deepEqual(found("dog robo"), ["robo-dog"]);
  assert.deepEqual(found("fox sleepy"), []);
});

test("Installed shows only the avatars on this computer, and search works inside it", () => {
  const here = (query, installed) => searchGallery(catalog, query, INSTALLED, installed).map((a) => a.id);
  assert.deepEqual(here("", ["fox", "robo-dog", "gone-from-gallery"]), ["fox", "robo-dog"]);
  assert.deepEqual(here("robo", ["fox", "robo-dog"]), ["robo-dog"]);
  assert.deepEqual(here("", []), []);
});

test("an avatar shows in each of its categories, and search works inside one", () => {
  assert.deepEqual(found("", "pets"), ["cat", "robo-dog"]);
  assert.deepEqual(found("", "robots"), ["robo-dog"]);
  assert.deepEqual(found("cat", "robots"), []);
});

test("categories without avatars are not offered", () => {
  assert.deepEqual(usedCategories(catalog).map((c) => c.id), ["animals", "pets", "robots"]);
});

test("only avatars added since the last visit are new", () => {
  assert.equal(newIds(catalog, null).size, 0);
  assert.equal(newIds(catalog, "{ nope").size, 0);
  assert.equal(newIds(catalog, seenAfter(catalog)).size, 0);
  assert.deepEqual([...newIds(catalog, '["cat","elan"]')], ["fox", "robo-dog"]);
});

test("sizes are in MB", () => {
  assert.equal(sizeText(2919241), "2.8 MB");
  assert.equal(sizeText(10), "0.1 MB");
});
