// The day each themed row and each of its titles was last on Home (Android: core/home/smart/HighlightHistory.kt), so
// that most days bring something else.
import { createMosaicProfileStore } from "../../data/local/mosaicProfileStore.js";

const KEEP_DAYS = 7;
const store = createMosaicProfileStore("mosaicHighlightHistory", () => ({
  themes: {},
  titles: {}
}));

const merged = (kept, ids, today) =>
  Object.fromEntries(
    [...Object.entries(kept), ...ids.map((id) => [id, today])].filter(
      ([, day]) => today - day <= KEEP_DAYS
    )
  );

export const HighlightHistory = {
  get: () => store.get(),
  record(today, rows) {
    const { themes, titles } = store.get();
    store.set({
      themes: merged(
        themes,
        rows.map(({ theme }) => theme.id),
        today
      ),
      titles: merged(
        titles,
        rows.flatMap(({ items }) => items.map(({ id }) => id)),
        today
      )
    });
  }
};
