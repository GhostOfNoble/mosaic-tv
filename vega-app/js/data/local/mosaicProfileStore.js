// What Mosaic remembers for each profile on this device only. None of it goes to the account, which official Nuvio on
// another TV may share.
import { LocalStore } from "../../core/storage/localStore.js";
import { ProfileManager } from "../../core/profile/profileManager.js";

const isObject = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));

export function createMosaicProfileStore(key, empty) {
  const all = () => {
    const stored = LocalStore.get(key, null);
    return isObject(stored) ? stored : {};
  };
  const profile = () => String(ProfileManager.getActiveProfileId() || "1");
  return {
    get() {
      const stored = all()[profile()];
      return isObject(stored) ? { ...empty(), ...stored } : empty();
    },
    set(value) {
      LocalStore.set(key, { ...all(), [profile()]: value });
      return value;
    }
  };
}
