// Bins are the Library: folders the person names, each holding titles in an order of their own. One can be starred,
// and that's where the details page's Bin button puts a title. Every title in a bin is also in the saved library and
// every saved title is in a bin, so the rest of the app goes on reading the library
// (Android: core/bins/Bins.kt and BinsRepository.kt). The bins themselves stay on this device.

export const MAX_BIN_NAME = 40;
export const DEFAULT_BIN = "Saved";

export const binKey = (id, type) => `${String(type).trim().toLowerCase()}:${id}`;

export const cleanBinName = (name) =>
  String(name).trim().replace(/\s+/g, " ").slice(0, MAX_BIN_NAME).trim();

const byOrder = (a, b) => a.order - b.order || a.createdAt - b.createdAt || a.addedAt - b.addedAt;
const renumber = (list) => {
  const sorted = [...list].sort((a, b) => a.order - b.order);
  return list.map((entry) => ({ ...entry, order: sorted.indexOf(entry) }));
};
const nextOrder = (list) => Math.max(-1, ...list.map(({ order }) => order)) + 1;
const change = (state, id, update) => ({
  ...state,
  bins: state.bins.map((bin) => (bin.id === id ? update(bin) : bin))
});

export const emptyBins = () => ({ bins: [], sort: "recent", migrated: false });
export const holds = (bin, key) => bin.entries.some((entry) => entry.key === key);
export const customOrder = (bins) => [...bins].sort(byOrder);

export function createBin(state, id, name, now) {
  // The first bin is the default until another is starred, so the Bin button works straight away.
  const starred = !state.bins.length;
  const bin = { id, name, starred, order: nextOrder(state.bins), createdAt: now, viewedAt: 0 };
  return { ...state, bins: [...state.bins, { ...bin, entries: [] }] };
}

export const renameBin = (state, id, name) => change(state, id, (bin) => ({ ...bin, name }));

export const deleteBin = (state, id) => ({
  ...state,
  bins: renumber(state.bins.filter((bin) => bin.id !== id))
});

/** Only one bin is starred; starring it again leaves none. */
export function toggleStar(state, id) {
  const on = !state.bins.find((bin) => bin.id === id)?.starred;
  return { ...state, bins: state.bins.map((bin) => ({ ...bin, starred: on && bin.id === id })) };
}

export function addToBin(state, id, key, now) {
  return change(state, id, (bin) =>
    holds(bin, key)
      ? bin
      : {
          ...bin,
          entries: [
            ...bin.entries,
            { key, addedAt: now, viewedAt: 0, order: nextOrder(bin.entries) }
          ]
        }
  );
}

export const removeFromBin = (state, id, key) =>
  change(state, id, (bin) => ({
    ...bin,
    entries: renumber(bin.entries.filter((entry) => entry.key !== key))
  }));

/** A saved title in no bin goes into the default one; a title that left the library leaves every bin. */
export function reconcile(state, library, now, newId) {
  const saved = new Set(library.map(({ key }) => key));
  let next = state;
  if (state.migrated && state.bins.some((bin) => bin.entries.some(({ key }) => !saved.has(key)))) {
    next = {
      ...next,
      bins: next.bins.map((bin) => ({
        ...bin,
        entries: renumber(bin.entries.filter(({ key }) => saved.has(key)))
      }))
    };
  }
  const lost = library.filter(({ key }) => !next.bins.some((bin) => holds(bin, key)));
  if (lost.length) {
    let target = next.bins.find(({ starred }) => starred) || customOrder(next.bins)[0];
    if (!target) {
      next = createBin(next, newId, DEFAULT_BIN, now);
      [target] = next.bins;
    }
    [...lost]
      .sort((a, b) => a.addedAt - b.addedAt)
      .forEach(({ key, addedAt }) => {
        next = addToBin(next, target.id, key, addedAt || now);
      });
  }
  return next.migrated ? next : { ...next, migrated: true };
}

// ---- The Watchlist: everything saved, whichever bin it's in ----

const LEADING_ARTICLE = /^(the|an|a)\s+/;
const sortName = ({ name }) => String(name).trim().toLowerCase().replace(LEADING_ARTICLE, "");
const byName = (a, b) => sortName(a).localeCompare(sortName(b));

export const SORTS = [
  {
    id: "recent",
    label: "Recently viewed",
    compare: (a, b) => b.viewedAt - a.viewedAt || b.addedAt - a.addedAt
  },
  { id: "added_desc", label: "Added ↓", compare: (a, b) => b.addedAt - a.addedAt },
  { id: "added_asc", label: "Added ↑", compare: (a, b) => a.addedAt - b.addedAt },
  { id: "title_asc", label: "Title A-Z", compare: byName },
  { id: "title_desc", label: "Title Z-A", compare: (a, b) => byName(b, a) }
];

export const sortOf = (state) => SORTS.find(({ id }) => id === state.sort) || SORTS[0];

/** Every title in a bin, once, with when it was last added and last opened. */
export function binnedTitles(state) {
  const titles = new Map();
  state.bins.forEach(({ entries }) =>
    entries.forEach(({ key, addedAt, viewedAt }) => {
      const known = titles.get(key) || { key, addedAt: 0, viewedAt: 0 };
      titles.set(key, {
        key,
        addedAt: Math.max(known.addedAt, addedAt),
        viewedAt: Math.max(known.viewedAt, viewedAt)
      });
    })
  );
  return [...titles.values()];
}

export const markViewed = (state, key, now) => ({
  ...state,
  bins: state.bins.map((bin) =>
    holds(bin, key)
      ? {
          ...bin,
          entries: bin.entries.map((entry) =>
            entry.key === key ? { ...entry, viewedAt: now } : entry
          )
        }
      : bin
  )
});
