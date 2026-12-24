import assert from "node:assert/strict";
import test from "node:test";
import { gridLayout, gridMove, gridWindow, heroItems, tabScroll } from "./mosaicFolderModel.js";

test("four posters fit beside the panel, seven channels without it", () => {
  const posters = gridLayout(false);
  assert.deepEqual([posters.columns, posters.width, posters.height], [4, 294, 441]);
  const channels = gridLayout(true);
  assert.deepEqual([channels.columns, channels.width], [7, 232]);
});

test("moving about the grid", () => {
  assert.equal(gridMove(0, 10, 4, "left"), null);
  assert.equal(gridMove(3, 10, 4, "right"), null);
  assert.equal(gridMove(7, 10, 4, "down"), 9);
  assert.equal(gridMove(9, 10, 4, "down"), null);
  assert.equal(gridMove(9, 10, 4, "up"), 5);
});

test("only cards near the screen are kept", () => {
  assert.deepEqual(gridWindow(gridLayout(false), 0, 900, 100), [0, 11]);
  assert.deepEqual(gridWindow(gridLayout(false), 0, 900, 5), [0, 4]);
});

test("the tab in focus stays in view", () => {
  assert.equal(tabScroll(0, 100, 1000, 2000), 0);
  assert.equal(tabScroll(1000, 100, 1000, 2000), 550);
  assert.equal(tabScroll(1900, 100, 1000, 2000), 1000);
  assert.equal(tabScroll(100, 100, 1000, 400), 0);
});

test("the big picture takes turns between rows and needs a wide picture", () => {
  const item = (id, background = `b${id}`) => ({ id, background, poster: `p${id}` });
  const rows = [
    { items: [item("a"), item("b")] },
    { items: [item("c"), item("a"), { ...item("d"), background: "pd" }] }
  ];
  assert.deepEqual(
    heroItems(rows).map(({ id }) => id),
    ["a", "c", "b"]
  );
});
