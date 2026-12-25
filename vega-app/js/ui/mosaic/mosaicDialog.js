// A dialog in the middle of the page: a title, a line about it, and choices one under the other. It takes the same
// calls as the hold menu.
import { element, icon } from "./mosaicPosters.js";

const SHOWN = 5;
const ROW = 124;

export function createDialog(parent, { title, subtitle, items }) {
  const veil = element("mosaic-dialog-veil", parent);
  const root = element("mosaic-dialog", veil);
  element("mosaic-dialog-title", root, title);
  if (subtitle) element("mosaic-dialog-subtitle", root, subtitle);
  const view = element("mosaic-dialog-view", root);
  view.style.height = `${Math.min(items.length, SHOWN) * ROW - 16}px`;
  const track = element("mosaic-dialog-track", view);
  const nodes = items.map(({ icon: symbol, on, label, text }) => {
    const node = element("mosaic-dialog-item", track);
    if (symbol) icon(symbol, node, `mosaic-dialog-icon${on ? " is-on" : ""}`);
    const words = element("mosaic-dialog-words", node);
    element("mosaic-dialog-label", words, label);
    if (text) element("mosaic-dialog-text", words, text);
    return node;
  });
  let at = 0;
  const update = () => {
    nodes.forEach((node, index) => node.classList.toggle("is-focused", index === at));
    const top = Math.max(0, Math.min(at - SHOWN + 2, items.length - SHOWN)) * ROW;
    track.style.transform = `translate3d(0, ${-top}px, 0)`;
  };
  update();
  return {
    move(direction) {
      const next = at + (direction === "down" ? 1 : direction === "up" ? -1 : 0);
      if (!items[next]) return;
      at = next;
      update();
    },
    press: () => items[at].run(),
    close: () => veil.remove()
  };
}
