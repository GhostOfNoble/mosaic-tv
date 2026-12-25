// Hiding and moving Live TV's categories and channels (Android: ui/screens/live/LiveViewModel.kt). Channels keep their
// own order and hidden list in each part of each category.
import { Customise } from "../../core/customise/customise.js";

const GROUPS = "live.groups";
const partScope = (groupKey, title) => `live.ch:${groupKey}:${title}`;
const idOf = ({ id }) => id;

/** Each channel once, in the first part that has it, so hiding it there hides it from the category. */
function onceEach(parts) {
  const seen = new Set();
  return parts.map(({ title, channels }) => ({
    title,
    channels: channels.filter(({ id }) => !seen.has(id) && seen.add(id))
  }));
}

const partOf = (parts, id) =>
  onceEach(parts).find(({ channels }) => channels.some((channel) => channel.id === id));

export const LiveCustomise = {
  isGroupHidden: (key) => Customise.isHidden(GROUPS, key),
  setGroupHidden: (key, hidden) => Customise.setHidden(GROUPS, key, hidden),

  /** The categories to show. With every one of them hidden they all show, or there'd be no way back. */
  groups(all, customising) {
    const shown = Customise.apply(GROUPS, all, ({ key }) => key, customising);
    return shown.length ? shown : all;
  },

  moveGroup: (groups, key, step) =>
    Customise.move(
      GROUPS,
      groups.map((group) => group.key),
      key,
      step
    ),

  /** A category's parts as customised, and which channels show only because of customising. */
  parts(groupKey, parts, customising) {
    const hidden = new Set();
    const shown = onceEach(parts).map(({ title, channels }) => {
      const scope = partScope(groupKey, title);
      if (customising) {
        channels.forEach(({ id }) => Customise.isHidden(scope, id) && hidden.add(id));
      }
      return { title, channels: Customise.apply(scope, channels, idOf, customising) };
    });
    return { parts: shown, hidden };
  },

  setChannelHidden(groupKey, parts, id, hidden) {
    const part = partOf(parts, id);
    if (part) Customise.setHidden(partScope(groupKey, part.title), id, hidden);
  },

  /** One place up or down, within its own part. */
  moveChannel(groupKey, parts, id, step) {
    const part = partOf(parts, id);
    if (!part) return false;
    const scope = partScope(groupKey, part.title);
    const keys = Customise.apply(scope, part.channels, idOf, true).map(idOf);
    return Customise.move(scope, keys, id, step);
  },

  /** What holding OK on a category offers. */
  menu({ key }, customising, { set, move, showHidden }) {
    const hidden = Customise.isHidden(GROUPS, key);
    return [
      {
        icon: hidden ? "visibility" : "visibility_off",
        label: hidden ? "Show" : "Hide",
        run: () => set(!hidden)
      },
      { icon: "swap_vert", label: "Move", run: move },
      !customising &&
        Customise.hiddenCount(GROUPS) > 0 && {
          icon: "visibility",
          label: "Show hidden items",
          run: showHidden
        }
    ].filter(Boolean);
  }
};
