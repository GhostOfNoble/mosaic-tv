// What each profile watches live: last channel, Recent, Favourites and the group last opened.
// The Android app's rules (core/live/LiveChannels.kt). Kept on this TV only, never synced.
import { LocalStore } from "../storage/localStore.js";
import { ProfileManager } from "../profile/profileManager.js";

const KEY = "mosaicLive";
const LISTS_KEY = "mosaicLiveLists";
const MAX_RECENT = 10;
const MAX_COUNTED = 60;
// Enough for the lists somebody uses to show at once, without filling the TV's small page storage.
const MAX_SAVED_LISTS = 6;
const MAX_SAVED_CHANNELS = 400;

// Settings: Live TV, and the rows of Mum mode's Home.
const DEFAULT_OPTIONS = { startInLast: false, showFavourites: false, showMostWatched: true };

const profileKey = (name) => `${name}_p${ProfileManager.getActiveProfileId() || "1"}`;
const read = () => LocalStore.get(profileKey(KEY), null) || {};
const update = (change) => LocalStore.set(profileKey(KEY), { ...read(), ...change });
const readLists = () => {
  const lists = LocalStore.get(profileKey(LISTS_KEY), null);
  return Array.isArray(lists) ? lists : [];
};

export function toChannel(item) {
  return {
    id: String(item.id),
    type: item.type || "tv",
    name: item.name || "",
    poster: item.poster || "",
    logo: item.logo || "",
    addonBaseUrl: item.addonBaseUrl || ""
  };
}

/** The channel's name without the add-on's "LIVE ·" or "On now ·" in front. */
export function liveDisplayName(name) {
  const parts = String(name || "")
    .trim()
    .split("·");
  while (parts.length > 1 && /^\W*(LIVE|On now)\W*$/i.test(parts[0])) parts.shift();
  return parts.join("·").trim() || String(name || "");
}

export const LiveChannels = {
  last: () => read().last || null,
  previous: () => read().previous || null,
  lastGroup: () => read().lastGroup || "",
  setLastGroup: (lastGroup) => update({ lastGroup }),
  recent: () => read().recent || [],
  favourites: () => read().favourites || [],
  options: () => ({ ...DEFAULT_OPTIONS, ...read().options }),
  setOptions: (change) => update({ options: { ...read().options, ...change } }),
  isFavourite: (id) => (read().favourites || []).some((channel) => channel.id === id),

  /** Adds or removes a favourite; true when it is one now. */
  toggleFavourite(channel) {
    const favourites = this.favourites();
    const exists = favourites.some(({ id }) => id === channel.id);
    update({
      favourites: exists
        ? favourites.filter(({ id }) => id !== channel.id)
        : [...favourites, channel]
    });
    return !exists;
  },

  onStarted(channel) {
    const { last = null, previous = null, recent = [] } = read();
    update({
      last: channel,
      previous: last && last.id !== channel.id ? last : previous,
      recent: [channel, ...recent.filter(({ id }) => id !== channel.id)].slice(0, MAX_RECENT)
    });
  },

  countWatched(channel) {
    const counts = { ...read().counts };
    counts[channel.id] = { n: (counts[channel.id]?.n || 0) + 1, at: Date.now(), channel };
    const keep = Object.entries(counts)
      .sort(([, a], [, b]) => b.n - a.n || b.at - a.at)
      .slice(0, MAX_COUNTED);
    update({ counts: Object.fromEntries(keep) });
  },

  /** Started at least twice, most played first. */
  mostWatched(limit = 15) {
    return Object.values(read().counts || {})
      .filter(({ n }) => n >= 2)
      .sort((a, b) => b.n - a.n || b.at - a.at)
      .slice(0, limit)
      .map(({ channel }) => channel);
  },

  savedList: (groupKey) => readLists().find(({ key }) => key === groupKey)?.parts || null,

  saveList(groupKey, parts) {
    let room = MAX_SAVED_CHANNELS;
    const kept = parts.map(({ title, channels }) => {
      const list = channels.slice(0, room);
      room -= list.length;
      return { title, channels: list };
    });
    const others = readLists().filter(({ key }) => key !== groupKey);
    LocalStore.set(
      profileKey(LISTS_KEY),
      [{ key: groupKey, parts: kept }, ...others].slice(0, MAX_SAVED_LISTS)
    );
  }
};
