import assert from "node:assert/strict";
import test from "node:test";
import { LiveMatch } from "./liveMatch.js";

const now = Date.parse("2026-07-01T10:00:00Z");
const match = (item) => LiveMatch.of({ id: "xtl:1", type: "tv", ...item }, now);

test("a match before kick-off", () => {
  const found = match({
    name: "Coventry City vs Ipswich Town · 20:00",
    description: "Premier League · Coventry Building Society Arena",
    released: "2026-07-01T19:00:00Z",
    poster: "https://addon.test/poster.svg?h=https://art.test/h.png&a=http://art.test/a.png"
  });
  assert.deepEqual(found.teams, ["Coventry", "Ipswich"]);
  assert.equal(found.competition, "Premier League");
  assert.equal(found.venue, "Coventry Building Society Arena");
  assert.equal(found.live, false);
  assert.equal(found.homeCrest, "https://art.test/h.png");
  assert.equal(found.awayCrest, "");
  assert.equal(LiveMatch.timeLabel(found.kickoff), "20:00");
  assert.equal(LiveMatch.dayLabel(found.kickoff, now), "Today");
});

test("a match that's on, and one that's over", () => {
  const on = match({
    name: "🔴 1–0 · 63' · Coventry City vs Ipswich Town",
    status: "LIVE 63' · 1–0"
  });
  assert.deepEqual(
    [on.title, on.live, on.minute, on.score],
    ["Coventry City vs Ipswich Town", true, "63'", "1–0"]
  );
  const over = match({ name: "Leeds United v Everton", status: "FT · 2–1" });
  assert.deepEqual([over.finished, over.score, over.live], [true, "2–1", false]);
});

test("older items give kick-off as a UK clock time", () => {
  const { kickoff, venue } = match({
    name: "Inter vs Roma",
    description: "Serie A · kick-off 16:30 UK time"
  });
  assert.equal(kickoff, Date.parse("2026-07-01T15:30:00Z") / 1000);
  assert.equal(venue, "");
});

test("channels, films and shows are not matches", () => {
  assert.equal(match({ name: "Sky Sports 1" }), null);
  assert.equal(LiveMatch.of({ id: "tt1", type: "movie", name: "Kramer vs. Kramer" }), null);
});
