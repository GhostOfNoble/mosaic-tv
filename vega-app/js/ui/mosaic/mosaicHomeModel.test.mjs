import assert from "node:assert/strict";
import test from "node:test";
import {
  HOME,
  cardSize,
  cardWindow,
  detailParts,
  keepFocus,
  liveRowsFirst,
  pageScroll,
  rowTops,
  rowWindow
} from "./mosaicHomeModel.js";

const cw = { key: "cw", kind: "cw", cardHeight: 356 };
const poster = (key) => ({ key, kind: "poster", cardHeight: 396 });

test("the focused row rests 20 px above the bottom of the screen", () => {
  const rows = [cw, poster("a"), poster("b")];
  const tops = rowTops(rows);
  assert.deepEqual(tops, [924, 924 + 428 + 52, 924 + 480 + 516 + 52]);
  assert.equal(pageScroll(rows, tops, 0), 924 + 428 + 12 + 20 - 1080);
  const bottomOfA = tops[1] + 516 + 12 - pageScroll(rows, tops, 1);
  assert.equal(bottomOfA, HOME.screenHeight - 20);
  assert.equal(pageScroll(rows, tops, 9), 0);
});

test("cards keep one passed card and never go past the end", () => {
  assert.deepEqual(cardWindow(0, 100, 264), [0, 9]);
  assert.deepEqual(cardWindow(98, 100, 264), [97, 100]);
});

test("rows far below the screen are left out", () => {
  const rows = Array.from({ length: 20 }, (_, i) => poster(String(i)));
  const near = rowWindow(rows, rowTops(rows), 0);
  assert.ok(near.has("0") && near.has("1"));
  assert.ok(!near.has("19"));
});

test("live rows come first and keep their order", () => {
  const rows = [{ key: "a" }, { key: "l1", live: 1 }, { key: "b" }, { key: "l2", live: 1 }];
  assert.deepEqual(
    liveRowsFirst(rows, (row) => row.live).map((row) => row.key),
    ["l1", "l2", "a", "b"]
  );
});

test("focus stays on its row, or the one that takes its place", () => {
  assert.equal(keepFocus(["a", "b"], ["x", "a", "b"], "b"), "b");
  assert.equal(keepFocus(["a", "b", "c"], ["a", "c"], "b"), "c");
  assert.equal(keepFocus(["a", "b"], ["a"], "b"), "a");
  assert.equal(keepFocus([], [], ""), "");
});

test("collection tiles use their own shapes", () => {
  assert.deepEqual(cardSize("collection", "SQUARE"), [316, 316]);
  assert.deepEqual(cardSize("collection", "LANDSCAPE"), [634, 356]);
  assert.deepEqual(cardSize("collection", "POSTER"), [264, 396]);
});

test("details show two genres, the year and the running time", () => {
  assert.deepEqual(
    detailParts({
      genres: ["Comedy", "Family", "Drama"],
      releaseInfo: "2003-10-09",
      runtimeMinutes: 97
    }),
    ["Comedy", "Family", "2003", "1h 37m"]
  );
  assert.deepEqual(detailParts({ runtimeMinutes: 60 }), ["1h"]);
  assert.deepEqual(detailParts({ runtime: "108 min" }), ["1h 48m"]);
  assert.deepEqual(detailParts({ runtime: "1h 48min" }), ["1h 48m"]);
  assert.deepEqual(detailParts({}), []);
});
