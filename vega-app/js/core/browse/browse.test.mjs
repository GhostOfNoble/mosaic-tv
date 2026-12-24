import assert from "node:assert/strict";
import test from "node:test";
import { BROWSE_GENRES } from "./browseCatalog.js";
import { fromTmdb, isUsedUp, mergeRanked, requestKey } from "./browseRepository.js";
import { mergeResults, normalizeTitle } from "./searchMerge.js";

const film = (id, name, more = {}) => ({ id, name, type: "movie", releaseInfo: "2021", ...more });

test("every genre has a label, keywords with TMDB ids and a source", () => {
  assert.equal(BROWSE_GENRES.length, 19);
  BROWSE_GENRES.forEach((genre) => {
    assert.ok(genre.label && (genre.movie || genre.tv), genre.id);
    assert.equal(genre.keywords.length, 12, genre.id);
    genre.keywords.forEach(({ label, id }) => assert.ok(id, label));
  });
});

test("titles compare without accents, case or punctuation, in any alphabet", () => {
  assert.equal(normalizeTitle("  Amélie: L’été!  "), "amelie l ete");
  assert.equal(normalizeTitle("Kış Uykusu"), "kıs uykusu");
  assert.equal(
    normalizeTitle("進撃の巨人"),
    "進撃の巨人".normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  );
});

test("results take turns by add-on, lose repeats and put the title typed first", () => {
  const lists = [
    [film("a", "Sand Dunes"), film("b", "Dune")],
    [film("c", "Dune: Part Two"), film("d", "DUNE"), film("e", "Desert")]
  ];
  assert.deepEqual(
    mergeResults(lists, "dune").map(({ id }) => id),
    ["b", "c", "a", "e"]
  );
});

test("TMDB's order leads, with the add-on's own copy of a title", () => {
  const ranked = [film("tmdb:1", "Dune: Part Two"), film("tmdb:2", "Dune Drifter")];
  const lists = [[film("a", "Dune"), film("c", "Dune: Part Two")]];
  assert.deepEqual(
    mergeResults(lists, "dune", "all", ranked).map(({ id }) => id),
    ["c", "tmdb:2", "a"]
  );
});

test("the filter keeps films or shows, and channels count as shows", () => {
  const lists = [
    [film("a", "One"), film("b", "One", { type: "series" }), film("c", "One HD", { type: "tv" })]
  ];
  const ids = (filter) => mergeResults(lists, "one", filter).map(({ id }) => id);
  assert.deepEqual(ids("movies"), ["a"]);
  assert.deepEqual(ids("shows"), ["b", "c"]);
});

test("films and shows merge by score and keep their own order", () => {
  const entry = (item, score) => ({ item, score });
  assert.deepEqual(
    mergeRanked([entry("a", 9), entry("b", 2)], [entry("x", 5), entry("y", 2), entry("z", 1)]),
    ["a", "x", "b", "y", "z"]
  );
});

test("adult titles and titles without a poster are left out", () => {
  const result = { id: 7, name: "Show", poster_path: "/p.jpg", first_air_date: "2020-01-02" };
  assert.equal(fromTmdb({ ...result, adult: true }, true), null);
  assert.equal(fromTmdb({ ...result, poster_path: null }, true), null);
  const item = fromTmdb(result, true);
  assert.deepEqual([item.id, item.type, item.releaseInfo], ["tmdb:7", "series", "2020"]);
});

test("pages are told apart by everything that changes them", () => {
  const [genre] = BROWSE_GENRES;
  const requests = [
    {},
    { genre },
    { genre, mode: "movies" },
    { genre, sort: "latest" },
    { genre, keyword: genre.keywords[0] },
    { trending: "day" },
    { trending: "week" }
  ];
  assert.equal(new Set(requests.map(requestKey)).size, requests.length);
  assert.ok(isUsedUp({ movie: null, tv: null, kitsu: null }));
  assert.ok(!isUsedUp({ movie: null, tv: 2, kitsu: null }));
});
