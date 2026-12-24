// The whole cast and crew, and what people wrote about a title, from TMDB. Without a TMDB key both are empty
// (Android: TitleCreditsRepository.kt and TitleReviewsRepository.kt).
import { TMDB_API_KEY } from "../../config.js";
import { TmdbService } from "../tmdb/tmdbService.js";

const MAX_PEOPLE = 60;
const MAX_REVIEWS = 20;
const TIMEOUT_MS = 10_000;
const MAX_KEPT = 12;
const DEPARTMENTS = [
  "Directing",
  "Writing",
  "Creator",
  "Production",
  "Sound",
  "Camera",
  "Editing",
  "Art",
  "Costume & Make-Up",
  "Visual Effects",
  "Lighting",
  "Crew"
];
const kept = new Map();

const photo = (path) => (path ? `https://image.tmdb.org/t/p/w185${path}` : "");
const rank = (department) => {
  const at = DEPARTMENTS.indexOf(department);
  return at < 0 ? DEPARTMENTS.length : at;
};
const episodes = (person) => person.total_episode_count || 0;

export function castFrom(people = []) {
  return [...people]
    .sort((a, b) => episodes(b) - episodes(a))
    .filter(({ id, name }) => id && name)
    .slice(0, MAX_PEOPLE)
    .map((person) => ({
      tmdbId: person.id,
      name: person.name,
      character: person.character || person.roles?.[0]?.character || "",
      photo: photo(person.profile_path)
    }));
}

/** One entry each with their jobs joined, the departments that matter most first. */
export function crewFrom(people = []) {
  const byId = new Map();
  people.forEach((person) => {
    if (!person.id || !person.name) return;
    const jobs = person.jobs ? person.jobs.map(({ job }) => job) : [person.job];
    const known = byId.get(person.id);
    if (!known) {
      byId.set(person.id, { ...person, jobs: jobs.filter(Boolean) });
      return;
    }
    known.jobs = [...new Set([...known.jobs, ...jobs.filter(Boolean)])];
    if (rank(person.department) < rank(known.department)) known.department = person.department;
  });
  return [...byId.values()]
    .sort((a, b) => rank(a.department) - rank(b.department) || episodes(b) - episodes(a))
    .slice(0, MAX_PEOPLE)
    .map((person) => ({
      tmdbId: person.id,
      name: person.name,
      character: person.jobs.slice(0, 3).join(", ") || person.department || "",
      photo: photo(person.profile_path)
    }));
}

const plainName = (name) =>
  String(name)
    .toLowerCase()
    .replace(/[\s!-/:-@[-`{-~]/g, "");

/** The add-on's people with TMDB's pictures and ids; its lead credits come before the rest of the crew. */
export function mergeCredits(cast, leads, credits) {
  const known = new Map();
  [...credits.cast, ...credits.crew].forEach((person) => {
    if (!known.has(plainName(person.name))) known.set(plainName(person.name), person);
  });
  const fill = (person) => {
    const match = known.get(plainName(person.name));
    return {
      ...person,
      tmdbId: person.tmdbId || match?.tmdbId || null,
      photo: person.photo || match?.photo || ""
    };
  };
  const leadNames = new Set(leads.map(({ name }) => plainName(name)));
  return {
    cast: cast.length ? cast.map(fill) : credits.cast,
    crew: [
      ...leads.map(fill),
      ...credits.crew.filter(({ name }) => !leadNames.has(plainName(name)))
    ]
  };
}

/** Reviews are Markdown, now and then HTML; the reader shows plain text. */
export function plainText(content) {
  let text = String(content || "");
  if (/<\/?[a-z][^>]*>/i.test(text)) {
    text = text
      .replace(/<\s*(br\s*\/?|\/\s*(p|div|h[1-6]|li|article|section|blockquote))\s*>/gi, "\n")
      .replace(/<\/?[a-z][^>]*>/gi, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/^[ \t]+/gm, "");
  }
  return text
    .replace(/\*\*|__|\*/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function reviewFrom({ content, author, author_details: details, created_at: createdAt }) {
  const comment = plainText(content);
  const name = details?.name || author || details?.username;
  if (!comment || !name) return null;
  const rating = details?.rating > 0 ? Math.round(details.rating) : null;
  return { name, comment, rating, createdAt: createdAt || "", spoiler: false };
}

/** Trakt's first, then TMDB's newest, without repeats. */
export function mergeReviews(trakt, tmdb) {
  const seen = new Set();
  return [...trakt, ...[...tmdb].sort((a, b) => b.createdAt.localeCompare(a.createdAt))]
    .filter(({ name, comment }) => {
      const key = `${name.toLowerCase()}|${comment.slice(0, 80)}`;
      if (!comment || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_REVIEWS);
}

export async function tmdbGet(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://api.themoviedb.org/3/${path}?api_key=${encodeURIComponent(TMDB_API_KEY)}`,
      { signal: controller.signal }
    );
    return response.ok ? await response.json() : null;
  } catch (_error) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadTitleExtras({ ids, isSeries }) {
  const none = { credits: { cast: [], crew: [] }, reviews: [] };
  if (!TMDB_API_KEY) return none;
  const kind = isSeries ? "tv" : "movie";
  const key = `${kind}|${ids[0]}`;
  if (kept.has(key)) return kept.get(key);
  let id = null;
  for (const candidate of ids.filter(Boolean)) {
    id ||= await TmdbService.ensureTmdbId(candidate, kind, { requireEnabled: false }).catch(
      () => null
    );
  }
  if (!id) return none;
  const [people, reviews] = await Promise.all([
    tmdbGet(`${kind}/${id}/${isSeries ? "aggregate_credits" : "credits"}`),
    tmdbGet(`${kind}/${id}/reviews`)
  ]);
  const extras = {
    credits: { cast: castFrom(people?.cast), crew: crewFrom(people?.crew) },
    reviews: (reviews?.results || []).map(reviewFrom).filter(Boolean)
  };
  if (people && reviews) {
    kept.set(key, extras);
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
  }
  return extras;
}
