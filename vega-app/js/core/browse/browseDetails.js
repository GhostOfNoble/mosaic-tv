// What the panel beside the posters says about the one in focus (Android: core/browse/BrowseDetailsLoader.kt).
import { metaRepository } from "../../data/repository/metaRepository.js";
import { TmdbMetadataService } from "../tmdb/tmdbMetadataService.js";
import { TmdbService } from "../tmdb/tmdbService.js";

const MAX_KEPT = 64;
const TIMEOUT_MS = 8_000;
const kept = new Map();

const inTime = (work) =>
  Promise.race([
    Promise.resolve(work).catch(() => null),
    new Promise((resolve) => {
      setTimeout(() => resolve(null), TIMEOUT_MS);
    })
  ]);
const minutes = (value) => {
  const text = String(value || "").trim();
  return /^\d+$/.test(text) ? `${text} min` : text;
};
const year = (value) => String(value || "").slice(0, 4);
const itemKey = ({ id, type }) => `${type}|${id}`;

function sourceOf({ id }) {
  if (id.startsWith("tmdb:")) return "TMDB";
  return id.startsWith("kitsu:") ? "Kitsu" : "IMDb";
}

async function addonMeta(type, id, base) {
  const result = await inTime(metaRepository.getMetaFromAllAddons(type, id, base));
  return result?.status === "success" ? result.data : null;
}

const names = (people) =>
  (Array.isArray(people) ? people : [])
    .slice(0, 3)
    .map((person) => person?.name || person)
    .filter((name) => typeof name === "string");

function fromMeta(item, meta) {
  return {
    title: meta.name || item.name,
    logo: meta.logo || item.logo,
    year: year(meta.releaseInfo || item.releaseInfo),
    runtime: minutes(meta.runtime),
    ageRating: meta.ageRating,
    rating: Number(meta.imdbRating) || item.rating,
    source: Number(meta.imdbRating) ? "IMDb" : sourceOf(item),
    genres: (meta.genres?.length ? meta.genres : item.genres || []).slice(0, 3),
    overview: meta.description || item.description,
    cast: names(meta.cast)
  };
}

/** TMDB's own details if the person has them on, with the IMDb score; else what an add-on says about the title. */
async function fromTmdb(item, id) {
  const known = inTime(
    TmdbService.tmdbToImdb(id, item.type).then((imdb) => imdb && addonMeta(item.type, imdb, null))
  );
  const found = await inTime(
    TmdbMetadataService.fetchEnrichment({ tmdbId: id, contentType: item.type })
  );
  const meta = await known;
  if (!found) return meta ? fromMeta(item, meta) : null;
  const imdb = Number(meta?.imdbRating) || null;
  return {
    title: found.localizedTitle || item.name,
    logo: found.logo,
    year: year(found.releaseInfo || item.releaseInfo),
    runtime: found.runtime,
    ageRating: found.ageRating,
    rating: imdb || found.rating || item.rating,
    source: imdb ? "IMDb" : "TMDB",
    genres: (found.genres || []).slice(0, 3),
    overview: found.description || item.description,
    cast: names(found.credits?.cast)
  };
}

async function fromAddons(item) {
  const meta = await addonMeta(item.type, item.id, item.addonBaseUrl || null);
  return meta && fromMeta(item, meta);
}

export const BrowseDetails = {
  /** What the poster itself knows, shown until the rest arrives. */
  preview(item) {
    return (
      kept.get(itemKey(item)) || {
        title: item.name,
        logo: item.logo,
        year: year(item.releaseInfo),
        runtime: minutes(item.runtime),
        ageRating: item.ageRating,
        rating: Number(item.imdbRating) || item.rating,
        source: sourceOf(item),
        genres: (item.genres || []).slice(0, 3),
        overview: item.description,
        cast: []
      }
    );
  },

  has: (item) => kept.has(itemKey(item)),

  async load(item) {
    const key = itemKey(item);
    if (kept.has(key)) return kept.get(key);
    const tmdbId = item.id.startsWith("tmdb:") ? item.id.split(":")[1] : null;
    const details = await (tmdbId ? fromTmdb(item, tmdbId) : fromAddons(item));
    if (!details) return this.preview(item);
    kept.set(key, details);
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
    return details;
  }
};
