import assert from "node:assert/strict";
import test from "node:test";
import { factsFromMeta, statusFrom } from "../../core/calendar/showFacts.js";
import {
  calendarEntries,
  calendarLines,
  isBigDay,
  monthDays,
  relativeDays,
  rowText
} from "./mosaicCalendarModel.js";

const now = new Date(2026, 11, 24, 15);
const show = (contentId, ...dates) => ({
  contentId,
  name: contentId,
  episodes: dates.map((released, at) => ({ season: 2, episode: at + 1, released }))
});
const list = (series, facts = {}) =>
  calendarEntries({ series, facts, hasReminder: (id) => id === "b", now });

test("each show is there once, soonest first, with ended shows left out", () => {
  const entries = list(
    [
      show("later", "2027-03-01"),
      show("b", "2026-12-20", "2026-12-24", "2026-12-31"),
      show("week", "2026-12-30"),
      show("gone", "2026-12-01"),
      show("waiting", "2026-12-01"),
      show("unasked")
    ],
    { gone: { status: "ended" }, waiting: { status: "returning", last: null } }
  );
  assert.deepEqual(
    entries.map(({ id, group }) => [id, group]),
    [
      ["b", "today"],
      ["week", "week"],
      ["later", "later"],
      ["waiting", "none"]
    ]
  );
  assert.equal(entries[0].reminder, true);
  assert.equal(rowText(entries[0]), "Thu 24 Dec · S2 E2");
  const { lines } = calendarLines(entries);
  assert.equal(lines.filter(({ heading }) => heading).length, 4);
});

test("premieres and finales are big days, a mid-season finale isn't", () => {
  const next = { season: 2, episode: 1, kind: "mid_season" };
  const [premiere] = list([show("a", "2026-12-25")]);
  const [middle] = list([show("a", "2026-12-25")], { a: { next } });
  assert.equal(isBigDay(premiere), true);
  assert.equal(isBigDay(middle), false);
});

test("a month has whole weeks, from the right day", () => {
  const days = monthDays(new Date(2026, 11, 1), 1);
  assert.equal(days.length, 35);
  assert.equal(days[0].getDate(), 30);
  assert.equal(monthDays(new Date(2027, 7, 1), 1).length, 42);
});

test("days away read as people say them", () => {
  assert.deepEqual([0, 1, 13, 14, 60].map(relativeDays), [
    "Today",
    "Tomorrow",
    "In 13 days",
    "In 2 weeks",
    "In 2 months"
  ]);
});

test("an add-on's own details say what's next", () => {
  const facts = factsFromMeta(
    {
      status: "Continuing",
      videos: [
        { season: 1, number: 1, released: "2026-01-01", name: "One" },
        { season: 0, number: 1, released: "2027-01-01" },
        { season: 1, number: 2, released: "2027-01-01", overview: "Two" }
      ]
    },
    now.getTime()
  );
  assert.equal(facts.last.name, "One");
  assert.equal(facts.next.episode, 2);
  assert.equal(facts.status, "returning");
  assert.equal(statusFrom("Canceled"), "canceled");
});
