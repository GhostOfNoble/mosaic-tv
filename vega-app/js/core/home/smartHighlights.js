// Which themed rows Home shows today (Android: core/home/smart/SmartHighlightPlanner.kt): the same all day, different
// the next, and nearer to what the profile watches.
import { THEMES } from "./smartHighlightThemes.js";

export { SMART_PREFIX } from "./builtInRanking.js";
export const THEMES_SHOWN = 3;
/** Tried as well, in case some come back too thin. */
export const THEMES_SPARE = 3;
const AFFINITY_WEIGHT = 0.6;
const RECENCY_PENALTY = [0, 0.9, 0.6, 0.3];
const MIN_TITLES = 8;
const MAX_TITLES = 20;
const TITLE_DAYS = 3;
const PAGES = 3;

/** A repeatable run of numbers from 0 to 1 (mulberry32). */
function numbers(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Genre weights from titles' genres: the most liked genre is 1, a disliked one can reach -1. */
export function genreAffinity(titles) {
  const sums = new Map();
  titles.forEach(({ genres, weight }) =>
    new Set(genres).forEach((genre) => sums.set(genre, (sums.get(genre) || 0) + weight))
  );
  const values = [...sums.values()];
  const most = Math.max(0, ...values) || Math.max(0, ...values.map(Math.abs)) || 1;
  return new Map([...sums].map(([genre, sum]) => [genre, Math.max(-1, Math.min(1, sum / most))]));
}

/** The themes that aren't hidden, best first for this day. One shown in the last three days sinks. */
export function orderThemes({ hidden, today, seed, affinity, lastShown }) {
  const next = numbers(today * 31 + seed);
  return THEMES.map((theme) => {
    const fit = theme.genres.reduce((sum, genre) => sum + (affinity.get(genre) || 0), 0);
    const penalty = RECENCY_PENALTY[today - lastShown[theme.id]] || 0;
    const score = next() + Math.max(-1, Math.min(1, fit)) * AFFINITY_WEIGHT - penalty;
    return { theme, score };
  })
    .filter(({ theme }) => !hidden.includes(theme.id))
    .sort((a, b) => b.score - a.score)
    .map(({ theme }) => theme);
}

/** The rows with enough titles, no title twice. Titles shown in the last few days go last. */
export function pickThemes(fetched, lastShown, today) {
  const used = new Set();
  const picked = [];
  const isRecent = ({ id }) => {
    const days = today - lastShown[id];
    return days > 0 && days <= TITLE_DAYS;
  };
  [true, false].forEach((needNew) => {
    fetched.forEach(({ theme, items }) => {
      if (picked.length >= THEMES_SHOWN || picked.some((row) => row.theme === theme)) return;
      const free = items.filter(
        ({ id }, at) => !used.has(id) && items.findIndex((item) => item.id === id) === at
      );
      const fresh = free.filter((item) => !isRecent(item));
      if ((needNew ? fresh : free).length < MIN_TITLES) return;
      const shown = [...fresh, ...free.filter(isRecent)].slice(0, MAX_TITLES);
      shown.forEach(({ id }) => used.add(id));
      picked.push({ theme, items: shown });
    });
  });
  return picked;
}

/** TMDB's page 1, 2 or 3 by day, so that a theme that comes back shows something else. */
export function smartPage(id, today) {
  const sum = Array.from(id).reduce((total, char) => total + char.charCodeAt(0), 0);
  return 1 + ((today + sum) % PAGES);
}

/** A theme's query in TMDB's words. */
export function discoverQuery(query, show, page) {
  const date = show ? "first_air_date" : "primary_release_date";
  const parameters = {
    page,
    sort_by: query.sort || "popularity.desc",
    "vote_count.gte": query.minVotes,
    "vote_count.lte": query.maxVotes,
    "vote_average.gte": query.minRating,
    with_genres: query.genres,
    without_genres: query.withoutGenres,
    with_keywords: query.keywords,
    "with_runtime.gte": query.runtimeMin,
    "with_runtime.lte": query.runtimeMax,
    [`${date}.lte`]: query.releasedBefore
  };
  return Object.entries(parameters)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `&${name}=${encodeURIComponent(value)}`)
    .join("");
}
