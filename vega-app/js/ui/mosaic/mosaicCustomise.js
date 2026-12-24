// Holding OK on a card of Home: hide or move it, or its whole row (Android: ui/newlook/CustomiseUi.kt). While
// customising, hidden ones stay on the page, frosted, so they can be shown again. OK or Back drops what's being moved;
// Back then leaves customising.
import { Customise } from "../../core/customise/customise.js";
import { createHoldMenu } from "./mosaicHoldMenu.js";
import { element } from "./mosaicPosters.js";

export const ROWS_SCOPE = "home.rows";
export const rowScope = (key) => `row:${key}`;
export const itemKey = (item) => String(item.folderId || item.contentId || item.id);

/** Rows and their cards as this profile has them. */
export function customiseRows(rows, customising) {
  return Customise.apply(ROWS_SCOPE, rows, ({ key }) => key, customising)
    .map((row) => ({
      ...row,
      hidden: customising && Customise.isHidden(ROWS_SCOPE, row.key),
      hiddenItems: customising
        ? new Set(
            row.items.map(itemKey).filter((key) => Customise.isHidden(rowScope(row.key), key))
          )
        : null,
      items: Customise.apply(rowScope(row.key), row.items, itemKey, customising)
    }))
    .filter((row) => row.items.length || row.loading);
}

const anyHidden = (rows) =>
  Customise.hiddenCount(ROWS_SCOPE) > 0 ||
  rows.some(({ key }) => Customise.hiddenCount(rowScope(key)) > 0);

/** What holding OK offers, in the Android app's order and words. */
export function customiseItems({ row, item, allRows, customising, start, set, more }) {
  const scope = rowScope(row.key);
  const key = itemKey(item);
  const hidden = Customise.isHidden(scope, key);
  const rowHidden = Customise.isHidden(ROWS_SCOPE, row.key);
  const show = "visibility";
  const hide = "visibility_off";
  return [
    {
      icon: hidden ? show : hide,
      label: hidden ? "Show" : "Hide",
      run: () => set(scope, key, !hidden)
    },
    { icon: "open_with", label: "Move", run: () => start({ rowKey: row.key, itemKey: key }) },
    {
      icon: rowHidden ? show : hide,
      label: `${rowHidden ? "Show" : "Hide"} the row "${row.title}"`,
      run: () => set(ROWS_SCOPE, row.key, !rowHidden)
    },
    {
      icon: "swap_vert",
      label: `Move the row "${row.title}"`,
      run: () => start({ rowKey: row.key, itemKey: null })
    },
    !customising &&
      anyHidden(allRows) && { icon: show, label: "Show hidden items", run: () => start(null) },
    more && { icon: "more_horiz", label: "More options", run: more }
  ].filter(Boolean);
}

/** The menu, beside the card it was opened on. */
export function openCustomiseMenu(shell, card, title, items, onClose) {
  const { left, right, top } = card.getBoundingClientRect();
  const width = 640;
  const beside = right + 24 + width < 1880 ? right + 24 : Math.max(40, left - width - 24);
  return createHoldMenu(shell, {
    title,
    items,
    onClose,
    style: { left: `${beside}px`, top: `${Math.max(120, top)}px`, width: `${width}px` }
  });
}

/** The key hints at the top right while customising. */
export function drawHints(shell, customising, moving) {
  shell.querySelector(".mosaic-customise-hints")?.remove();
  if (!customising) return;
  const bar = element("mosaic-customise-hints", shell);
  const hints = moving
    ? [
        [moving.itemKey ? "◀ ▶" : "▲ ▼", "Move"],
        ["OK", "Drop here"],
        ["Back", "Done"]
      ]
    : [
        ["Hold OK", "Options"],
        ["Back", "Done"]
      ];
  hints.forEach(([key, label]) => {
    element("mosaic-customise-key", bar, key);
    element("mosaic-customise-label", bar, label);
  });
}
