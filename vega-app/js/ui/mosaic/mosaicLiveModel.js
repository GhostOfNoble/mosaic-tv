// The sums behind Mosaic's Live TV guide: where rows, headings and programmes go, and which programme the remote
// moves to. Sizes are the Android app's (ui/screens/live/LiveScreen.kt) at 2 px per dp. Times are epoch seconds.
import { isOnAt } from "../../core/live/liveGuide.js";

export const HALF_HOUR = 30 * 60;
export const WINDOW = 4 * HALF_HOUR;
const AHEAD = 12 * 60 * 60;
const TOO_THIN = 8 * 60;

export const LIVE = Object.freeze({
  groupStep: 78,
  groupsHeight: 878,
  rowHeight: 92,
  rowStep: 104,
  headingStep: 64,
  gridHeight: 578,
  gridWidth: 994,
  cellGap: 16,
  spare: 208
});

/** Rows and headings from top to bottom. */
export function guideLayout(count, headings = []) {
  const titles = new Map(headings.map(({ index, title }) => [index, title]));
  const rows = [];
  const marks = [];
  let top = 0;
  for (let index = 0; index < count; index += 1) {
    const title = titles.get(index);
    if (title) {
      marks.push({ top, title });
      top += LIVE.headingStep;
    }
    rows.push({ top, reveal: title ? top - LIVE.headingStep : top });
    top += LIVE.rowStep;
  }
  return { rows, marks, height: top };
}

/** Moves the list only as far as it must to keep the focused row (and its heading) on screen. */
export function guideScroll(layout, focused, scroll) {
  const row = layout.rows[focused];
  if (!row) return 0;
  const bottom = row.top + LIVE.rowHeight;
  const next = Math.max(Math.min(scroll, row.reveal), bottom - LIVE.gridHeight + 12);
  return Math.max(0, next);
}

export function visibleRows(layout, scroll, spare = LIVE.spare) {
  const indexes = [];
  layout.rows.forEach(({ top }, index) => {
    if (top + LIVE.rowHeight > scroll - spare && top < scroll + LIVE.gridHeight + spare) {
      indexes.push(index);
    }
  });
  return indexes;
}

export function listScroll(index, count, scroll) {
  const top = index * LIVE.groupStep;
  const most = Math.max(0, count * LIVE.groupStep - LIVE.groupsHeight);
  const next = Math.max(Math.min(scroll, top), top + 2 * LIVE.groupStep - LIVE.groupsHeight);
  return Math.min(most, Math.max(0, next));
}

/** The guide's left edge: the last half hour, moved along so the picked programme has an hour in view. */
export function windowStart(now, cursor = null) {
  const base = now - (now % HALF_HOUR);
  if (cursor === null) return base;
  const steps = Math.ceil((cursor + 2 * HALF_HOUR - base - WINDOW) / HALF_HOUR);
  return base + Math.max(0, steps) * HALF_HOUR;
}

/** Right: the next programme, or the next half hour where there's no guide. Null when that's too far ahead. */
export function laterThan(programmes, cursor, now) {
  const at = cursor ?? now;
  const next =
    programmes.find(({ start }) => start > at)?.start ?? at - (at % HALF_HOUR) + HALF_HOUR;
  return next <= now + AHEAD ? next : null;
}

/** Left: back a programme. Null is "now". */
export function earlierThan(programmes, cursor, now) {
  const current = programmes.find((programme) => isOnAt(programme, cursor))?.start ?? cursor;
  const before = programmes.filter(({ start }) => start < current).pop();
  const target = before?.start ?? current - HALF_HOUR;
  return target > now ? target : null;
}

/** The later programme the remote is on, or null at now. */
export function pickedProgramme(programmes, cursor, now) {
  if (cursor === null) return null;
  const programme = programmes.find((item) => isOnAt(item, cursor));
  return programme && programme.start > now ? programme : null;
}

/** The programme cells for one row, in px from the start of the grid. */
export function guideCells(programmes, start, now, cursor) {
  const end = start + WINDOW;
  const at = cursor ?? now;
  const scale = LIVE.gridWidth / WINDOW;
  return programmes
    .filter((programme) => programme.end > start && programme.start < end)
    .map((programme) => {
      const from = Math.max(programme.start, start);
      const to = Math.min(programme.end, end);
      const picked = isOnAt(programme, at);
      return {
        programme,
        picked,
        isNow: isOnAt(programme, now),
        clipped: programme.start < start,
        thin: to - from < TOO_THIN && !picked,
        left: Math.round((from - start) * scale),
        width: Math.max(8, Math.round((to - from) * scale) - LIVE.cellGap)
      };
    })
    .filter(({ thin }) => !thin);
}

const clockFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short" });

export const clockText = (seconds) => clockFormat.format(seconds * 1000);

/** The time, with the day in front when it isn't today (Tue 01:00). */
export function dayClockText(seconds, now) {
  const sameDay = new Date(seconds * 1000).toDateString() === new Date(now * 1000).toDateString();
  return sameDay ? clockText(seconds) : `${dayFormat.format(seconds * 1000)} ${clockText(seconds)}`;
}

export function timeLeft(programme, now) {
  const minutes = Math.max(0, Math.floor((programme.end - now) / 60));
  return minutes >= 60
    ? `${Math.floor(minutes / 60)} h ${minutes % 60} left`
    : `${minutes} min left`;
}
