// "Remind me" on a show in the Calendar: said once for each episode, from the day it's out
// (Android: core/calendar/CalendarStore.kt). Also the day the Calendar was last opened, for the dot on its menu icon.
import { localDateKey, parseEpisodeReleaseLocalDate } from "../../core/util/episodeReleaseDate.js";
import { createMosaicProfileStore } from "./mosaicProfileStore.js";

const store = createMosaicProfileStore("mosaicCalendarReminders", () => ({ shows: {}, seen: "" }));

export const CalendarReminders = {
  has: (id) => id in store.get().shows,

  toggle(id, title, now = new Date()) {
    const state = store.get();
    const shows = { ...state.shows };
    if (id in shows) delete shows[id];
    else shows[id] = { title, since: localDateKey(now), through: "" };
    store.set({ ...state, shows });
  },

  /** The latest episode out for each show, unless it was said before. */
  takeDue(series, now = new Date()) {
    const state = store.get();
    const today = localDateKey(now);
    const shows = { ...state.shows };
    const due = [];
    series.forEach(({ contentId, name, episodes = [] }) => {
      const reminder = shows[contentId];
      if (!reminder) return;
      const out = episodes
        .map((episode) => ({
          ...episode,
          day: localDateKey(parseEpisodeReleaseLocalDate(episode.released))
        }))
        .filter(({ day }) => day >= reminder.since && day > reminder.through && day <= today);
      const latest = out[out.length - 1];
      if (!latest) return;
      shows[contentId] = { ...reminder, through: latest.day };
      due.push({
        title: name || reminder.title,
        season: latest.season,
        episode: latest.episode
      });
    });
    if (due.length) store.set({ ...state, shows });
    return due;
  },

  /** Whether something airs today and the Calendar hasn't been opened yet. */
  hasNews(series, now = new Date()) {
    const today = localDateKey(now);
    if (store.get().seen === today) return false;
    return series.some(({ episodes = [] }) =>
      episodes.some(
        ({ released }) => localDateKey(parseEpisodeReleaseLocalDate(released)) === today
      )
    );
  },

  markSeen(now = new Date()) {
    store.set({ ...store.get(), seen: localDateKey(now) });
  }
};
