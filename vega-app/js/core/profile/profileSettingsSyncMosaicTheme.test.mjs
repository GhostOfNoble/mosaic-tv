import assert from "node:assert/strict";
import test from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key)
};

const { theme_settings: themeSettings } =
  await import("./profileSettingsSyncFeature-theme-settings.js");
const { ThemeStore } = await import("../../data/local/themeStore.js");

test("the account's Nuvio theme never replaces Mosaic's, and Mosaic's is never sent", () => {
  assert.equal(ThemeStore.getForProfile("1").themeName, "MOSAIC");
  themeSettings.import("1", {
    selected_theme: "CRIMSON",
    selected_font: "INTER",
    amoled_mode: true
  });
  const theme = ThemeStore.getForProfile("1");
  assert.equal(theme.themeName, "MOSAIC");
  assert.equal(theme.fontFamily, "JOST");
  assert.equal(theme.amoledMode, true);
  const sent = themeSettings.export("1");
  for (const key of ["selected_theme", "custom_theme_colors", "selected_font"]) {
    assert.equal(key in sent, false, key);
  }
  assert.deepEqual(themeSettings.project({ selected_theme: "CRIMSON" }), {});
});
