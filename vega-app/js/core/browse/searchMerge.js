// Turns what each add-on found into one grid, as the Android app does (ui/screens/search/SearchResultsMerger.kt).

/** Small letters without accents, and single spaces for everything that isn't a letter or a number. */
export const normalizeTitle = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s!-/:-@[-`{-\u00bf\u2000-\u206f\u3000-\u303f]+/g, " ")
    .trim();

const isShow = ({ type }) => type !== "movie";
const titleKey = (item) =>
  `${normalizeTitle(item.name)}|${String(item.releaseInfo || "").slice(0, 4)}|${isShow(item)}`;
const fits = (filter) => (item) =>
  filter === "movies" ? !isShow(item) : filter === "shows" ? isShow(item) : true;

/** 0 the title itself, 1 starts with it, 2 has every word typed, 3 anything else. */
function matchRank(title, query) {
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  const words = title.split(" ");
  return query.split(" ").every((typed) => words.some((word) => word.startsWith(typed))) ? 2 : 3;
}

/**
 * @param lists what each add-on list found, in the order the add-ons are in
 * @param ranked TMDB's matches. They set the order, each shown as the add-on's own copy where there is one; what
 *   TMDB doesn't know follows.
 */
export function mergeResults(lists, query, filter = "all", ranked = []) {
  const seenIds = new Set();
  const seenTitles = new Set();
  const wanted = lists.map((list) => list.filter(fits(filter)));
  const found = [];
  const longest = Math.max(0, ...wanted.map((list) => list.length));
  for (let at = 0; at < longest; at += 1) {
    wanted.forEach((list) => {
      const item = list[at];
      if (!item || seenIds.has(item.id)) return;
      seenIds.add(item.id);
      const key = titleKey(item);
      if (seenTitles.has(key)) return;
      seenTitles.add(key);
      found.push({ item, key });
    });
  }
  const typed = normalizeTitle(query);
  const byMatch = found
    .map((entry, at) => ({ ...entry, at, rank: matchRank(normalizeTitle(entry.item.name), typed) }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at);
  const own = new Map(byMatch.map(({ key, item }) => [key, item]));
  const merged = new Map();
  ranked.filter(fits(filter)).forEach((item) => {
    const key = titleKey(item);
    if (!merged.has(key)) merged.set(key, own.get(key) || item);
  });
  byMatch.forEach(({ key, item }) => {
    if (!merged.has(key)) merged.set(key, item);
  });
  return [...merged.values()];
}
