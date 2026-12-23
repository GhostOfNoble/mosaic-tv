// The parts of Mosaic's Search page that are only sums and lists: the keyboard, the rows of the lists and where the
// posters scroll to.
import { BrowseRepository } from "../../core/browse/browseRepository.js";

export const TRENDING = Object.freeze({ id: "trending", label: "Trending" });

const SORTS = [
  { label: "Popular", sort: "popular" },
  { label: "Latest", sort: "latest" },
  { label: "Most Rated", sort: "rated" }
];

export const MODES = [
  { mode: "movies", label: "Movies" },
  { mode: "shows", label: "Shows" },
  { mode: "anime", label: "Anime" },
  { mode: "all", label: "All" }
];

export const genreRows = (mode) => [TRENDING, ...BrowseRepository.genres(mode)];

/** The second list: today or this week for Trending, else the sorts and the genre's keywords. */
export function entryRows(genre) {
  const tmdb = BrowseRepository.usesTmdb();
  if (genre === TRENDING) {
    const day = { label: "Today", trending: "day" };
    return tmdb ? [day, { label: "This week", trending: "week" }] : [day];
  }
  if (!tmdb) return SORTS.filter(({ sort }) => sort !== "latest");
  return [...SORTS, ...genre.keywords.map((keyword) => ({ label: keyword.label, keyword }))];
}

export function requestFor(mode, genre, { trending, sort, keyword }) {
  if (genre === TRENDING) return { mode, trending: trending || "day" };
  return { mode, genre, sort: sort || "popular", keyword };
}

// ---- The keyboard: ten columns ----

const letters = (text) => [...text].map((char) => ({ char, span: 1 }));
const LAST_ROW = [
  { action: "clear", label: "Clear", span: 2 },
  { action: "space", icon: "space_bar", span: 5 },
  { action: "done", label: "Done", span: 3 }
];
const DELETE = { action: "delete", icon: "backspace", span: 2 };

export const KEYBOARDS = {
  letters: [
    letters("qwertyuiop"),
    letters("asdfghjkl'"),
    [{ action: "page", label: "?123", span: 1 }, ...letters("zxcvbnm"), DELETE],
    LAST_ROW
  ],
  symbols: [
    letters("1234567890"),
    letters("-&:.,!?()+"),
    [{ action: "page", label: "ABC", span: 1 }, ...letters("éèàçôüñ"), DELETE],
    LAST_ROW
  ]
};

const starts = (row) =>
  row.map((_, at) => row.slice(0, at).reduce((sum, { span }) => sum + span, 0));

/** The key a move lands on, or null past the edge. Up and Down go to whichever key is above or below the middle. */
export function moveKey(rows, { row, at }, direction) {
  if (direction === "left") return at > 0 ? { row, at: at - 1 } : null;
  if (direction === "right") return rows[row][at + 1] ? { row, at: at + 1 } : null;
  const next = row + (direction === "down" ? 1 : -1);
  if (!rows[next]) return null;
  const middle = starts(rows[row])[at] + (rows[row][at].span - 1) / 2;
  const from = starts(rows[next]);
  return { row: next, at: from.filter((start) => start <= middle).length - 1 };
}

/** What a key does to the text, or null if it changes nothing. */
export function typeKey(text, { char, action }) {
  if (char) return text + char;
  if (action === "space") return text.trim() && !text.endsWith(" ") ? `${text} ` : null;
  if (action === "delete") return text ? [...text].slice(0, -1).join("") : null;
  if (action === "clear") return text ? "" : null;
  return null;
}

// ---- Scrolling ----

/** Keeps what has focus about a third of the way down, without leaving a gap at either end. */
export const scrollTo = (top, view, total) =>
  Math.round(Math.max(0, Math.min(top - view * 0.3, total - view)));

export const COLUMNS = 5;
export const ROW = 356;

/** The first and last poster of the rows on screen, and one row either side. */
export function shownPosters(scroll, view, count) {
  const first = Math.max(0, Math.floor(scroll / ROW) - 1);
  const last = Math.ceil((scroll + view) / ROW) + 1;
  return [first * COLUMNS, Math.min(count, last * COLUMNS) - 1];
}

/** The poster a move lands on, or null past the edge. Down onto a short last row takes its last poster. */
export function movePoster(at, count, direction) {
  if (direction === "left") return at % COLUMNS ? at - 1 : null;
  if (direction === "right") return at % COLUMNS < COLUMNS - 1 && at + 1 < count ? at + 1 : null;
  if (direction === "up") return at >= COLUMNS ? at - COLUMNS : null;
  const lastRow = Math.floor((count - 1) / COLUMNS);
  return Math.floor(at / COLUMNS) < lastRow ? Math.min(at + COLUMNS, count - 1) : null;
}

export function comingOn(released, now = new Date()) {
  const date = new Date(released || "");
  if (Number.isNaN(date.getTime()) || date <= now) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}
