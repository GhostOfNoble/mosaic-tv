// The list of bins for one title, and naming a new one with the pop-up keyboard
// (Android: ui/screens/library/BinsUi.kt).
import { binsRepository } from "../../data/repository/binsRepository.js";
import { MAX_BIN_NAME } from "../../core/bins/bins.js";
import { element, icon } from "./mosaicPosters.js";
import { KEYBOARDS, moveKey, typeKey } from "./mosaicSearchModel.js";
import { createHoldMenu } from "./mosaicHoldMenu.js";

const capitals = (text) =>
  text.replace(/(^|\s)(\S)/g, (_, gap, letter) => gap + letter.toUpperCase());

/** "Name this bin": the keyboard, with Done creating it. */
export function createBinName(parent, { onDone, onClose }) {
  const root = element("mosaic-name", parent);
  element("mosaic-name-title", root, "Name this bin");
  const field = element("mosaic-name-field", root);
  const problem = element("mosaic-name-problem", root);
  const board = element("mosaic-name-keys", root);
  let page = "letters";
  let key = { row: 0, at: 0 };
  let name = "";
  let busy = false;

  const update = () => {
    field.textContent = capitals(name) || "e.g. Horror Binge";
    field.classList.toggle("is-empty", !name);
    [...board.children].forEach((row, y) =>
      [...row.children].forEach((node, x) =>
        node.classList.toggle("is-focused", y === key.row && x === key.at)
      )
    );
  };
  const draw = () => {
    board.innerHTML = "";
    KEYBOARDS[page].forEach((keys) => {
      const row = element("mosaic-name-row", board);
      keys.forEach(({ char, label, icon: symbol, span }) => {
        const node = element("mosaic-name-key", row, char || label || "");
        node.style.flex = `${span} 0 0`;
        if (symbol) icon(symbol, node);
      });
    });
    update();
  };
  draw();
  return {
    move(direction) {
      key = moveKey(KEYBOARDS[page], key, direction) || key;
      update();
    },
    async press() {
      const pressed = KEYBOARDS[page][key.row][key.at];
      if (pressed.action === "page") {
        page = page === "letters" ? "symbols" : "letters";
        draw();
      } else if (pressed.action === "done") {
        if (busy) return;
        busy = true;
        const { bin, error } = await binsRepository.create(capitals(name));
        busy = false;
        problem.textContent = error || "";
        if (bin) onDone(bin);
      } else {
        name = (typeKey(name, pressed) ?? name).slice(0, MAX_BIN_NAME);
        problem.textContent = "";
        update();
      }
    },
    hold() {},
    back: onClose,
    close: () => root.remove()
  };
}

/** Every bin, ticked where the title is in it, and "New bin" at the end. */
export async function createBinPicker(parent, { item, style, onPick, onNew, onClose }) {
  const { bins, holding } = await binsRepository.around(item);
  return createHoldMenu(parent, {
    title: "Add to bin",
    style,
    onClose,
    items: [
      ...bins.map((bin) => ({
        icon: bin.starred ? "star" : "star_border",
        label: bin.name,
        checked: holding.includes(bin),
        run: () => onPick(bin)
      })),
      { icon: "add", label: "New bin", run: onNew }
    ]
  });
}
