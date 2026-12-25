import assert from "node:assert/strict";
import test from "node:test";
import { shortDate, upcomingDate } from "../../data/local/releaseRemindersStore.js";
import {
  averageOf,
  castAndLeads,
  creditLines,
  episodesOf,
  metaLine,
  moveOnPage,
  peopleRows,
  runtimeText,
  seasonsOf,
  watchable
} from "./mosaicDetailsModel.js";

const episode = (season, number, released = "2020-01-01") => ({
  season,
  episode: number,
  released
});
const page = { synopsis: true, menu: 3, collection: 2 };

test("runtimes read the same however they're written", () => {
  ["126", "126 min", "2h 6min", "02:06"].forEach((value) =>
    assert.equal(runtimeText(value), "2h 6m")
  );
  assert.equal(runtimeText(120), "2h");
  assert.equal(runtimeText("48 min"), "48m");
  assert.equal(runtimeText(null), "");
});

test("up and down go through the page in order", () => {
  const path = [{ zone: "synopsis", at: 0 }];
  for (let next = path[0]; next; next = moveOnPage(next, "down", page)) path.push(next);
  assert.deepEqual(
    path.slice(1).map(({ zone, at }) => `${zone}${at}`),
    ["synopsis0", "rate0", "play0", "menu0", "menu1", "menu2", "collection0"]
  );
  assert.deepEqual(moveOnPage({ zone: "collection", at: 1 }, "up", page), { zone: "menu", at: 2 });
  assert.equal(moveOnPage({ zone: "rate", at: 4 }, "right", page), null);
  assert.equal(moveOnPage({ zone: "rate", at: 1 }, "up", { ...page, synopsis: false }), null);
  assert.equal(moveOnPage({ zone: "play", at: 0 }, "left", page), null);
});

test("specials come last and episodes in order", () => {
  const episodes = [episode(0, 1), episode(2, 2), episode(2, 1), episode(1, 1)];
  assert.deepEqual(seasonsOf(episodes), [1, 2, 0]);
  assert.deepEqual(
    episodesOf(episodes, 2).map((one) => one.episode),
    [1, 2]
  );
  assert.deepEqual(metaLine({ releaseInfo: "2020" }, episodes, true), ["2020", "2 Seasons"]);
});

test("a random pick is never a special or something still to come", () => {
  const episodes = [
    episode(0, 1),
    episode(1, 1),
    episode(1, 2, "2999-01-01"),
    episode(2, 1, "2999-01-01")
  ];
  assert.deepEqual(watchable(episodes), [episodes[1]]);
});

test("whoever leads a title is kept apart from its cast", () => {
  const people = [
    { name: "Ada", character: "Kay" },
    { name: "Rosa", character: "Creator" },
    { name: "Sam", character: "Creator" }
  ];
  const { cast, leads } = castAndLeads({}, people);
  assert.deepEqual(creditLines({ cast, leads }, true), [
    ["Cast:", "Ada"],
    ["Creators:", "Rosa, Sam"]
  ]);
});

test("companies start rows of their own", () => {
  const rows = peopleRows([1, 2, 3, 4], ["net"]);
  assert.deepEqual(
    rows.map(({ group, first, entries }) => [group, first, entries.length]),
    [
      [0, true, 3],
      [0, false, 1],
      [1, true, 1]
    ]
  );
  assert.equal(averageOf(["8", null, "6"]), 7);
});

test("an upcoming day is known from a date or from the year alone", () => {
  const now = new Date(2026, 11, 24);
  assert.equal(shortDate(upcomingDate("2027-02-03", "", now), now), "3 Feb 2027");
  assert.equal(upcomingDate("2026-12-01", "2027", now), null);
  assert.equal(shortDate(upcomingDate("", "2028", now), now), "1 Jan 2028");
  assert.equal(upcomingDate("", "2026", now), null);
});
