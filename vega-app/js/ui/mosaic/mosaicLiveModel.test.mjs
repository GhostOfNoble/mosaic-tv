import assert from "node:assert/strict";
import test from "node:test";
import {
  HALF_HOUR,
  LIVE,
  earlierThan,
  guideCells,
  guideLayout,
  guideScroll,
  laterThan,
  pickedProgramme,
  visibleRows,
  windowStart
} from "./mosaicLiveModel.js";

const now = 1_000 * HALF_HOUR + 600;
const programme = (title, from, to) => ({ title, start: now + from * 60, end: now + to * 60 });
const list = [programme("a", -20, 40), programme("b", 40, 100), programme("c", 100, 190)];

test("right goes to the next programme and left comes back to now", () => {
  const second = laterThan(list, null, now);
  assert.equal(second, list[1].start);
  assert.equal(pickedProgramme(list, second, now).title, "b");
  const third = laterThan(list, second, now);
  assert.equal(third, list[2].start);
  assert.equal(earlierThan(list, third, now), second);
  assert.equal(earlierThan(list, second, now), null);
  assert.equal(pickedProgramme(list, null, now), null);
});

test("with no guide, right moves by half hours and stops twelve hours ahead", () => {
  assert.equal(laterThan([], null, now), 1_001 * HALF_HOUR);
  assert.equal(laterThan([], now + 12 * 3600, now), null);
});

test("the guide's window keeps an hour of the picked programme in view", () => {
  assert.equal(windowStart(now), 1_000 * HALF_HOUR);
  assert.equal(windowStart(now, now + 1200), 1_000 * HALF_HOUR);
  const cursor = now + 3 * 3600;
  const start = windowStart(now, cursor);
  assert.ok(cursor >= start && cursor + 3600 <= start + 4 * HALF_HOUR);
});

test("slivers at the edge are left out unless they're picked", () => {
  const start = windowStart(now);
  const thin = programme("thin", 105, 200);
  assert.equal(guideCells([thin], start, now, null).length, 0);
  assert.equal(guideCells([thin], start, now, thin.start).length, 1);
  const [cell] = guideCells(list, start, now, null);
  assert.equal(cell.left, 0);
  assert.equal(cell.clipped, true);
  assert.equal(cell.isNow, true);
});

test("the list scrolls only when the focused row would leave the screen", () => {
  const layout = guideLayout(100, [
    { index: 0, title: "A" },
    { index: 50, title: "B" }
  ]);
  assert.equal(guideScroll(layout, 1, 0), 0);
  const down = guideScroll(layout, 10, 0);
  assert.ok(layout.rows[10].top + LIVE.rowHeight <= down + LIVE.gridHeight);
  assert.equal(guideScroll(layout, 9, down), down);
  assert.equal(guideScroll(layout, 0, down), 0);
  assert.ok(visibleRows(layout, down).length < 12);
});
