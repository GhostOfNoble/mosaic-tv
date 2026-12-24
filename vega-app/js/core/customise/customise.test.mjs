import test from "node:test";
import assert from "node:assert/strict";

const stored = new Map();
globalThis.localStorage = {
  getItem: (key) => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, String(value)),
  removeItem: (key) => stored.delete(key)
};
const { Customise } = await import("./customise.js");
const self = (key) => key;

test("hidden items go, and stay in place while customising", () => {
  Customise.setHidden("a", "two", true);
  assert.deepEqual(Customise.apply("a", ["one", "two", "three"], self), ["one", "three"]);
  assert.deepEqual(Customise.apply("a", ["one", "two"], self, true), ["one", "two"]);
  Customise.setHidden("a", "two", false);
  assert.equal(Customise.hiddenCount("a"), 0);
});

test("a move is kept, new items come after, and the ends stop it", () => {
  assert.equal(Customise.move("b", ["one", "two", "three"], "three", -1), true);
  assert.deepEqual(Customise.apply("b", ["one", "two", "three", "new"], self), [
    "one",
    "three",
    "two",
    "new"
  ]);
  assert.equal(Customise.move("b", ["one", "two"], "one", -1), false);
  assert.equal(Customise.move("b", ["one", "two"], "two", 1), false);
});
