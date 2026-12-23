// Live TV's categories, with the Android app's rules (ui/screens/live/LiveCategories.kt).
//
// The IPTV add-on names each live row "Category › Group". Rows that share a category become one entry on the left,
// in the add-on's order, and each group is a heading inside it. A row without the "›" is a category of its own.
import { LiveContent } from "./liveContent.js";

const SEPARATORS = [" › ", " > "];
const HOME_ONLY = new Set(["fb_today", "fb_my"]);
const HIDDEN = new Set(["football"]);
const LAST = new Set(["events & ppv"]);

export function splitRowName(name) {
  const trimmed = String(name || "").trim();
  for (const separator of SEPARATORS) {
    const at = trimmed.indexOf(separator);
    if (at <= 0) continue;
    const category = trimmed.slice(0, at).trim();
    const group = trimmed.slice(at + separator.length).trim();
    if (category && group) return { category, group };
  }
  return { category: trimmed, group: null };
}

/** The add-on's rows that hold channels: type "tv", and nothing the app would have to ask for except a page. */
export function liveRows(addons) {
  return (addons || [])
    .filter((addon) => LiveContent.isLiveAddonId(addon?.id))
    .flatMap((addon) =>
      (addon.catalogs || [])
        .filter(
          (catalog) =>
            String(catalog.apiType).toLowerCase() === "tv" &&
            !(catalog.extra || []).some((extra) => extra.isRequired && extra.name !== "skip")
        )
        .map((catalog) => ({ addon, catalog }))
    );
}

export function buildCategories(rows) {
  const categories = new Map();
  rows
    .filter(({ catalog }) => !HOME_ONLY.has(catalog.id))
    .forEach((row) => {
      const { category, group } = splitRowName(row.catalog.name);
      if (!categories.has(category)) categories.set(category, new Map());
      const groups = categories.get(category);
      const title = group || category;
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title).push(row);
    });
  const entries = [...categories].filter(([name]) => !HIDDEN.has(name.toLowerCase()));
  const isLast = ([name]) => LAST.has(name.toLowerCase());
  return [...entries.filter((entry) => !isLast(entry)), ...entries.filter(isLast)].map(
    ([name, groups]) => {
      const sections = [...groups].map(([title, sources]) => ({ title, sources }));
      const { addon, catalog } = sections[0].sources[0];
      const single = sections.length === 1 && sections[0].sources.length === 1;
      return {
        key: single ? `${addon.baseUrl}|${catalog.id}` : `category|${name}`,
        name,
        kind: "catalog",
        sections
      };
    }
  );
}

/** One list for a category: each channel once, and where each part's heading goes (none for a single part). */
export function joinSections(parts) {
  const seen = new Set();
  const channels = [];
  const headings = [];
  parts.forEach(({ title, channels: list }) => {
    const fresh = list.filter((channel) => !seen.has(channel.id) && seen.add(channel.id));
    if (!fresh.length) return;
    headings.push({ index: channels.length, title });
    channels.push(...fresh);
  });
  return { channels, headings: headings.length > 1 ? headings : [] };
}
