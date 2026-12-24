// What the Calendar says about a show beyond its episodes' dates: whether it has ended, its network, and the next
// episode's story and kind (Android: core/calendar/CalendarRepository.kt). From TMDB with a key, else from the add-ons.
import { TMDB_API_KEY } from "../../config.js";
import { createMosaicProfileStore } from "../../data/local/mosaicProfileStore.js";
import { metaRepository } from "../../data/repository/metaRepository.js";
import { tmdbGet } from "../details/titleExtras.js";
import { mapWithConcurrency } from "../network/mapWithConcurrency.js";
import { TmdbService } from "../tmdb/tmdbService.js";
import { isEpisodeReleaseAired } from "../util/episodeReleaseDate.js";

const AT_ONCE = 3;
const FRESH_MS = 12 * 60 * 60 * 1000;
const store = createMosaicProfileStore("mosaicShowFacts", () => ({}));

/** TMDB says "Returning Series", "In Production", "Ended" or "Canceled"; Cinemeta says "Continuing". */
export function statusFrom(raw) {
  const text = String(raw || "")
    .trim()
    .toLowerCase();
  const is = (...starts) => starts.some((start) => text.startsWith(start));
  if (is("cancel")) return "canceled";
  if (is("ended")) return "ended";
  if (is("returning", "continuing")) return "returning";
  return is("in production", "planned", "pilot") ? "production" : "unknown";
}

const episodeFrom = (episode) =>
  episode && {
    season: episode.season_number,
    episode: episode.episode_number,
    name: episode.name || "",
    date: episode.air_date || "",
    overview: episode.overview || "",
    runtime: Number(episode.runtime) || 0,
    kind: episode.episode_type || ""
  };

export const factsFromTmdb = (show) => ({
  status: statusFrom(show.status),
  network: show.networks?.[0]?.name || "",
  seasons: show.number_of_seasons || 0,
  next: episodeFrom(show.next_episode_to_air) || null,
  last: episodeFrom(show.last_episode_to_air) || null
});

export function factsFromMeta(meta, now = Date.now()) {
  const episodes = (meta.videos || [])
    .map((video) => ({ ...video, episode: video.episode ?? video.number }))
    .filter(({ season, episode, released }) => season > 0 && episode > 0 && released)
    .sort((a, b) => (a.released < b.released ? -1 : 1))
    .map((video) => ({
      season: Number(video.season),
      episode: Number(video.episode),
      name: video.title || video.name || "",
      date: video.released,
      overview: video.overview || "",
      runtime: parseInt(video.runtime || meta.runtime, 10) || 0,
      kind: ""
    }));
  const aired = episodes.filter(({ date }) => isEpisodeReleaseAired(date, now));
  return {
    status: statusFrom(meta.status),
    network: "",
    seasons: Math.max(0, ...episodes.map(({ season }) => season)),
    next: episodes.find(({ date }) => isEpisodeReleaseAired(date, now) === false) || null,
    last: aired[aired.length - 1] || null
  };
}

async function ask({ id, type }) {
  if (TMDB_API_KEY) {
    const tmdb = await TmdbService.ensureTmdbId(id, "tv", { requireEnabled: false }).catch(
      () => null
    );
    const show = tmdb && (await tmdbGet(`tv/${tmdb}`));
    if (show) return factsFromTmdb(show);
  }
  const result = await metaRepository.getMetaFromAllAddons(type, id).catch(() => null);
  return result?.status === "success" ? factsFromMeta(result.data) : null;
}

export const ShowFacts = {
  all: () => store.get(),

  /** Asks about shows not asked about lately, and says so after each answer. */
  async refresh(shows, { current, onFacts }) {
    const known = store.get();
    const due = shows.filter(({ id }) => !(Date.now() - known[id]?.at < FRESH_MS));
    await mapWithConcurrency(due, AT_ONCE, async (show) => {
      if (!current()) return;
      const facts = await ask(show);
      if (!facts || !current()) return;
      store.set({ ...store.get(), [show.id]: { ...facts, at: Date.now() } });
      onFacts();
    });
  },

  /** Shows no longer followed are forgotten. */
  keep(ids) {
    const kept = Object.entries(store.get()).filter(([id]) => ids.has(id));
    store.set(Object.fromEntries(kept));
  }
};
