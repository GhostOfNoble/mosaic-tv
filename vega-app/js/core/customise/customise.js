// What each view hides and the order its items were moved into, saved on this TV per profile. Nothing here changes the
// account's collections. The Android app's rules (core/noble/Customise.kt): a view has a scope ("home.rows",
// "row:<row>"), and its items their own lasting keys.
import { LocalStore } from "../storage/localStore.js";
import { ProfileManager } from "../profile/profileManager.js";

const storeKey = () => `mosaicCustomise_p${ProfileManager.getActiveProfileId() || "1"}`;
const readAll = () => LocalStore.get(storeKey(), null) || {};
const read = (scope) => {
  const { hidden = [], order = [] } = readAll()[scope] || {};
  return { hidden, order };
};
const write = (scope, change) =>
  LocalStore.set(storeKey(), { ...readAll(), [scope]: { ...read(scope), ...change } });

export const Customise = {
  isHidden: (scope, key) => read(scope).hidden.includes(key),
  hiddenCount: (scope) => read(scope).hidden.length,

  setHidden(scope, key, hide) {
    const others = read(scope).hidden.filter((item) => item !== key);
    write(scope, { hidden: hide ? [...others, key] : others });
  },

  /** The items in their saved order; ones that are new since come after. Hidden ones go unless `keepHidden`. */
  apply(scope, items, keyOf, keepHidden = false) {
    const { hidden, order } = read(scope);
    if (!hidden.length && !order.length) return items;
    const rank = new Map(order.map((key, index) => [key, index]));
    const place = (item) => rank.get(keyOf(item)) ?? order.length;
    const sorted = items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => place(a.item) - place(b.item) || a.index - b.index)
      .map(({ item }) => item);
    if (keepHidden) return sorted;
    const gone = new Set(hidden);
    return sorted.filter((item) => !gone.has(keyOf(item)));
  },

  /** Moves an item one place among the keys now shown and saves the order; false at either end. */
  move(scope, keys, key, step) {
    const from = keys.indexOf(key);
    const to = from + step;
    if (from < 0 || to < 0 || to >= keys.length) return false;
    const order = keys.filter((item) => item !== key);
    order.splice(to, 0, key);
    write(scope, { order });
    return true;
  }
};
