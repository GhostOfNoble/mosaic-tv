import assert from "node:assert/strict";
import test from "node:test";

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key)
};

const { LiveCustomise } = await import("./mosaicLiveCustomise.js");
const channels = (...ids) => ids.map((id) => ({ id }));
const ids = (parts) => parts.map((part) => part.channels.map(({ id }) => id).join(""));
const parts = [
  { title: "News", channels: channels("a", "b", "c") },
  { title: "Films", channels: channels("c", "d") }
];

test("a hidden channel goes, and shows marked while customising", () => {
  LiveCustomise.setChannelHidden("uk", parts, "c", true);
  assert.deepEqual(ids(LiveCustomise.parts("uk", parts, false).parts), ["ab", "d"]);
  const customising = LiveCustomise.parts("uk", parts, true);
  assert.deepEqual(ids(customising.parts), ["abc", "d"]);
  assert.deepEqual([...customising.hidden], ["c"]);
  assert.deepEqual(ids(LiveCustomise.parts("tr", parts, false).parts), ["abc", "d"]);
});

test("a channel moves within its own part only", () => {
  assert.equal(LiveCustomise.moveChannel("uk", parts, "b", -1), true);
  assert.equal(LiveCustomise.moveChannel("uk", parts, "b", -1), false);
  assert.equal(LiveCustomise.moveChannel("uk", parts, "d", -1), false);
  assert.deepEqual(ids(LiveCustomise.parts("uk", parts, false).parts), ["ba", "d"]);
});

test("categories hide and move, but never all go", () => {
  const all = [{ key: "one" }, { key: "two" }];
  const keys = (customising) => LiveCustomise.groups(all, customising).map(({ key }) => key);
  LiveCustomise.moveGroup(all, "two", -1);
  assert.deepEqual(keys(false), ["two", "one"]);
  LiveCustomise.setGroupHidden("one", true);
  assert.deepEqual(keys(false), ["two"]);
  LiveCustomise.setGroupHidden("two", true);
  assert.equal(keys(false).length, 2);
});
