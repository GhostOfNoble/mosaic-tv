// The small glass menu that holding OK opens.
import { element, icon } from "./mosaicPosters.js";

const ROW = 76;
const SHOWN = 8;

export function createHoldMenu(parent, { title, items, style = {}, onClose }) {
  const root = element("mosaic-hold", parent);
  Object.assign(root.style, style);
  if (title) element("mosaic-hold-title", root, title);
  const view = element("mosaic-hold-view", root);
  view.style.height = `${Math.min(items.length, SHOWN) * ROW}px`;
  const track = element("mosaic-hold-track", view);
  const nodes = items.map(({ icon: symbol, svg, label, checked }) => {
    const node = element("mosaic-hold-item", track);
    if (svg) element("mosaic-hold-icon", node).innerHTML = svg;
    else icon(symbol, node, "mosaic-hold-icon");
    element("mosaic-hold-label", node, label);
    if (checked) element("mosaic-hold-check", node, "✓");
    return node;
  });
  let at = 0;
  const update = () => {
    nodes.forEach((node, index) => node.classList.toggle("is-focused", index === at));
    const top = Math.max(0, Math.min(at - SHOWN + 2, items.length - SHOWN)) * ROW;
    track.style.transform = `translate3d(0, ${-top}px, 0)`;
  };
  update();
  // Never off the bottom of the screen.
  const { bottom } = root.getBoundingClientRect();
  if (bottom > 1048) root.style.top = `${root.offsetTop - (bottom - 1048)}px`;
  return {
    move(direction) {
      const next = at + (direction === "down" ? 1 : direction === "up" ? -1 : 0);
      if (!items[next]) return;
      at = next;
      update();
    },
    press: () => items[at].run(),
    hold() {},
    back: onClose,
    close: () => root.remove()
  };
}
