// How the Watchlist is filtered, sorted and moved through.
import { SORTS } from "../../core/bins/bins.js";

export const COLUMNS = 5;
export const COLUMN = 330;
export const ROW = 462;
export const GRID_TOP = 260;
export const FILTERS = [
  { id: "all", label: "All" },
  { id: "movies", label: "Movies" },
  { id: "shows", label: "Shows" }
];
const BOTTOM = 40;

const isFilm = ({ type }) => String(type).toLowerCase() === "movie";

export function arrange(titles, filter, sort) {
  const { compare } = SORTS.find(({ id }) => id === sort) || SORTS[0];
  return titles
    .filter((title) => filter === "all" || isFilm(title) === (filter === "movies"))
    .sort(compare);
}

/** How far the page has moved up: not at all in the first row, then the row in focus sits near the middle. */
export function scrollFor(at, count, view = 1080) {
  const row = Math.floor(at / COLUMNS);
  const total = GRID_TOP + Math.ceil(count / COLUMNS) * ROW + BOTTOM;
  if (row <= 0 || total <= view) return 0;
  return Math.min(total - view, GRID_TOP + row * ROW - 300);
}

/** The first and last title of the rows on screen, and one row either side. */
export function shownTitles(scroll, count, view = 1080) {
  const first = Math.max(0, Math.floor((scroll - GRID_TOP) / ROW) - 1);
  const last = Math.floor((scroll + view - GRID_TOP) / ROW) + 1;
  return [first * COLUMNS, Math.min(count, (last + 1) * COLUMNS) - 1];
}
