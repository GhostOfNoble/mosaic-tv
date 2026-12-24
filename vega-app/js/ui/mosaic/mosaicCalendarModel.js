// What the Calendar shows: one entry for each show, its next episode, by day (Android: CalendarViewModel.kt).
import {
  addLocalDays,
  calendarDayNumber,
  localDateKey,
  parseEpisodeReleaseLocalDate
} from "../../core/util/episodeReleaseDate.js";

const STATUSES = ["returning", "production", "unknown"];
export const GROUPS = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "later", label: "Later" },
  { id: "none", label: "No date announced" }
];
export const HEADING = 72;
export const LINE = 164;
export const MONTHS_BACK = 1;
export const MONTHS_AHEAD = 12;

const byTitle = (a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase());
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const format = (date, options) => date.toLocaleDateString("en-GB", options);

export const code = ({ season, episode }) => `S${season} E${episode}`;
export const dayLabel = (date) =>
  format(date, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
export const weekday = (date) => format(date, { weekday: "long" });
export const shortWeekday = (date) => format(date, { weekday: "short" });
export const shortMonth = (date) => format(date, { month: "short" });
export const monthName = (date) => format(date, { month: "long" });
export const episodesCount = (count) => plural(count, "episode");

export function relativeDays(days) {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${plural(days, "day")}`;
  if (days < 60) return `In ${plural(Math.floor(days / 7), "week")}`;
  return `In ${plural(Math.floor(days / 30), "month")}`;
}

export function markerOf({ season, episode, kind }) {
  if (kind === "finale") return "Season finale";
  if (kind === "mid_season") return "Mid-season finale";
  if (episode !== 1) return "";
  return season === 1 ? "Series premiere" : "Season premiere";
}

/** A premiere or a finale, which gets a gold star. */
export const isBigDay = ({ marker }) => Boolean(marker) && marker !== "Mid-season finale";

const upcoming = (episodes, today) =>
  episodes
    .map((episode) => ({ ...episode, day: parseEpisodeReleaseLocalDate(episode.date) }))
    .filter(({ day }) => day && day >= today)
    .sort((a, b) => a.day - b.day)[0];

function entryOf(series, facts, today, reminder) {
  const known = (series.episodes || []).map((episode) => ({
    season: Number(episode.season),
    episode: Number(episode.episode),
    name: episode.title || "",
    date: episode.released,
    still: episode.thumbnail || ""
  }));
  const next = upcoming(known, today) || upcoming([facts?.next].filter(Boolean), today);
  const show = {
    id: series.contentId,
    type: series.contentType || "series",
    title: series.name || "",
    poster: series.poster || "",
    background: series.background || "",
    network: facts?.network || "",
    seasons: facts?.seasons || 0,
    reminder
  };
  if (!next) {
    // Until it's asked about, a show may turn out to have a date, or to have ended.
    if (!STATUSES.includes(facts?.status)) return null;
    return { ...show, group: "none", rank: STATUSES.indexOf(facts.status), episode: facts.last };
  }
  const more = facts?.next;
  const same = more && more.season === next.season && more.episode === next.episode ? more : {};
  const episode = { ...same, ...next, name: next.name || same.name || "" };
  const days = calendarDayNumber(next.day) - calendarDayNumber(today);
  let group = "later";
  if (days <= 0) group = "today";
  else if (days < 7) group = "week";
  return {
    ...show,
    background: episode.still || show.background,
    group,
    date: next.day,
    key: localDateKey(next.day),
    days,
    episode,
    marker: markerOf(episode)
  };
}

/** Those with a date, soonest first, then the rest; shows that ended with nothing to come are left out. */
export function calendarEntries({ series, facts, hasReminder, now = new Date() }) {
  const today = addLocalDays(now, 0);
  const entries = series
    .map((show) =>
      entryOf(show, facts[show.contentId], today, Boolean(hasReminder(show.contentId)))
    )
    .filter(Boolean);
  const dated = entries.filter(({ date }) => date).sort((a, b) => a.days - b.days || byTitle(a, b));
  const undated = entries
    .filter(({ date }) => !date)
    .sort((a, b) => a.rank - b.rank || byTitle(a, b));
  return [...dated, ...undated];
}

/** Headings and rows with their places down the list. */
export function calendarLines(entries) {
  const lines = [];
  let top = 0;
  GROUPS.forEach(({ id, label }) => {
    const group = entries.filter((entry) => entry.group === id);
    if (!group.length) return;
    lines.push({ heading: label, count: group.length, top });
    top += HEADING;
    group.forEach((entry) => {
      lines.push({ entry, at: entries.indexOf(entry), top });
      top += LINE;
    });
  });
  return { lines, total: top + 48 };
}

/** The weeks a month reaches into: five for most, six when it starts late in the week. */
export function monthDays(month, firstWeekday) {
  const shift = (month.getDay() - firstWeekday + 7) % 7;
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const weeks = Math.ceil((shift + length) / 7);
  return Array.from({ length: weeks * 7 }, (_, at) => addLocalDays(month, at - shift));
}

export function rowText({ date, episode, network }) {
  if (date) return [dayLabel(date), code(episode), network].filter(Boolean).join(" · ");
  if (!episode) return network;
  const day = parseEpisodeReleaseLocalDate(episode.date);
  const when = day && format(day, { day: "numeric", month: "short", year: "numeric" });
  return `Last episode ${[code(episode), when].filter(Boolean).join(" · ")}`;
}

export function supportText({ date, episode, network, seasons }) {
  const runtime = date && episode.runtime ? `${episode.runtime} min` : "";
  return [network, runtime, seasons && plural(seasons, "season")].filter(Boolean).join(" · ");
}
