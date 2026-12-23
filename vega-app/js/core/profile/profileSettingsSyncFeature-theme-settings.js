import { ThemeStore } from "../../data/local/themeStore.js";

import { normalizeFeaturePayload, stringOrNull, booleanOrNull } from "./profileSettingsSyncServiceHelpers-01-pull-rpc.js";

// Mosaic shares its account with the official Nuvio app. The theme, its custom colours and the font stay on this
// device: Nuvio's never replace Mosaic's look, and Mosaic's never change Nuvio's. The keys are left out of the
// outgoing payload, and buildOutgoingBlob keeps the values already stored in the account.
export const theme_settings = {
  export(profileId) {
    const theme = ThemeStore.getForProfile(profileId);
    return {
      amoled_mode: Boolean(theme.amoledMode),
      amoled_surfaces_mode: Boolean(theme.amoledSurfacesMode),
      settings_ui_style: String(theme.settingsUiStyle || "CLASSIC").toUpperCase()
    };
  },
  project(rawFeature = {}) {
    const raw = normalizeFeaturePayload(rawFeature);
    const projected = {};
    if (booleanOrNull(raw.amoled_mode) != null) {
      projected.amoled_mode = Boolean(raw.amoled_mode);
    }
    if (booleanOrNull(raw.amoled_surfaces_mode) != null) {
      projected.amoled_surfaces_mode = Boolean(raw.amoled_surfaces_mode);
    }
    if (stringOrNull(raw.settings_ui_style)) projected.settings_ui_style = String(raw.settings_ui_style).toUpperCase();
    return projected;
  },
  import(profileId, rawFeature = {}) {
    const raw = normalizeFeaturePayload(rawFeature);
    const partial = {};
    if (booleanOrNull(raw.amoled_mode) != null) {
      partial.amoledMode = Boolean(raw.amoled_mode);
    }
    if (booleanOrNull(raw.amoled_surfaces_mode) != null) {
      partial.amoledSurfacesMode = Boolean(raw.amoled_surfaces_mode);
    }
    if (stringOrNull(raw.settings_ui_style)) partial.settingsUiStyle = String(raw.settings_ui_style).toUpperCase();
    if (!Object.keys(partial).length) {
      return false;
    }
    ThemeStore.setForProfile(profileId, partial, { silentSync: true });
    return true;
  }
};
