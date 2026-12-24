import assert from "node:assert/strict";
import test from "node:test";
import {
  addToBin,
  cleanBinName,
  createBin,
  deleteBin,
  emptyBins,
  reconcile,
  removeFromBin,
  toggleStar
} from "./bins.js";

const two = () => createBin(createBin(emptyBins(), "a", "Horror", 1), "b", "Kids", 2);
const keys = (state) => state.bins.map(({ entries }) => entries.map(({ key }) => key));

test("the first bin is starred, and only one ever is", () => {
  assert.deepEqual(
    two().bins.map(({ starred }) => starred),
    [true, false]
  );
  const moved = toggleStar(two(), "b");
  assert.deepEqual(
    moved.bins.map(({ starred }) => starred),
    [false, true]
  );
  assert.ok(toggleStar(moved, "b").bins.every(({ starred }) => !starred));
});

test("a title goes in once, and taking one out closes the gap", () => {
  let state = two();
  ["x", "y", "z", "y"].forEach((key, now) => {
    state = addToBin(state, "a", key, now);
  });
  assert.deepEqual(keys(state), [["x", "y", "z"], []]);
  const left = removeFromBin(state, "a", "y").bins[0].entries;
  assert.deepEqual(
    left.map(({ key, order }) => [key, order]),
    [
      ["x", 0],
      ["z", 1]
    ]
  );
});

test("saved titles without a bin go into the starred one, oldest first", () => {
  const library = [
    { key: "new", addedAt: 9 },
    { key: "old", addedAt: 3 }
  ];
  assert.deepEqual(keys(reconcile(two(), library, 10, "c")), [["old", "new"], []]);
  const fresh = reconcile(emptyBins(), library, 10, "c");
  assert.equal(fresh.bins[0].name, "Saved");
  assert.ok(fresh.migrated);
});

test("a title that left the library leaves its bins, but not before the first look", () => {
  const state = addToBin(two(), "a", "gone", 1);
  assert.deepEqual(keys(reconcile(state, [], 2, "c")), [["gone"], []]);
  assert.deepEqual(keys(reconcile({ ...state, migrated: true }, [], 2, "c")), [[], []]);
});

test("names are tidied and deleting renumbers", () => {
  assert.equal(cleanBinName("  Late   night "), "Late night");
  assert.equal(cleanBinName("x".repeat(60)).length, 40);
  assert.deepEqual(
    deleteBin(two(), "a").bins.map(({ id, order }) => [id, order]),
    [["b", 0]]
  );
});
