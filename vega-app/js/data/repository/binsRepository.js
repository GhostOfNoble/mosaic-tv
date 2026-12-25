import {
  addToBin,
  binKey,
  binnedTitles,
  cleanBinName,
  createBin,
  customOrder,
  emptyBins,
  holds,
  markViewed,
  reconcile,
  removeFromBin
} from "../../core/bins/bins.js";
import { createMosaicProfileStore } from "../local/mosaicProfileStore.js";
import { savedLibraryRepository } from "./savedLibraryRepository.js";

const store = createMosaicProfileStore("mosaicBins", emptyBins);
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const binsRepository = {
  /** The bins, brought in step with the saved library. */
  async load() {
    const saved = await savedLibraryRepository.getAll(Number.MAX_SAFE_INTEGER);
    const library = saved.map((item) => ({
      key: binKey(item.contentId, item.contentType),
      addedAt: Number(item.addedAt || item.updatedAt) || 0
    }));
    const before = store.get();
    const after = reconcile(before, library, Date.now(), newId());
    return after === before ? before : store.set(after);
  },

  async create(name) {
    const clean = cleanBinName(name);
    if (!clean) return { error: "Type a name for the bin first." };
    const state = await this.load();
    if (state.bins.some((bin) => bin.name.toLowerCase() === clean.toLowerCase()))
      return { error: `You already have a bin called “${clean}”.` };
    const id = newId();
    const { bins } = store.set(createBin(state, id, clean, Date.now()));
    return { bin: bins.find((bin) => bin.id === id) };
  },

  /** Puts a title in a bin, or takes it out. In no bin at all, it leaves the library too. */
  async toggle(bin, item) {
    const key = binKey(item.itemId, item.itemType);
    if (holds(bin, key)) {
      const state = store.set(removeFromBin(await this.load(), bin.id, key));
      if (!state.bins.some((other) => holds(other, key)))
        await savedLibraryRepository.remove(item.itemId);
      return false;
    }
    // In the bin first, so the library's new title isn't taken for one without a bin.
    store.set({ ...addToBin(store.get(), bin.id, key, Date.now()), migrated: false });
    const saved = await savedLibraryRepository.isSaved(item.itemId);
    if (!saved)
      await savedLibraryRepository.save({
        ...item,
        contentId: item.itemId,
        contentType: item.itemType
      });
    await this.load();
    return true;
  },

  /** Which bins hold a title, and all of them in the person's own order. */
  async around(item) {
    const bins = customOrder((await this.load()).bins);
    const key = binKey(item.itemId, item.itemType);
    return { bins, holding: bins.filter((bin) => holds(bin, key)) };
  },

  /** Every saved title once, in no order yet, and how the person likes them sorted. */
  async watchlist() {
    const state = await this.load();
    const saved = await savedLibraryRepository.getAll(Number.MAX_SAFE_INTEGER);
    const byKey = new Map(saved.map((item) => [binKey(item.contentId, item.contentType), item]));
    const titles = binnedTitles(state)
      .filter(({ key }) => byKey.has(key))
      .map((title) => {
        const item = byKey.get(title.key);
        return {
          ...title,
          id: item.contentId,
          type: item.contentType,
          name: item.title || item.name || "",
          poster: item.poster || "",
          background: item.background || "",
          addonBaseUrl: item.addonBaseUrl || ""
        };
      });
    return { titles, sort: state.sort };
  },

  setSort(sort) {
    store.set({ ...store.get(), sort });
  },

  viewed(key) {
    store.set(markViewed(store.get(), key, Date.now()));
  }
};
