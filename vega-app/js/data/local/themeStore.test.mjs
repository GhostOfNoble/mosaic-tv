import test from "node:test";
import assert from "node:assert/strict";
import { ThemeStore } from "./themeStore.js";
import { availableThemeIds, resolveThemeName } from "../../ui/theme/themeAccess.js";
import { ThemeColors } from "../../ui/theme/themeColors.js";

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
