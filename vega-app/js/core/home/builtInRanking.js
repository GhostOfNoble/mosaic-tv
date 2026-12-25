// Which titles Home's own rows are based on, how For You scores what TMDB recommends, and where the rows go
// (Android: core/home/BuiltInRanking.kt, Taste.kt and HomeRowOrder.kt).
const LOVE_WEIGHT = 2;
const LIKE_WEIGHT = 1.4;
const EPISODE_FAN_WEIGHT = 1.1;
const WATCHED_WEIGHT = 1;
const DISLIKE_PENALTY = 0.8;
const MAX_SEEDS = 8;
const VIEWED_AFTER_MS = 20 * 60_000;

// The day's themed rows, such as Heist Night: this and the theme's id.
export const SMART_PREFIX = "smart:";

export const BUILT_IN = Object.freeze({
  trending: "builtin:trending_week",
  because: "builtin:because_you_watched",
  forYou: "builtin:for_you",
  topMovies: "builtin:top_movies_today",
  topShows: "builtin:top_shows_today"
});

const newestFirst = (a, b) => b.at - a.at;
const byRank = (rank) => 1 / (1 + rank * 0.6);
const byPosition = (position) => Math.max(0.05, 1 - position * 0.02);

/** Only the letters and digits of a name, in any alphabet, so that "Spider-Man" and "Spider Man" are the same. */
export const titleKey = (name) =>
  Array.from(String(name || "").toLowerCase())
    .filter(
      (char) => /[0-9]/.test(char) || char.toLowerCase() !== char.toUpperCase() || char > "\u02ff"
    )
    .join("");

const progressSeed = (item) => ({
  id: item.contentId,
  type: item.contentType,
  title: item.title || item.name || "",
  at: Number(item.updatedAt || 0)
});
const watchedSeed = (item) => ({
  id: item.contentId,
  type: item.contentType,
  title: item.title || "",
  at: Number(item.watchedAt || 0)
});
const ratedTitles = (ratings) =>
  Object.entries(ratings.titles).map(([id, about]) => ({ ...about, id, title: about.name || "" }));

/** The title watched last for long enough to count (20 minutes), or to the end. */
export function mostRecentViewed(progress, watched, isCompleted) {
  const passed = progress.filter(
    (item) => Number(item.positionMs || 0) >= VIEWED_AFTER_MS || isCompleted(item)
  );
  return [...passed.map(progressSeed), ...watched.map(watchedSeed)]
    .filter(({ title }) => title)
    .sort(newestFirst)[0];
}

/** Shows with liked episodes and no thumb of their own. */
function episodeFans(ratings) {
  const shows = new Map();
  Object.values(ratings.episodes).forEach((episode) => {
    if (ratings.titles[episode.id] || !episode.name) return;
    const show = shows.get(episode.id) || { score: 0, at: 0 };
    show.score += { love: 2, like: 1, dislike: -1 }[episode.rating] || 0;
    if (episode.at >= show.at) {
      Object.assign(show, {
        id: episode.id,
        type: episode.type,
        title: episode.name,
        at: episode.at
      });
    }
    shows.set(episode.id, show);
  });
  return [...shows.values()]
    .filter(({ score }) => score > 0)
    .map(({ id, type, title, at }) => ({ id, type, title, at, weight: EPISODE_FAN_WEIGHT }));
}

/** What For You starts from: watched and liked titles, newest first, the loved and the recent ones counting most. */
export function forYouSeeds(progress, watched, ratings, isCompleted) {
  const rated = ratedTitles(ratings);
  const disliked = new Set(rated.filter(({ rating }) => rating === "dislike").map(({ id }) => id));
  const liked = rated
    .filter(({ rating, title }) => rating !== "dislike" && title)
    .map(({ id, type, title, at, rating }) => ({
      ...{ id, type, title, at },
      weight: rating === "love" ? LOVE_WEIGHT : LIKE_WEIGHT
    }));
  const seen = [...progress.filter(isCompleted).map(progressSeed), ...watched.map(watchedSeed)]
    .filter(({ id, title }) => title && !disliked.has(id))
    .sort(newestFirst)
    .map((seed) => ({ ...seed, weight: WATCHED_WEIGHT }));
  const seeds = new Map();
  [...liked, ...episodeFans(ratings), ...seen].forEach((seed) => {
    if (!(seeds.get(seed.id)?.weight >= seed.weight)) seeds.set(seed.id, seed);
  });
  return [...seeds.values()]
    .sort(newestFirst)
    .slice(0, MAX_SEEDS)
    .map((seed, rank) => ({ ...seed, weight: seed.weight * byRank(rank) }));
}

/** Titles marked "not for me", newest first. */
export const dislikedSeeds = (ratings) =>
  ratedTitles(ratings)
    .filter(({ rating, title }) => rating === "dislike" && title)
    .sort(newestFirst);

/** Leaves out what's been started, watched or rated. TMDB has ids of its own, so names are compared too. */
export function isNew(progress, watched, ratings) {
  const known = [
    ...progress.map(progressSeed),
    ...watched.map(watchedSeed),
    ...ratedTitles(ratings)
  ];
  const ids = new Set(known.map(({ id }) => id));
  const names = new Set(known.map(({ title }) => titleKey(title)).filter(Boolean));
  return ({ id, name }) => !ids.has(id) && !names.has(titleKey(name));
}

/** Titles recommended for several seeds add up; what goes with a disliked title loses score. */
export function scoreForYou(recommended, keep, penalties = [], limit = 20) {
  const scores = new Map();
  recommended.forEach(({ items, weight }) => {
    items.forEach((item, position) => {
      if (!keep(item)) return;
      const entry = scores.get(item.id) || { item, score: 0 };
      entry.score += weight * byPosition(position);
      scores.set(item.id, entry);
    });
  });
  penalties.forEach((items, rank) => {
    items.forEach((item, position) => {
      const entry = scores.get(item.id);
      if (entry) entry.score -= DISLIKE_PENALTY * byRank(rank) * byPosition(position);
    });
  });
  return [...scores.values()]
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (b.item.imdbRating || 0) - (a.item.imdbRating || 0))
    .slice(0, limit)
    .map(({ item }) => item);
}

/** How many rows come before each of `count` themed ones: spread evenly, two to five rows apart. */
export function spread(rowCount, count) {
  const step = Math.min(5, Math.max(2, rowCount / (count + 1)));
  return Array.from({ length: count }, (_, at) => Math.round(step * (at + 1))).filter(
    (before) => before <= rowCount
  );
}

/**
 * Home's own rows among the others: Trending and the personal rows ahead of every catalogue, each Top 20 after the
 * first catalogue of its kind, and the day's themed rows spread between all the others. `lead` is how many rows (Continue Watching) stay at the very top.
 */
export function placeBuiltIns(rows, builtIns, lead) {
  const placed = [...rows];
  const find = (key) => builtIns.find((row) => row.key === key);
  const leading = [BUILT_IN.trending, BUILT_IN.because, BUILT_IN.forYou].map(find).filter(Boolean);
  placed.splice(lead, 0, ...leading);
  [
    [BUILT_IN.topMovies, ["movie"]],
    [BUILT_IN.topShows, ["series", "tv"]]
  ].forEach(([key, types]) => {
    const row = find(key);
    if (!row) return;
    const isCatalogue = (other) => other.source && !other.live;
    const own = placed.findIndex(
      (other) => isCatalogue(other) && types.includes(String(other.source.type).toLowerCase())
    );
    const after = own >= 0 ? own : placed.findIndex(isCatalogue);
    placed.splice(after >= 0 ? after + 1 : placed.length, 0, row);
  });
  const themed = builtIns.filter(({ key }) => key.startsWith(SMART_PREFIX));
  spread(placed.length, themed.length).forEach((before, at) => {
    placed.splice(before + at, 0, themed[at]);
  });
  return placed;
}
