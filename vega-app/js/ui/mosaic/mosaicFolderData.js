// What a collection's page shows: a tab for each of its sources, and one with all of them together. Loading, paging and
// putting the lists together follow the Android app (ui/screens/collection/FolderDetailViewModel.kt).
import { addonRepository } from "../../data/repository/addonRepository.js";
import {
  buildAddonTabLabel,
  buildFallbackStreamingSources,
  buildFolderSourceKey,
  buildTmdbTabLabel,
  buildTraktTabLabel,
  fetchSourceItems,
  roundRobinMerge
} from "../screens/collection/folderDetailScreen.js";

export const ALL_TAB = "all";
const TYPES = { movie: "Movie", series: "Series", tv: "TV" };

function labelOf(source, addons) {
  if (source.provider === "tmdb") return buildTmdbTabLabel(source);
  if (source.provider === "trakt") return buildTraktTabLabel(source);
  return buildAddonTabLabel(source, addons);
}

/** "Sports channels › Sky Sports" is only "Sky Sports" here. */
export const shortLabel = (label) => label.split(" › ").pop().trim() || label;

export function typeLabel(source) {
  const type = String(source.type || "").trim();
  return TYPES[type.toLowerCase()] || type.charAt(0).toUpperCase() + type.slice(1);
}

const sourceId = (source) =>
  [source.addonId || source.provider, source.type, source.catalogId || source.tmdbId, source.genre]
    .concat(source.catalogId ? [] : [source.title, source.sortBy])
    .filter(Boolean)
    .join(":");
const itemKey = ({ type, id }) => `${type}:${id}`;

/** Loads a collection; `onChange` runs whenever there is something new to draw. */
export function createFolderData({ collection, folder, showTypes }, onChange) {
  let tabs = [];
  let stopped = false;

  const sources = () => tabs.filter(({ key }) => key !== ALL_TAB);

  /** Only ever adds to this tab, once all its sources are in, so titles never move. */
  function fillAllTab() {
    const all = tabs.find(({ key }) => key === ALL_TAB);
    if (!all) return;
    const parts = sources();
    all.loading = parts.some(({ loading }) => loading);
    all.hasMore = parts.some(({ hasMore }) => hasMore);
    all.error = parts.every(({ error }) => error) ? parts[0].error : "";
    if (all.loading && all.items.length) return;
    const seen = new Set(all.items.map(itemKey));
    const merged = roundRobinMerge(parts.filter(({ loading }) => !loading).map((tab) => tab.items));
    all.items = [...all.items, ...merged.filter((item) => !seen.has(itemKey(item)))];
  }

  async function load(tab, more = false) {
    tab.loading = true;
    fillAllTab();
    try {
      const page = more ? tab.page + 1 : 1;
      const result = await fetchSourceItems(tab.source, page, more ? tab.nextSkip : 0);
      const seen = new Set(tab.items.map(itemKey));
      const fresh = (result.items || []).filter(
        (item) => item.id && !seen.has(itemKey(item)) && seen.add(itemKey(item))
      );
      tab.items = [...tab.items, ...fresh];
      tab.page = Number(result.page) || page;
      tab.nextSkip = Math.max(0, Number(result.nextSkip) || 0);
      tab.hasMore = Boolean(result.hasMore && fresh.length);
      tab.error = "";
    } catch (error) {
      console.warn("A collection's source failed", error);
      if (!tab.items.length) tab.error = "Couldn't load this one. Try again later.";
      tab.hasMore = false;
    }
    tab.loading = false;
    fillAllTab();
    if (!stopped) onChange();
  }

  return {
    tabs: () => tabs,

    async start() {
      const addons = await addonRepository.getInstalledAddons().catch(() => []);
      const list = folder.sources?.length ? folder.sources : buildFallbackStreamingSources(folder);
      tabs = list.map((source, index) => {
        const label = shortLabel(labelOf(source, addons));
        const type = showTypes ? typeLabel(source) : "";
        return {
          key: buildFolderSourceKey(source, index),
          // Lasting, so what's hidden or moved stays so when the collection's sources change places.
          id: sourceId(source),
          label: type && type !== label ? `${label} · ${type}` : label,
          source,
          items: [],
          page: 1,
          nextSkip: 0,
          hasMore: false,
          loading: true,
          error: ""
        };
      });
      if (collection.showAllTab !== false && tabs.length > 1) {
        const all = {
          key: ALL_TAB,
          id: ALL_TAB,
          label: "All",
          items: [],
          hasMore: false,
          loading: true
        };
        tabs = [all, ...tabs];
      }
      if (stopped) return;
      onChange();
      sources().forEach((tab) => void load(tab));
    },

    loadMore(tab) {
      const wanted = tab.key === ALL_TAB ? sources() : [tab];
      wanted
        .filter(({ hasMore, loading }) => hasMore && !loading)
        .forEach((one) => load(one, true));
    },

    /** Leaving: what's on its way is still kept for coming back, but nothing is drawn. */
    pause() {
      stopped = true;
    },

    resume(work) {
      stopped = false;
      onChange = work;
    }
  };
}
