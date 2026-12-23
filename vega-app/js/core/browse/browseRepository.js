// Feeds Mosaic's Search page, as the Android app does (core/browse/BrowseRepository.kt). TMDB drives everything when
// the build has a key: genres, keywords, latest, most rated, trending. Without one, Cinemeta's popular and featured
// lists cover the genres, with no keywords or dates.
import { TMDB_API_KEY } from "../../config.js";
import { TmdbSettingsStore } from "../../data/local/tmdbSettingsStore.js";
import { addonRepository } from "../../data/repository/addonRepository.js";
import { catalogRepository } from "../../data/repository/catalogRepository.js";
import { LocalStore } from "../storage/localStore.js";
import { fetchTmdbJson } from "../tmdb/tmdbService.js";
import { BROWSE_GENRES } from "./browseCatalog.js";
import { normalizeTitle } from "./searchMerge.js";

const TMDB = "https://api.themoviedb.org/3";
const IMAGES = "https://image.tmdb.org/t/p";
const KITSU = "https://kitsu.io/api/edge";
const CINEMETA = {
  addonBaseUrl: "https://v3-cinemeta.strem.io",
  addonId: "com.linvo.cinemeta",
  addonName: "Cinemeta"
};
const KEYWORDS_KEY = "mosaicBrowseKeywords";
const MAX_PAGES = 80;
const PAGE_MS = 30 * 60 * 1000;
const ANIMATION = "16";
const CINEMETA_PAGE = 100;
const CINEMETA_LAST = 1000;
const KITSU_PAGE = 20;
const KITSU_TIMEOUT_MS = 10_000;
// Anime lists with fewer TMDB titles than this get Kitsu's added.
const KITSU_BELOW = 10;
const KITSU_NAMES = {
  "Post-apocalyptic Future": "post-apocalypse",
  "Organized Crime": "mafia",
  Gangster: "mafia",
  Soldier: "military"
};
const NOTHING = Object.freeze({ movie: null, tv: null, kitsu: null });

const pages = new Map();
const loading = new Map();
const kitsuCategories = new Map();

const usesTmdb = () => Boolean(TMDB_API_KEY);
const language = () => TmdbSettingsStore.get().language || "en";
const today = () => new Date().toISOString().slice(0, 10);

export const isUsedUp = (next) => next.movie === null && next.tv === null && next.kitsu === null;

/**
 * What a page of posters shows: `mode` all, movies, shows or anime; `sort` popular, latest or rated; a `genre` from
 * browseCatalog.js, a `keyword`, or `trending` ("day" or "week").
 */
export const requestKey = ({ mode = "all", genre, sort = "popular", keyword, trending = "" }) =>
  [mode, trending || genre?.id || "", sort, keyword ? keyword.id || keyword.name : ""].join("|");

async function tmdb(path, params = {}) {
  const query = Object.entries({ api_key: TMDB_API_KEY, language: language(), ...params })
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  const body = await fetchTmdbJson(`${TMDB}/${path}?${query}`);
  if (!body) throw new Error("TMDB did not answer");
  return body;
}

export function fromTmdb(result, isShow) {
  if (result.adult || !result.poster_path) return null;
  const name = isShow
    ? result.name || result.title || result.original_name
    : result.title || result.name || result.original_title;
  if (!name) return null;
  const released = (isShow ? result.first_air_date : result.release_date) || null;
  return {
    id: `tmdb:${result.id}`,
    type: isShow ? "series" : "movie",
    name,
    poster: `${IMAGES}/w342${result.poster_path}`,
    background: result.backdrop_path ? `${IMAGES}/w1280${result.backdrop_path}` : null,
    logo: null,
    description: result.overview || "",
    releaseInfo: released ? released.slice(0, 4) : "",
    released,
    rating: result.vote_average > 0 ? result.vote_average : null,
    genres: []
  };
}

const fromMixed = (results, fallback = "") =>
  (results || [])
    .filter((result) => ["movie", "tv"].includes(result.media_type || fallback))
    .map((result) => fromTmdb(result, (result.media_type || fallback) === "tv"))
    .filter(Boolean);

async function keywordId({ id, name }) {
  if (id) return id;
  const saved = LocalStore.get(KEYWORDS_KEY, {}) || {};
  if (saved[name]) return saved[name];
  const { results = [] } = await tmdb("search/keyword", { query: name });
  const match = results.find((result) => result.name.toLowerCase() === name) || results[0];
  if (match) LocalStore.set(KEYWORDS_KEY, { ...saved, [name]: match.id });
  return match?.id || null;
}

const SORTS = {
  popular: { movie: "popularity.desc", tv: "popularity.desc" },
  latest: {
    movie: "primary_release_date.desc",
    tv: "first_air_date.desc",
    votes: { movie: 5, tv: 3 }
  },
  rated: { movie: "vote_average.desc", tv: "vote_average.desc", votes: { movie: 300, tv: 150 } }
};

async function discover(request, kind, page) {
  if (!page) return { ranked: [], next: null };
  const filter = request.genre?.[kind];
  // A picked keyword already narrows the genre: with the genre's own stand-in keyword as well almost nothing is left.
  const word = request.keyword || filter?.keyword;
  const id = word ? await keywordId(word) : null;
  if (word && !id) return { ranked: [], next: null };
  const anime = request.mode === "anime";
  let genres = filter?.genres;
  if (anime) genres = !genres || genres === ANIMATION ? ANIMATION : `${ANIMATION},${genres}`;
  const sort = request.keyword ? "popular" : request.sort || "popular";
  const latest = sort === "latest";
  const body = await tmdb(`discover/${kind}`, {
    page,
    include_adult: "false",
    sort_by: SORTS[sort][kind],
    "vote_count.gte": SORTS[sort].votes?.[kind],
    [kind === "tv" ? "first_air_date.lte" : "primary_release_date.lte"]: latest ? today() : null,
    with_genres: genres,
    with_original_language: anime ? "ja" : null,
    with_keywords: id
  });
  const ranked = (body.results || [])
    .map((result) => {
      const item = fromTmdb(result, kind === "tv");
      if (!item) return null;
      let score = result.popularity || 0;
      if (latest) score = Date.parse(item.released) || 0;
      if (sort === "rated") score = result.vote_average || 0;
      return { item, score };
    })
    .filter(Boolean);
  return { ranked, next: page < (body.total_pages || page) && ranked.length ? page + 1 : null };
}

/** Both lists come sorted; together they keep that order. */
export function mergeRanked(a, b) {
  const merged = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const first = j >= b.length || (i < a.length && a[i].score >= b[j].score);
    merged.push(first ? a[i++].item : b[j++].item);
  }
  return merged;
}

async function trendingPage(request, next) {
  const page = next?.movie || 1;
  const media = { movies: "movie", shows: "tv" }[request.mode] || "all";
  const body = await tmdb(`trending/${media}/${request.trending}`, { page });
  const items = fromMixed(body.results, media);
  const more = page < (body.total_pages || page) && items.length;
  return { items, next: { ...NOTHING, movie: more ? page + 1 : null } };
}

async function tmdbPage(request, next) {
  // Anime has no trending list of its own; its most popular stands in.
  if (request.trending && request.mode === "anime") return tmdbPage({ mode: "anime" }, next);
  if (request.trending) return trendingPage(request, next);
  if (next?.kitsu !== null && next?.kitsu !== undefined) return kitsuPage(request, next.kitsu);
  const wanted = (kind, other) =>
    request.mode !== other && (!request.genre || request.genre[kind]) ? 1 : null;
  const [movies, shows] = await Promise.all([
    discover(request, "movie", next ? next.movie : wanted("movie", "shows")),
    discover(request, "tv", next ? next.tv : wanted("tv", "movies"))
  ]);
  const page = {
    items: mergeRanked(movies.ranked, shows.ranked),
    next: { ...NOTHING, movie: movies.next, tv: shows.next }
  };
  if (next || request.mode !== "anime" || !isUsedUp(page.next) || page.items.length >= KITSU_BELOW)
    return page;
  const more = await kitsuPage(request, 0).catch(() => null);
  if (!more) return page;
  const seen = new Set(page.items.map(({ name }) => normalizeTitle(name)));
  const fresh = more.items.filter(({ name }) => !seen.has(normalizeTitle(name)));
  return { items: [...page.items, ...fresh], next: more.next };
}

// ---- Kitsu: anime where TMDB has next to nothing ----

async function kitsu(path, params) {
  const query = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KITSU_TIMEOUT_MS);
  try {
    const response = await fetch(`${KITSU}/${path}?${query}`, {
      headers: { Accept: "application/vnd.api+json" },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Kitsu answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Kitsu gives every anime for a category it doesn't know, so names are checked once first. */
async function kitsuHas(slug) {
  if (!kitsuCategories.has(slug)) {
    const { data = [] } = await kitsu("categories", { "filter[slug]": slug, "page[limit]": 1 });
    kitsuCategories.set(slug, data.length > 0);
  }
  return kitsuCategories.get(slug);
}

function fromKitsu({ id, attributes }) {
  const { nsfw, ageRating, subtype, posterImage, titles = {} } = attributes || {};
  const poster = posterImage?.medium || posterImage?.small || posterImage?.large;
  const name = titles.en || titles.en_us || attributes?.canonicalTitle || titles.en_jp;
  if (nsfw || ageRating === "R18" || ["music", "special"].includes(subtype) || !poster || !name)
    return null;
  return {
    id: `kitsu:${id}`,
    type: subtype === "movie" ? "movie" : "series",
    name,
    poster,
    background: attributes.coverImage?.large || attributes.coverImage?.original || null,
    logo: null,
    description: attributes.synopsis || "",
    releaseInfo: (attributes.startDate || "").slice(0, 4),
    released: attributes.startDate || null,
    rating: Number(attributes.averageRating) / 10 || null,
    ageRating,
    genres: []
  };
}

async function kitsuPage(request, offset) {
  const { genre, keyword } = request;
  let category = genre?.kitsu;
  let text = null;
  if (keyword) {
    const slug = KITSU_NAMES[keyword.label] || normalizeTitle(keyword.label).replace(/ /g, "-");
    if (await kitsuHas(slug)) category = slug;
    else text = keyword.label;
  } else if (genre && category === undefined) return { items: [], next: NOTHING };
  const sort = keyword ? "popular" : request.sort || "popular";
  const body = await kitsu("anime", {
    "filter[categories]": category,
    "filter[text]": text,
    "filter[status]": sort === "latest" ? "current,finished" : null,
    sort: { popular: "popularityRank", latest: "-startDate", rated: "ratingRank" }[sort],
    "page[limit]": KITSU_PAGE,
    "page[offset]": offset
  });
  const items = (body.data || []).map(fromKitsu).filter((item) => item && (!text || item.rating));
  const more = body.links?.next && body.data?.length;
  return { items, next: { ...NOTHING, kitsu: more ? offset + KITSU_PAGE : null } };
}

// ---- Without a TMDB key ----

async function cinemetaList(type, catalogId, skip, extraArgs) {
  if (skip === null) return { items: [], next: null };
  const result = await catalogRepository.getCatalog({
    ...CINEMETA,
    catalogId,
    catalogName: catalogId,
    type,
    skip,
    skipStep: CINEMETA_PAGE,
    extraArgs,
    supportsSkip: true
  });
  if (result?.status !== "success") throw new Error("Cinemeta did not answer");
  const { items, hasMore, nextSkip } = result.data;
  const more = hasMore && nextSkip > skip && skip + CINEMETA_PAGE <= CINEMETA_LAST;
  return { items: items.filter(({ poster }) => poster), next: more ? nextSkip : null };
}

async function cinemetaPage(request, next) {
  const { genre, mode } = request;
  if (request.keyword || (genre && !genre.cinemeta)) return { items: [], next: NOTHING };
  const catalogId = request.sort === "rated" && !request.trending ? "imdbRating" : "top";
  const extra = genre ? { genre: genre.cinemeta } : {};
  const wantsMovies = mode !== "shows" && !genre?.seriesOnly;
  const [movies, shows] = await Promise.all([
    cinemetaList("movie", catalogId, next ? next.movie : wantsMovies ? 0 : null, extra),
    cinemetaList("series", catalogId, next ? next.tv : mode !== "movies" ? 0 : null, extra)
  ]);
  // Nothing says how a film ranks against a show, so they take turns.
  const items = [];
  for (let i = 0; i < Math.max(movies.items.length, shows.items.length); i += 1) {
    items.push(...[movies.items[i], shows.items[i]].filter(Boolean));
  }
  return { items, next: { ...NOTHING, movie: movies.next, tv: shows.next } };
}

const pageKey = (request, next) =>
  `${usesTmdb() ? language() : "cinemeta"}|${requestKey(request)}|${next ? [next.movie, next.tv, next.kitsu] : ""}`;

export const BrowseRepository = {
  usesTmdb,

  genres(mode = "all") {
    if (!usesTmdb()) return BROWSE_GENRES.filter(({ cinemeta }) => cinemeta);
    return mode === "anime" ? BROWSE_GENRES.filter(({ noAnime }) => !noAnime) : BROWSE_GENRES;
  },

  /** A page fetched in the last half hour; `next` null is the first. */
  cached(request, next = null) {
    const page = pages.get(pageKey(request, next));
    return page && Date.now() - page.at < PAGE_MS ? page : null;
  },

  /** A page of posters and where the one after it starts. Asked for twice at once, it's fetched once. */
  load(request, next = null) {
    const ready = this.cached(request, next);
    if (ready) return Promise.resolve(ready);
    const key = pageKey(request, next);
    if (!loading.has(key)) {
      const work = (usesTmdb() ? tmdbPage : cinemetaPage)(request, next)
        .then((page) => {
          const stored = { ...page, at: Date.now() };
          pages.delete(key);
          pages.set(key, stored);
          if (pages.size > MAX_PAGES) pages.delete(pages.keys().next().value);
          return stored;
        })
        .finally(() => loading.delete(key));
      loading.set(key, work);
    }
    return loading.get(key);
  },

  /** Titles in TMDB's order of popularity, which ranks what the add-ons find. */
  async searchTitles(query) {
    if (!usesTmdb()) return [];
    const found = await Promise.all(
      [1, 2].map((page) => tmdb("search/multi", { query, page }).catch(() => null))
    );
    const seen = new Set();
    return found
      .flatMap((body) => fromMixed(body?.results))
      .filter(({ id, type }) => !seen.has(type + id) && seen.add(type + id));
  },

  async searchKeywords(query, limit = 8) {
    if (!usesTmdb()) return [];
    const typed = query.toLowerCase();
    const rank = (name) => {
      if (name === typed) return 0;
      if (name.startsWith(typed)) return 1;
      return name.split(" ").some((word) => word.startsWith(typed)) ? 2 : 3;
    };
    const { results = [] } = await tmdb("search/keyword", { query });
    return results
      .map(({ id, name }) => ({ id, name: String(name || "").trim() }))
      .filter(({ name }) => name && name.length <= 40)
      .map(({ id, name }) => ({
        id,
        name: name.toLowerCase(),
        label: name.replace(/(^| )(\S)/g, (_, space, letter) => space + letter.toUpperCase())
      }))
      .sort((a, b) => rank(a.name) - rank(b.name) || a.name.length - b.name.length)
      .slice(0, limit);
  },

  /** A Kitsu title opens through an add-on that knows Kitsu; without one, as the same title on TMDB. */
  async toOpen(item) {
    if (!item.id.startsWith("kitsu:") || !usesTmdb()) return item;
    const addons = await addonRepository.getInstalledAddons().catch(() => []);
    const knowsKitsu = addons.some((addon) => {
      const meta = (addon.resources || []).find(({ name }) => name === "meta");
      return meta && (meta.idPrefixes || addon.idPrefixes || []).some((id) => /^kitsu/.test(id));
    });
    if (knowsKitsu) return item;
    const { results = [] } = await tmdb("search/multi", { query: item.name }).catch(() => ({}));
    const kind = item.type === "movie" ? "movie" : "tv";
    const distance = (result) => {
      const year = Number((result.first_air_date || result.release_date || "").slice(0, 4));
      const gap = year && item.releaseInfo ? Math.abs(year - Number(item.releaseInfo)) : 5;
      return gap + (result.original_language === "ja" ? 0 : 10);
    };
    const [match] = results
      .filter(({ media_type: type }) => type === kind)
      .sort((a, b) => distance(a) - distance(b));
    return (match && fromTmdb(match, kind === "tv")) || item;
  }
};
