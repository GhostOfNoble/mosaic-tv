import test from "node:test";
import assert from "node:assert/strict";

const stored = new Map();
globalThis.localStorage = {
  getItem: (key) => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, String(value)),
  removeItem: (key) => stored.delete(key)
};
const { ThemeStore } = await import("./themeStore.js");
const { availableThemeIds, resolveThemeName } = await import("../../ui/theme/themeAccess.js");
const { ThemeColors } = await import("../../ui/theme/themeColors.js");

test("each of Mosaic's five themes is kept as chosen, with the gold", () => {
  for (const themeName of availableThemeIds()) {
    ThemeStore.set({ themeName, accentColor: "#e8b54e" });
    assert.equal(ThemeStore.get().themeName, themeName);
    assert.equal(ThemeStore.get().accentColor, "#e8b54e");
    assert.equal(ThemeColors.getPalette(themeName)["--focus-color"], "#e8b54e");
  }
});

test("a colour of Nuvio's falls back to Majorelle", () => {
  assert.equal(resolveThemeName("CRIMSON"), "MOSAIC");
  assert.equal(resolveThemeName("mosaic_fez"), "MOSAIC_FEZ");
});
