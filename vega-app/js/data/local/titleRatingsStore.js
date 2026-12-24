// The thumbs on the details page: "like", "love" or "dislike" for a title or an episode (Android: TitleRatingsStore.kt).
import { createMosaicProfileStore } from "./mosaicProfileStore.js";

const store = createMosaicProfileStore("mosaicTitleRatings", () => ({ titles: {}, episodes: {} }));
const episodeKey = (id, { season, episode }) => `${season}:${episode}:${id}`;

/** Choosing the current rating again clears it. */
function toggled(group, key, rating, about) {
  const next = { ...group };
  if (next[key]?.rating === rating) delete next[key];
  else next[key] = { ...about, rating, at: Date.now() };
  return next;
}

export const TitleRatings = {
  all: () => store.get(),
  title: (id) => store.get().titles[id]?.rating || null,
  episode: (id, episode) => store.get().episodes[episodeKey(id, episode)]?.rating || null,

  toggleTitle({ id, type, name }, rating) {
    const ratings = store.get();
    store.set({ ...ratings, titles: toggled(ratings.titles, id, rating, { type, name }) });
  },

  toggleEpisode({ id, type, name }, episode, rating) {
    const ratings = store.get();
    const about = { id, type, name, season: episode.season, episode: episode.episode };
    const episodes = toggled(ratings.episodes, episodeKey(id, episode), rating, about);
    store.set({ ...ratings, episodes });
  }
};
