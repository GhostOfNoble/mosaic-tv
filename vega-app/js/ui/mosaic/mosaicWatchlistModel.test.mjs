import assert from "node:assert/strict";
import test from "node:test";
import { addToBin, binnedTitles, createBin, emptyBins, markViewed } from "../../core/bins/bins.js";
import { COLUMNS, arrange, scrollFor, shownTitles } from "./mosaicWatchlistModel.js";

const title = (name, type, addedAt, viewedAt = 0) => ({ name, type, addedAt, viewedAt });
const titles = [
  title("The Zoo", "movie", 1),
  title("Aurora", "series", 2),
  title("A Boat", "movie", 3, 5)
];
const names = (filter, sort) => arrange(titles, filter, sort).map(({ name }) => name);

test("titles are filtered and sorted, leading articles aside", () => {
  assert.deepEqual(names("all", "recent"), ["A Boat", "Aurora", "The Zoo"]);
  assert.deepEqual(names("all", "title_asc"), ["Aurora", "A Boat", "The Zoo"]);
  assert.deepEqual(names("movies", "added_asc"), ["The Zoo", "A Boat"]);
  assert.deepEqual(names("shows", "title_desc"), ["Aurora"]);
});

test("a title in two bins is listed once", () => {
  let state = createBin(createBin(emptyBins(), "a", "A", 1), "b", "B", 2);
  state = addToBin(addToBin(state, "a", "x", 3), "b", "x", 4);
  state = markViewed(state, "x", 9);
  assert.deepEqual(binnedTitles(state), [{ key: "x", addedAt: 4, viewedAt: 9 }]);
});

test("the page stays put in the first row and never passes its end", () => {
  assert.equal(scrollFor(COLUMNS - 1, 50), 0);
  assert.ok(scrollFor(20, 50) > scrollFor(10, 50));
  assert.equal(scrollFor(49, 50), scrollFor(45, 50));
  assert.deepEqual(shownTitles(0, 3), [0, 2]);
});
