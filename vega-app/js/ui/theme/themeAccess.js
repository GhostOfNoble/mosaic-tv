// Mosaic has five themes, open to everyone (Android ui/theme/Mosaic.kt). Nuvio's own colours are not offered.
export const MOSAIC_THEMES = Object.freeze([
  { id: "MOSAIC", name: "Majorelle" },
  { id: "MOSAIC_NIGHT", name: "Night" },
  { id: "MOSAIC_CASABLANCA", name: "Casablanca" },
  { id: "MOSAIC_CHEFCHAOUEN", name: "Chefchaouen" },
  { id: "MOSAIC_FEZ", name: "Fez" }
]);

export function availableThemeIds() {
  return MOSAIC_THEMES.map(({ id }) => id);
}

export function isThemeAvailable(themeName) {
  return availableThemeIds().includes(String(themeName || "").toUpperCase());
}

export function resolveThemeName(themeName) {
  const normalized = String(themeName || "")
    .trim()
    .toUpperCase();
  return isThemeAvailable(normalized) ? normalized : "MOSAIC";
}
