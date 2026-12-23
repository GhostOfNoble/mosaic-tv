import assert from "node:assert/strict";
import test from "node:test";
import {
  KEYBOARDS,
  comingOn,
  moveKey,
  movePoster,
  scrollTo,
  shownPosters,
  typeKey
} from "./mosaicSearchModel.js";

test("every keyboard row is ten columns wide", () => {
  Object.values(KEYBOARDS)
    .flat()
    .forEach((row) =>
      assert.equal(
        row.reduce((sum, { span }) => sum + span, 0),
        10
      )
    );
});

test("moves on the keyboard go to the key above or below", () => {
  const { letters } = KEYBOARDS;
  const at = (row, key) => letters[row].findIndex(({ char, action }) => (char || action) === key);
  assert.equal(moveKey(letters, { row: 0, at: 0 }, "up"), null);
  assert.equal(moveKey(letters, { row: 0, at: 9 }, "right"), null);
  assert.deepEqual(moveKey(letters, { row: 1, at: 9 }, "down"), { row: 2, at: at(2, "delete") });
  assert.deepEqual(moveKey(letters, { row: 2, at: at(2, "b") }, "down"), {
    row: 3,
    at: at(3, "space")
  });
  assert.deepEqual(moveKey(letters, { row: 3, at: at(3, "done") }, "up"), {
    row: 2,
    at: at(2, "delete")
  });
  assert.equal(moveKey(letters, { row: 3, at: 1 }, "down"), null);
});

test("keys change the text, or say that they don't", () => {
  assert.equal(typeKey("dun", { char: "e" }), "dune");
  assert.equal(typeKey("dune", { action: "space" }), "dune ");
  assert.equal(typeKey("dune ", { action: "space" }), null);
  assert.equal(typeKey("", { action: "space" }), null);
  assert.equal(typeKey("dune", { action: "delete" }), "dun");
  assert.equal(typeKey("", { action: "delete" }), null);
  assert.equal(typeKey("dune", { action: "clear" }), "");
});

test("posters move by five and stop at the edges", () => {
  assert.equal(movePoster(4, 12, "right"), null);
  assert.equal(movePoster(5, 12, "left"), null);
  assert.equal(movePoster(3, 12, "up"), null);
  assert.equal(movePoster(9, 12, "down"), 11);
  assert.equal(movePoster(11, 12, "down"), null);
  assert.equal(movePoster(11, 12, "right"), null);
});

test("scrolling leaves no gap at either end, and only nearby posters are made", () => {
  assert.equal(scrollTo(0, 876, 4000), 0);
  assert.equal(scrollTo(3900, 876, 4000), 3124);
  assert.equal(scrollTo(500, 876, 700), 0);
  assert.deepEqual(shownPosters(0, 876, 100), [0, 19]);
  assert.deepEqual(shownPosters(3560, 876, 100), [45, 69]);
  assert.deepEqual(shownPosters(0, 876, 3), [0, 2]);
});

test("only titles still to come carry a date", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  assert.equal(comingOn("2027-03-05", now), "5 March");
  assert.equal(comingOn("2026-12-01", now), "");
  assert.equal(comingOn(null, now), "");
});
