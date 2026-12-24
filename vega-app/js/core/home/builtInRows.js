// Home's own rows, all from TMDB (Android: core/home/BuiltInRowsRepository.kt): Trending This Week and the two Top 20s,
// fetched once a day, and Because You Watched and For You, made again when what's been watched or rated changes.
// Without a TMDB key there are none.
import { TMDB_API_KEY } from "../../config.js";
import { TitleRatings } from "../../data/local/titleRatingsStore.js";
import { TmdbSettingsStore } from "../../data/local/tmdbSettingsStore.js";
import { watchedItemsRepository } from "../../data/repository/watchedItemsRepository.js";
import { watchProgressRepository } from "../../data/repository/watchProgressRepository.js";
import { isWatchProgressCompleted } from "../../domain/model/watchProgress.js";
import { ProfileManager } from "../profile/profileManager.js";
import { fetchTmdbJson, TmdbService } from "../tmdb/tmdbService.js";
import {
  BUILT_IN,
  dislikedSeeds,
  forYouSeeds,
  isNew,
  mostRecentViewed,
  scoreForYou
} from "./builtInRanking.js";

const API = "https://api.themoviedb.org/3";
const IMAGES = "https://image.tmdb.org/t/p";
const TOP = 20;
const MIN_ITEMS = 3;
const MIN_BECAUSE = 4;
const MIN_SEEDS = 3;
const MAX_PENALTIES = 3;

let charts = { made: "", rows: {} };
let personal = { made: "", rows: {} };
let refreshing = null;
const recommendationCache = new Map();
const extras = new Map();

const isShow = (type) => type === "series" || type === "tv";
const language = () => TmdbSettingsStore.get().language || "en";

function ask(path, extra = "") {
  const query = `api_key=${encodeURIComponent(TMDB_API_KEY)}&language=${encodeURIComponent(language())}`;
  return fetchTmdbJson(`${API}${path}?${query}${extra}`).catch(() => null);
}

function toItem(result, show) {
  const name = result.title || result.name || result.original_title || result.original_name;
  // The cards are all picture: a title without one would be an empty card.
  if (!name || !result.backdrop_path || result.adult || result.media_type === "person") return null;
  const type = result.media_type ? isShow(result.media_type) : show;
  const released = (type ? result.first_air_date : result.release_date) || "";
  return {
    id: `tmdb:${result.id}`,
    type: type ? "series" : "movie",
    name,
    poster: result.poster_path ? `${IMAGES}/w342${result.poster_path}` : "",
    background: `${IMAGES}/w1280${result.backdrop_path}`,
    logo: "",
    description: result.overview || "",
    releaseInfo: released.slice(0, 4),
    released,
    genres: []
  };
}

const toItems = (answer, show) =>
  (answer?.results || []).map((result) => toItem(result, show)).filter(Boolean);

async function loadCharts() {
  const made = `${new Date().toDateString()}|${language()}`;
  if (charts.made === made) return false;
  const [week, movies, shows] = await Promise.all([
    ask("/trending/all/week"),
    ask("/trending/movie/day"),
    ask("/trending/tv/day")
  ]);
  if (!week) return false;
  charts = {
    made,
    rows: {
      [BUILT_IN.trending]: { title: "Trending This Week", items: toItems(week, false) },
      [BUILT_IN.topMovies]: { title: "Top 20 Movies Today", items: toItems(movies, false) },
      [BUILT_IN.topShows]: { title: "Top 20 Shows Today", items: toItems(shows, true) }
    }
  };
  return true;
}

/** What TMDB recommends for a title, or null when it couldn't be asked. */
async function recommended({ id, type }) {
  const kind = isShow(type) ? "tv" : "movie";
  const key = `${kind}:${id}:${language()}`;
  if (recommendationCache.has(key)) return recommendationCache.get(key);
  const tmdbId = await TmdbService.ensureTmdbId(id, kind, { requireEnabled: false }).catch(
    () => null
  );
  const answer = tmdbId && (await ask(`/${kind}/${tmdbId}/recommendations`));
  if (!answer) return null;
  const items = toItems(answer, kind === "tv");
  recommendationCache.set(key, items);
  return items;
}

async function loadPersonal() {
  const [progress, watched] = await Promise.all([
    watchProgressRepository.getAll().catch(() => []),
    watchedItemsRepository.getAll().catch(() => [])
  ]);
  const ratings = TitleRatings.all();
  const disliked = dislikedSeeds(ratings);
  const isDisliked = ({ contentId }) => disliked.some(({ id }) => id === contentId);
  const viewed = mostRecentViewed(
    progress.filter((item) => !isDisliked(item)),
    watched.filter((item) => !isDisliked(item)),
    isWatchProgressCompleted
  );
  const seeds = forYouSeeds(progress, watched, ratings, isWatchProgressCompleted);
  const made = JSON.stringify([
    ProfileManager.getActiveProfileId(),
    language(),
    viewed?.id,
    seeds.map(({ id, weight }) => [id, weight]),
    disliked.map(({ id }) => id)
  ]);
  if (personal.made === made) return false;

  let failed = false;
  const ask = async (seed) => {
    const items = await recommended(seed);
    if (!items) failed = true;
    return items || [];
  };
  const keep = isNew(progress, watched, ratings);
  const because = viewed ? (await ask(viewed)).filter(keep).slice(0, TOP) : [];
  let forYou = [];
  if (seeds.length >= MIN_SEEDS) {
    const [liked, penalties] = await Promise.all([
      Promise.all(seeds.map(async (seed) => ({ items: await ask(seed), weight: seed.weight }))),
      Promise.all(
        disliked.slice(0, MAX_PENALTIES).map(async (seed) => (await recommended(seed)) || [])
      )
    ]);
    forYou = scoreForYou(liked, keep, penalties, TOP);
  }
  // Nothing changes hands between profiles while TMDB was being asked.
  if (JSON.parse(made)[0] !== ProfileManager.getActiveProfileId()) return false;
  personal = {
    // After a failure the next refresh tries again.
    made: failed ? "" : made,
    rows: {
      [BUILT_IN.because]: {
        title: `Because You Watched - ${viewed?.title}`,
        items: because.length >= MIN_BECAUSE ? because : []
      },
      [BUILT_IN.forYou]: { title: "For You", items: forYou }
    }
  };
  return true;
}

export const BuiltInRows = {
  /** The rows there are, each with enough titles to be worth showing. */
  get() {
    return Object.entries({ ...charts.rows, ...personal.rows })
      .filter(([, { items }]) => items.length >= MIN_ITEMS)
      .map(([key, { title, items }]) => ({
        key,
        title,
        items: items.slice(0, TOP).map((item) => ({ ...item, ...extras.get(item.id + item.type) })),
        ranked: key === BUILT_IN.topMovies || key === BUILT_IN.topShows
      }));
  },

  /** Another profile's personal rows never show, even for a moment. */
  forgetPersonal() {
    personal = { made: "", rows: {} };
  },

  /** Asks TMDB for what's out of date. True when there is something new to draw. */
  refresh() {
    if (!TMDB_API_KEY) return Promise.resolve(false);
    refreshing =
      refreshing ||
      Promise.all([loadCharts(), loadPersonal()])
        .then((changed) => changed.some(Boolean))
        .catch((error) => {
          console.warn("Home's own rows could not load", error);
          return false;
        })
        .finally(() => {
          refreshing = null;
        });
    return refreshing;
  },

  /** A title's logo, genres and running time, which TMDB's lists leave out. True when something came. */
  async complete(items) {
    const missing = items.filter(({ id, type }) => !extras.has(id + type));
    const answers = await Promise.all(
      missing.map(async ({ id, type }) => {
        extras.set(id + type, {});
        const answer = await ask(
          `/${isShow(type) ? "tv" : "movie"}/${id.slice(5)}`,
          `&append_to_response=images&include_image_language=${language().slice(0, 2)},en,null`
        );
        if (!answer) {
          extras.delete(id + type);
          return false;
        }
        const logos = (answer.images?.logos || []).filter(
          ({ file_path: file }) => !file.endsWith(".svg")
        );
        const logo = logos.find((one) => one.iso_639_1 === language().slice(0, 2)) || logos[0];
        extras.set(id + type, {
          logo: logo ? `${IMAGES}/w500${logo.file_path}` : "",
          genres: (answer.genres || []).map(({ name }) => name),
          runtimeMinutes: answer.runtime || answer.episode_run_time?.[0] || 0
        });
        return true;
      })
    );
    return answers.some(Boolean);
  }
};
