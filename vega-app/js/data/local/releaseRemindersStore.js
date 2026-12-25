// "Remind me" on films and episodes that aren't out yet, said once on Home from the day they are
// (Android: ReleaseRemindersStore.kt).
import {
  isEpisodeReleaseAired,
  localDateKey,
  parseEpisodeReleaseLocalDate
} from "../../core/util/episodeReleaseDate.js";
import { createMosaicProfileStore } from "./mosaicProfileStore.js";

const store = createMosaicProfileStore("mosaicReleaseReminders", () => ({}));

const keyOf = ({ id, season, episode }) => (episode ? `e:${season}:${episode}:${id}` : `m:${id}`);

/** The day something comes out, or null when it's out already or nobody knows. */
export function upcomingDate(released, releaseInfo = "", now = new Date()) {
  const aired = released ? isEpisodeReleaseAired(released, now.getTime()) : null;
  if (aired === true) return null;
  if (aired === false) return parseEpisodeReleaseLocalDate(released);
  // A film with only a year: the first of that year.
  const year = Number(
    String(releaseInfo || "")
      .trim()
      .slice(0, 4)
  );
  return year > now.getFullYear() ? new Date(year, 0, 1) : null;
}

/** "30 Jul" this year, "30 Jul 2027" otherwise. */
export function shortDate(date, now = new Date()) {
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year });
}

export const ReleaseReminders = {
  has: (about) => keyOf(about) in store.get(),

  toggle(about, date) {
    const reminders = { ...store.get() };
    const key = keyOf(about);
    if (key in reminders) delete reminders[key];
    else reminders[key] = { ...about, date: localDateKey(date) };
    store.set(reminders);
  },

  /** Those whose day has come, which are then forgotten. */
  takeDue(now = new Date()) {
    const reminders = store.get();
    const today = localDateKey(now);
    const due = Object.keys(reminders).filter((key) => reminders[key].date <= today);
    if (due.length) {
      const later = Object.entries(reminders).filter(([key]) => !due.includes(key));
      store.set(Object.fromEntries(later));
    }
    return due.map((key) => reminders[key]);
  }
};
