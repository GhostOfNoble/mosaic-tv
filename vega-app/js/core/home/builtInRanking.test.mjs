import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN,
  forYouSeeds,
  isNew,
  mostRecentViewed,
  placeBuiltIns,
  scoreForYou,
  titleKey
} from "./builtInRanking.js";

const done = (item) => item.done === true;
const progress = [
  {
    contentId: "tt1",
    contentType: "movie",
    title: "Seen",
    positionMs: 1,
    updatedAt: 5,
    done: true
  },
  { contentId: "tt2", contentType: "movie", title: "Half", positionMs: 1_500_000, updatedAt: 9 },
  { contentId: "tt3", contentType: "movie", title: "Barely", positionMs: 60_000, updatedAt: 12 }
];
const watched = [{ contentId: "tt4", contentType: "series", title: "Show", watchedAt: 7 }];
const none = { titles: {}, episodes: {} };

test("Because You Watched follows the last title watched for 20 minutes", () => {
  assert.equal(mostRecentViewed(progress, watched, done).id, "tt2");
  assert.equal(mostRecentViewed([], [], done), undefined);
});

test("For You starts from finished and liked titles, loved ones counting most", () => {
  const ratings = {
    titles: {
      tt4: { type: "series", name: "Show", rating: "love", at: 3 },
      tt1: { type: "movie", name: "Seen", rating: "dislike", at: 4 }
    },
    episodes: { "1:1:tt9": { id: "tt9", type: "series", name: "Fan", rating: "like", at: 2 } }
  };
  const seeds = forYouSeeds(progress, watched, ratings, done);
  assert.deepEqual(
    seeds.map(({ id }) => id),
    ["tt4", "tt9"]
  );
  assert.equal(seeds[0].weight, 2);
});

test("titles recommended twice come first, and known ones are left out", () => {
  const item = (id, name = id) => ({ id, name });
  const keep = isNew(progress, watched, none);
  const picked = scoreForYou(
    [
      { items: [item("a"), item("b"), item("tmdb:9", "HALF")], weight: 1 },
      { items: [item("b")], weight: 0.6 }
    ],
    keep,
    [[item("a")]]
  );
  assert.deepEqual(
    picked.map(({ id }) => id),
    ["b", "a"]
  );
  assert.equal(titleKey("Spider-Man: 2"), titleKey("spider man 2"));
  assert.equal(titleKey("الرسالة").length > 0, true);
});

test("Home's own rows take the places they have on Android", () => {
  const built = Object.values(BUILT_IN).map((key) => ({ key }));
  const rows = [
    { key: "cw" },
    { key: "live", live: true, source: { type: "tv" } },
    { key: "films", source: { type: "movie" } },
    { key: "shows", source: { type: "series" } }
  ];
  assert.deepEqual(
    placeBuiltIns(rows, built, 1).map(({ key }) => key),
    [
      "cw",
      BUILT_IN.trending,
      BUILT_IN.because,
      BUILT_IN.forYou,
      "live",
      "films",
      BUILT_IN.topMovies,
      "shows",
      BUILT_IN.topShows
    ]
  );
});
