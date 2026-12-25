// The viewer's own TMDB key, kept on this TV only and never sent to the account (Android: core/apikeys/ApiKeys.kt). It
// comes before the one built into the app. config.js reads it once, so a new key counts from the next start.
const KEY = "mosaicTmdbKey";

export const TmdbKey = {
  get() {
    try {
      return String(globalThis.localStorage?.getItem(KEY) || "").trim();
    } catch {
      return "";
    }
  },
  set(key) {
    if (key) globalThis.localStorage.setItem(KEY, key);
    else globalThis.localStorage.removeItem(KEY);
  },
  /** True only when TMDB answers that the key is wrong: being offline doesn't stop anyone from saving theirs. */
  async isRefused(key) {
    const query = `api_key=${encodeURIComponent(key)}`;
    const answer = await fetch(`https://api.themoviedb.org/3/configuration?${query}`).catch(
      () => null
    );
    return answer?.status === 401;
  }
};
