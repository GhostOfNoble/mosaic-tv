// Mosaic's own Settings pages, as in the Android app: Appearance is the five themes, and Live TV, Accessibility and a
// shorter Layout are sections of their own (ui/screens/settings/NobleSettings.kt, MosaicThemePicker.kt).
import { LiveChannels } from "../../../core/live/liveChannels.js";
import { PlayTimer } from "../../../core/player/playTimer.js";
import { ProfileManager } from "../../../core/profile/profileManager.js";
import { SimpleMode } from "../../../data/local/simpleModeStore.js";
import { accentColorForTheme, ThemeStore } from "../../../data/local/themeStore.js";
import { MOSAIC_THEMES } from "../../theme/themeAccess.js";
import { ThemeManager } from "../../theme/themeManager.js";
import { SECTION_META } from "./settingsScreenHelpers-03-clamp-subtitle-text-opacity.js";

const STAR =
  '<svg class="mosaic-star" viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-46 27 37-44-14H44L-27 37Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/></svg>';

const header = (screen, id) =>
  screen.renderSectionHeader(SECTION_META.find((section) => section.id === id));

const card = (title, rows) => `
  <div class="settings-group-heading"><div class="settings-group-title">${title}</div></div>
  <div class="settings-group-card"><div class="settings-stack">${rows.join("")}</div></div>`;

function toggle(screen, focusKey, title, subtitle, checked, change) {
  screen.actionMap.set(focusKey, () => change(!checked));
  return screen.renderToggleRow({ focusKey, title, subtitle, checked });
}

export function renderThemePicker(screen, model) {
  const current = String(model.theme.themeName).toUpperCase();
  const tiles = MOSAIC_THEMES.map(({ id, name }) => {
    const focusKey = `appearance:theme:${id}`;
    const selected = id === current;
    screen.actionMap.set(focusKey, () => {
      ThemeStore.set({ themeName: id, accentColor: accentColorForTheme(id) });
      ThemeManager.apply({ enforceAccess: true, access: model.memberAccess });
    });
    return `
      <button class="mosaic-theme settings-content-focusable focusable${selected ? " is-selected" : ""}"
              role="radio" aria-checked="${selected}" data-zone="content"
              ${screen.registerAction(focusKey, screen.actionMap.get(focusKey))}>
        <span class="mosaic-theme-tile" data-theme-tile="${id}">${STAR}${selected ? `<span class="mosaic-theme-on">${STAR}</span>` : ""}</span>
        <span class="mosaic-theme-name">${name}</span>
      </button>`;
  });
  return `${header(screen, "appearance")}<div class="mosaic-themes" role="radiogroup">${tiles.join("")}</div>`;
}

export function renderLiveTvSection(screen) {
  const options = LiveChannels.options();
  return `${header(screen, "liveTv")}${card("Channels", [
    toggle(
      screen,
      "liveTv:startInLast",
      "Start in the last channel",
      "When the app opens, the last live channel you watched plays straight away. Back goes to Home.",
      options.startInLast,
      (startInLast) => LiveChannels.setOptions({ startInLast })
    )
  ])}${card("Speed", [
    toggle(
      screen,
      "liveTv:playTimer",
      "Show play timer",
      "After each Play, shows how long it took to the picture.",
      PlayTimer.isOn(),
      (on) => PlayTimer.set(on)
    )
  ])}`;
}

export function renderAccessibilitySection(screen) {
  const options = LiveChannels.options();
  const simple = SimpleMode.isActive();
  return `${header(screen, "accessibility")}${card("Mum mode", [
    toggle(
      screen,
      "accessibility:simpleMode",
      "Simple mode for this profile",
      "Bigger tiles, no menu. Hold Back 3 s for Settings.",
      simple,
      (on) => SimpleMode.set(on)
    ),
    toggle(
      screen,
      "accessibility:favourites",
      "Favourites",
      "Her channels first on Home. Hold OK to add one.",
      options.showFavourites,
      (showFavourites) => LiveChannels.setOptions({ showFavourites })
    ),
    toggle(
      screen,
      "accessibility:mostWatched",
      "Most watched",
      "The channels she watches most, worked out on this TV as she watches.",
      options.showMostWatched,
      (showMostWatched) => LiveChannels.setOptions({ showMostWatched })
    )
  ])}${card("Startup", [
    toggle(
      screen,
      "accessibility:rememberLastProfile",
      "Remember Last Profile",
      "Remember last selected profile at startup",
      ProfileManager.isRememberLastProfileEnabled(),
      (on) => ProfileManager.setRememberLastProfileEnabled(on)
    )
  ])}`;
}
