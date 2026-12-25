// What the details page says and where focus goes on it, apart from the drawing
// (Android: ui/screens/detail/NewDetailsContent.kt and NewDetailsPanels.kt).
import { isEpisodeReleaseAired } from "../../core/util/episodeReleaseDate.js";

export const TRAILERS = "trailers";

const several = (count, one) => `${count} ${one}${count === 1 ? "" : "s"}`;
const text = (value) => String(value ?? "").trim();
const score = (value) => {
  const number = Number(String(value ?? "").replace(",", "."));
  return number > 0 ? number : null;
};

/** "2h 6m" from minutes, "126 min", "2h 6min" or "02:06"; empty when it isn't known. */
export function runtimeText(value) {
  const raw = text(value).toLowerCase();
  const clock = /^(\d+):(\d+)$/.exec(raw);
  const hours = clock ? clock[1] : /(\d+)\s*h/.exec(raw)?.[1];
  const minutes = clock ? clock[2] : /(\d+)\s*m/.exec(raw)?.[1];
  const total =
    hours || minutes ? Number(hours || 0) * 60 + Number(minutes || 0) : parseInt(raw, 10);
  if (!total) return "";
  const left = total % 60;
  if (total < 60) return `${total}m`;
  return left ? `${Math.floor(total / 60)}h ${left}m` : `${total / 60}h`;
}

export const episodeTag = (episode) => `E${String(episode).padStart(2, "0")}`;

/** The seasons in order, with the specials after them. */
export const seasonsOf = (episodes) =>
  [...new Set(episodes.map(({ season }) => season))].sort((a, b) => (a || 1e6) - (b || 1e6));

export const episodesOf = (episodes, season) =>
  episodes.filter((episode) => episode.season === season).sort((a, b) => a.episode - b.episode);

export function seasonName(season) {
  if (season === TRAILERS) return "Trailers";
  return season ? `Season ${season}` : "Specials";
}

export const countText = (count, season) =>
  several(count, season === TRAILERS ? "video" : "episode");

const realSeasons = (episodes) => seasonsOf(episodes).filter((season) => season > 0).length;
const realEpisodes = (episodes) => episodes.filter(({ season }) => season > 0).length;

export const seasonsLine = (episodes) =>
  `${several(realSeasons(episodes), "Season")} · ${realEpisodes(episodes)} Episodes`;

/** The people an add-on lists: the cast, and whoever leads the title. */
export function castAndLeads(meta, people) {
  const role = (name) =>
    people.filter(({ character }) => text(character).toLowerCase() === name.toLowerCase());
  const directors = [meta.director].flat().filter(Boolean);
  const leading = [role("Creator"), role("Director"), role("Writer")];
  const listed = leading.find((group) => group.length);
  return {
    cast: people.filter((person) => !leading.some((group) => group.includes(person))),
    leads:
      listed ||
      directors.map((person) => ({
        name: person.name || String(person),
        character: "Director",
        photo: "",
        tmdbId: null
      }))
  };
}

const leadLabel = (leads, isSeries) => {
  if (text(leads[0].character).toLowerCase() === "director" || !isSeries) return "Director";
  return leads.length > 1 ? "Creators" : "Creator";
};
const names = (people) => people.map(({ name }) => name).join(", ");

export function creditLines({ cast, leads }, isSeries) {
  const lines = [];
  if (cast.length) lines.push(["Cast:", names(cast.slice(0, 3))]);
  if (leads.length) lines.push([`${leadLabel(leads, isSeries)}:`, names(leads)]);
  return lines;
}

/** Year, genres, and how long it is. */
export function metaLine(meta, episodes, isSeries) {
  const seasons = realSeasons(episodes);
  return [
    text(meta.releaseInfo),
    (meta.genres || []).slice(0, 2).join(", "),
    isSeries ? seasons && several(seasons, "Season") : runtimeText(meta.runtime)
  ].filter(Boolean);
}

export const scoresOf = (meta) => ({
  age: text(meta.ageRating),
  imdb: score(meta.imdbRating),
  tmdb: score(meta.tmdbRating)
});

function languageName(value) {
  const code = text(value);
  if (!/^[a-z]{2,3}$/i.test(code)) return code;
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code.toLowerCase()) || code;
  } catch (_error) {
    return code.toUpperCase();
  }
}

/** What the opened synopsis lists beside the text. */
export function factsOf(meta, episodes, { cast, leads }, isSeries) {
  const seasons = realSeasons(episodes);
  const runtime = runtimeText(meta.runtime);
  const status = text(meta.status);
  const lead =
    leads.length && leadLabel(leads, isSeries) === "Director" ? "Director" : "Created by";
  return [
    ["Genres", (meta.genres || []).join(", ")],
    ["Starring", names(cast.slice(0, 4))],
    [lead, names(leads)],
    ...(isSeries
      ? [
          [
            "Seasons",
            seasons &&
              `${several(seasons, "season")} · ${several(realEpisodes(episodes), "episode")}`
          ],
          ["Status", status && status[0].toUpperCase() + status.slice(1)],
          ["Episode length", runtime]
        ]
      : [
          ["Runtime", runtime],
          ["Released", text(meta.releaseInfo)],
          ["Rated", text(meta.ageRating)]
        ]),
    ["Original language", languageName(meta.originalLanguage || meta.language)],
    ["Country of origin", text([meta.country].flat().filter(Boolean).join(", "))]
  ].filter(([, value]) => value);
}

/** Episodes a random pick may land on: none from a season that hasn't started. */
export function watchable(episodes) {
  const out = (episode) =>
    episode.available !== false && isEpisodeReleaseAired(episode.released) !== false;
  const started = new Set(
    seasonsOf(episodes).filter((season) => season > 0 && out(episodesOf(episodes, season)[0]))
  );
  return episodes.filter((episode) => started.has(episode.season) && out(episode));
}

export const averageOf = (ratings) => {
  const known = ratings.map(score).filter(Boolean);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
};

export const RATE_BUTTONS = ["like", "love", "dislike", "bin", "watched"];

/** Where a press lands on the page; null leaves focus where it is. */
export function moveOnPage({ zone, at }, direction, { synopsis, menu, collection }) {
  const step = direction === "right" || direction === "down" ? 1 : -1;
  const sideways = direction === "left" || direction === "right";
  if (sideways) {
    const count = zone === "rate" ? RATE_BUTTONS.length : zone === "collection" ? collection : 0;
    return at + step >= 0 && at + step < count ? { zone, at: at + step } : null;
  }
  if (zone === "synopsis") return step > 0 ? { zone: "rate", at: 0 } : null;
  if (zone === "rate") {
    if (step > 0) return { zone: "play", at: 0 };
    return synopsis ? { zone: "synopsis", at: 0 } : null;
  }
  if (zone === "collection") return step < 0 ? { zone: "menu", at: menu - 1 } : null;
  const next = (zone === "play" ? -1 : at) + step;
  if (next < -1) return { zone: "rate", at: 0 };
  if (next === -1) return { zone: "play", at: 0 };
  if (next < menu) return { zone: "menu", at: next };
  return collection ? { zone: "collection", at: 0 } : null;
}

/** The cast page, three to a row: the people, then each group of companies on rows of its own. */
export function peopleRows(...groups) {
  const rows = [];
  groups.forEach((entries, group) => {
    for (let at = 0; at < entries.length; at += 3)
      rows.push({ group, first: !at, entries: entries.slice(at, at + 3) });
  });
  return rows;
}
