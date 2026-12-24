import assert from "node:assert/strict";
import test from "node:test";
import { castFrom, crewFrom, mergeCredits, mergeReviews, plainText } from "./titleExtras.js";

test("one person's jobs are joined, and directors come first", () => {
  const crew = crewFrom([
    { id: 1, name: "Ann", job: "Editor", department: "Editing" },
    { id: 2, name: "Bo", job: "Writer", department: "Writing" },
    { id: 1, name: "Ann", job: "Director", department: "Directing" }
  ]);
  assert.deepEqual(
    crew.map(({ name, character }) => [name, character]),
    [
      ["Ann", "Editor, Director"],
      ["Bo", "Writer"]
    ]
  );
});

test("a show's cast is in order of episodes", () => {
  const cast = castFrom([
    { id: 1, name: "Guest", total_episode_count: 1 },
    { id: 2, name: "Lead", total_episode_count: 20, roles: [{ character: "Kay" }] }
  ]);
  assert.deepEqual(
    cast.map(({ name, character }) => [name, character]),
    [
      ["Lead", "Kay"],
      ["Guest", ""]
    ]
  );
});

test("the add-on's people get TMDB's ids and pictures", () => {
  const tmdb = {
    cast: [{ tmdbId: 7, name: "Mary-Ann Lee", photo: "p" }],
    crew: [{ tmdbId: 8, name: "Rosa Lind" }]
  };
  const { cast, crew } = mergeCredits([{ name: "Mary Ann Lee" }], [{ name: "Rosa Lind" }], tmdb);
  assert.deepEqual(cast, [{ name: "Mary Ann Lee", tmdbId: 7, photo: "p" }]);
  assert.equal(crew.length, 1);
  assert.equal(crew[0].tmdbId, 8);
  assert.equal(mergeCredits([], [], tmdb).cast, tmdb.cast);
});

test("reviews lose their markup and repeats", () => {
  assert.equal(plainText("**Good** [film](http://x)<br>A &amp; B"), "Good film\nA & B");
  const review = (name, createdAt) => ({ name, comment: "Same words", createdAt });
  const merged = mergeReviews([review("Al", "2020")], [review("al", "2021"), review("Cy", "2022")]);
  assert.deepEqual(
    merged.map(({ name }) => name),
    ["Al", "Cy"]
  );
});
