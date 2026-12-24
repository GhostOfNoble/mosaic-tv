// Knows which items are live TV, with the Android app's rules (core/live/LiveContent.kt).
//
// Live = anything served by the IPTV add-ons (manifest ids starting "com.nabil.iptv"), recognised by the
// id prefixes they declare, the fixed "xtl:" and "xtc:" prefixes, and Stremio's "tv" and "channel" types
// when the id is not a film or show id. No add-on address is stored in code.
const LIVE_ADDON_ID_PREFIX = "com.nabil.iptv";
const FIXED_PREFIXES = ["xtl:", "xtc:"];
// Shared with films and shows; never live even if an IPTV add-on lists them.
const COMMON_PREFIXES = [
  "tt",
  "tmdb",
  "imdb",
  "tvdb",
  "kitsu",
  "mal",
  "anilist",
  "trakt",
  "anidb",
  "simkl"
];

let idPrefixes = [...FIXED_PREFIXES];
let addonBaseUrls = new Set();
// As installed: addresses can hold capital letters that matter.
let liveAddonUrls = [];

const lower = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const normalizeUrl = (url) =>
  lower(url)
    .replace(/\/manifest\.json$/, "")
    .replace(/\/+$/, "");
const isFilmOrShowId = (id) =>
  /^\d*$/.test(id) || COMMON_PREFIXES.some((prefix) => id.startsWith(prefix));

function declaredPrefixes(addon) {
  const own = Array.isArray(addon?.idPrefixes) ? addon.idPrefixes : [];
  const byResource = (Array.isArray(addon?.resources) ? addon.resources : []).flatMap((resource) =>
    Array.isArray(resource?.idPrefixes) ? resource.idPrefixes : []
  );
  return [...own, ...byResource].map(lower);
}

export const LiveContent = {
  isLiveAddonId(addonId) {
    return lower(addonId).startsWith(LIVE_ADDON_ID_PREFIX);
  },

  addonBaseUrls() {
    return liveAddonUrls;
  },

  updateInstalledAddons(addons = []) {
    const live = addons.filter((addon) => this.isLiveAddonId(addon?.id));
    const declared = live
      .flatMap(declaredPrefixes)
      .filter(
        (prefix) =>
          prefix.length >= 2 && !COMMON_PREFIXES.some((common) => prefix.startsWith(common))
      );
    idPrefixes = [...new Set([...FIXED_PREFIXES, ...declared])];
    liveAddonUrls = live.map((addon) => addon.baseUrl).filter(Boolean);
    addonBaseUrls = new Set(live.map((addon) => normalizeUrl(addon.baseUrl)).filter(Boolean));
  },

  /** Anything the IPTV add-ons serve, films and shows on demand included. */
  isFromIptv(itemId, addonBaseUrl = null) {
    const id = lower(itemId);
    if (addonBaseUrl && addonBaseUrls.has(normalizeUrl(addonBaseUrl))) return true;
    return Boolean(id) && idPrefixes.some((prefix) => id.startsWith(prefix));
  },

  isLive(itemId, itemType = null, addonBaseUrl = null) {
    const id = lower(itemId);
    if (!id) return false;
    if (FIXED_PREFIXES.some((prefix) => id.startsWith(prefix))) return true;
    const type = lower(itemType);
    // The IPTV add-ons also serve films and shows on demand, and an unknown type isn't guessed at.
    if (!type || ["movie", "series", "anime"].includes(type)) return false;
    if (addonBaseUrl && addonBaseUrls.has(normalizeUrl(addonBaseUrl))) return true;
    if (idPrefixes.some((prefix) => id.startsWith(prefix))) return true;
    // "tv" is also used for TV shows, which carry a film or show id.
    return (type === "tv" || type === "channel") && !isFilmOrShowId(id);
  }
};
