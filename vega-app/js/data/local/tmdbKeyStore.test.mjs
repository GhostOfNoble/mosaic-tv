import assert from "node:assert/strict";
import test from "node:test";

const kept = new Map([["mosaicTmdbKey", " mine "]]);
globalThis.localStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => kept.set(key, value),
  removeItem: (key) => kept.delete(key)
};
globalThis.__NUVIO_ENV__ = { TMDB_API_KEY: "built-in" };
const { TmdbKey } = await import("./tmdbKeyStore.js");

test("The viewer's own key comes before the built-in one", async () => {
  assert.equal((await import("../../config.js")).TMDB_API_KEY, "mine");
});

test("Clearing takes the key away", () => {
  TmdbKey.set("");
  assert.equal(TmdbKey.get(), "");
});

test("Only TMDB's own refusal turns a key down", async () => {
  globalThis.fetch = async () => ({ status: 401 });
  assert.equal(await TmdbKey.isRefused("x"), true);
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  assert.equal(await TmdbKey.isRefused("x"), false);
});
