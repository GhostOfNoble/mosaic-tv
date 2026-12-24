import assert from "node:assert/strict";
import test from "node:test";
import { placeBuiltIns, spread } from "./builtInRanking.js";
import {
  discoverQuery,
  genreAffinity,
  orderThemes,
  pickThemes,
  smartPage
} from "./smartHighlights.js";
import { THEMES } from "./smartHighlightThemes.js";

const plan = { hidden: [], today: 20000, seed: 1, affinity: new Map(), lastShown: {} };
const ids = (themes) => themes.map(({ id }) => id);
const titles = (from, count) =>
  Array.from({ length: count }, (_, at) => ({ id: `tmdb:${from + at}` }));

test("The catalogue is whole: ids are unique and every theme asks for something", () => {
  assert.equal(new Set(ids(THEMES)).size, 30);
  THEMES.forEach(({ movie, show }) => assert.ok(movie || show));
});

test("The order holds all day, changes the next, and leaves out hidden themes", () => {
  const today = ids(orderThemes(plan));
  assert.deepEqual(ids(orderThemes(plan)), today);
  assert.notDeepEqual(ids(orderThemes({ ...plan, today: 20001 })), today);
  assert.ok(!ids(orderThemes({ ...plan, hidden: [today[0]] })).includes(today[0]));
});

test("Yesterday's themes sink and liked genres rise", () => {
  const first = orderThemes(plan)[0].id;
  const later = ids(orderThemes({ ...plan, lastShown: { [first]: 19999 } }));
  assert.ok(later.indexOf(first) > 0);
  const place = (affinity) => ids(orderThemes({ ...plan, affinity })).indexOf("bump_in_the_night");
  assert.ok(place(new Map([[27, 1]])) <= place(new Map([[27, -1]])));
});

test("The most liked genre weighs 1 and a disliked one goes below 0", () => {
  const affinity = genreAffinity([
    { genres: [18, 80], weight: 1 },
    { genres: [18], weight: 1 },
    { genres: [27], weight: -1.2 }
  ]);
  assert.equal(affinity.get(18), 1);
  assert.equal(affinity.get(80), 0.5);
  assert.equal(affinity.get(27), -0.6);
});

test("Thin rows are passed over, and no title shows twice", () => {
  const [a, b, c, d] = THEMES;
  const rows = pickThemes(
    [
      { theme: a, items: titles(1, 12) },
      { theme: b, items: titles(1, 14) },
      { theme: c, items: titles(100, 10) },
      { theme: d, items: titles(200, 10) }
    ],
    {},
    20000
  );
  assert.deepEqual(
    rows.map(({ theme }) => theme),
    [a, c, d]
  );
});

test("Titles from the last days go last", () => {
  const items = titles(1, 12);
  const [row] = pickThemes([{ theme: THEMES[0], items }], { "tmdb:1": 19999 }, 20000);
  assert.equal(row.items.at(-1).id, "tmdb:1");
});

test("A query uses TMDB's names, and its date depends on the kind", () => {
  const query = { keywords: "1|2", minVotes: 50, minRating: 6, releasedBefore: "1995-01-01" };
  assert.match(discoverQuery(query, false, 2), /&page=2.*with_keywords=1%7C2.*primary_release/);
  assert.match(discoverQuery(query, true, 1), /&first_air_date\.lte=1995-01-01/);
  assert.ok([1, 2, 3].includes(smartPage("heist_night", 20000)));
});

test("Themed rows are spread two to five rows apart", () => {
  assert.deepEqual(spread(12, 3), [3, 6, 9]);
  assert.deepEqual(spread(3, 3), [2]);
  assert.deepEqual(spread(40, 3), [5, 10, 15]);
  const rows = Array.from({ length: 6 }, (_, at) => ({ key: `row${at}` }));
  const placed = placeBuiltIns(rows, [{ key: "smart:x" }, { key: "smart:y" }], 0);
  assert.deepEqual(
    placed.map(({ key }) => key),
    ["row0", "row1", "smart:x", "row2", "row3", "smart:y", "row4", "row5"]
  );
});
