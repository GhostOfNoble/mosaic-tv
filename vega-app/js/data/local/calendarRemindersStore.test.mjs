import assert from "node:assert/strict";
import test from "node:test";

const stored = new Map();
globalThis.localStorage = {
  getItem: (key) => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, String(value)),
  removeItem: (key) => stored.delete(key)
};
const { CalendarReminders } = await import("./calendarRemindersStore.js");

const series = [
  {
    contentId: "a",
    name: "A",
    episodes: ["2026-12-20", "2026-12-25", "2027-01-01"].map((released, at) => ({
      season: 1,
      episode: at + 1,
      released
    }))
  }
];
const on = (month, day) => new Date(2026, month - 1, day, 12);

test("each episode is said once, and not those from before", () => {
  CalendarReminders.toggle("a", "A", on(12, 24));
  assert.deepEqual(CalendarReminders.takeDue(series, on(12, 24)), []);
  assert.deepEqual(CalendarReminders.takeDue(series, on(12, 26)), [
    { title: "A", season: 1, episode: 2 }
  ]);
  assert.deepEqual(CalendarReminders.takeDue(series, on(12, 27)), []);
  assert.equal(CalendarReminders.takeDue(series, on(13, 1)).length, 1);
});

test("the dot shows on a day with an episode until the Calendar is opened", () => {
  assert.equal(CalendarReminders.hasNews(series, on(12, 24)), false);
  assert.equal(CalendarReminders.hasNews(series, on(12, 25)), true);
  CalendarReminders.markSeen(on(12, 25));
  assert.equal(CalendarReminders.hasNews(series, on(12, 25)), false);
});
