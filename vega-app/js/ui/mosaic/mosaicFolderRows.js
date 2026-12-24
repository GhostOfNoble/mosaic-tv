// A collection as rows, one for each of its sources, under a big picture that takes turns between their titles. The rows
// are Home's own: the same cards, which open to a wide picture when focus rests on them.
import { Customise } from "../../core/customise/customise.js";
import { Router } from "../navigation/routerState.js";
import { HomeScreen } from "../screens/home/homeScreen.js";
import { customiseItems, customiseRows, itemKey, openCustomiseMenu } from "./mosaicCustomise.js";
import { ALL_TAB } from "./mosaicFolderData.js";
import { FOLDER, heroItems } from "./mosaicFolderModel.js";
import { OPEN_AFTER_MS, picture, setTransform, sized } from "./mosaicHome.js";
import { cardSize, rowTops, rowWindow } from "./mosaicHomeModel.js";
import { element, icon } from "./mosaicPosters.js";

const TURN_MS = 9_000;
const LOAD_MORE_WITHIN = 6;
const BUTTONS = [
  ["play_arrow", "Watch Now"],
  ["info", "More Info"]
];
const {
  addMosaicOpenPanel,
  createMosaicCard,
  drawMosaicRow,
  fillPosterCard,
  mosaicCardMark,
  mosaicCardSignature,
  mosaicColumn,
  mosaicDetails
} = HomeScreen;

export function createFolderRows(page, state) {
  Object.assign(state, {
    zone: "rows",
    button: 0,
    slide: "",
    rowKey: "",
    columns: new Map(),
    touched: false,
    ...state
  });
  const { shell, data, folder } = page;
  shell.classList.add("is-rows");
  const scopes = {
    rows: `folder:${folder.id}:rows`,
    row: (key) => `folder:${folder.id}:row:${key}`
  };
  const moved = element("mosaic-home-page", shell);
  page.drawTitle(moved);
  const hero = element("mosaic-folder-hero", moved);
  const art = element("mosaic-folder-hero-art", hero);
  element("mosaic-folder-hero-shade", hero);
  const words = element("mosaic-folder-hero-words", hero);
  const buttons = element("mosaic-folder-hero-buttons", hero);
  const buttonNodes = BUTTONS.map(([symbol, label]) => {
    const node = element("mosaic-folder-button", buttons);
    icon(symbol, node, "mosaic-folder-button-icon");
    element("", node, label);
    return node;
  });
  const message = element("mosaic-folder-message", moved);

  // Home draws the rows from what it finds here.
  const cards = {
    addMosaicOpenPanel,
    createMosaicCard,
    drawMosaicRow,
    fillPosterCard,
    mosaicCardMark,
    mosaicCardSignature,
    mosaicColumn,
    mosaicDetails,
    mosaic: { page: moved, nodes: new Map(), columns: state.columns, openKey: "" },
    get watchedTitleIds() {
      return page.watched;
    }
  };
  const { mosaic } = cards;
  let allRows = [];
  let rows = [];
  let tops = [];
  let slides = [];
  let shownSlide = "";

  const usable = () => rows.filter(({ items }) => items.length);
  const focusedRow = () => usable().find(({ key }) => key === state.rowKey) || usable()[0];
  const slideAt = () =>
    Math.max(
      0,
      slides.findIndex(({ id }) => id === state.slide)
    );
  const focusedCard = () => {
    const row = focusedRow();
    return row && mosaic.nodes.get(row.key)?.cards.get(cards.mosaicColumn(row))?.node;
  };

  // ---- Drawing ----

  function arrange() {
    const [cardWidth, cardHeight] = cardSize("poster");
    allRows = data
      .tabs()
      .filter(({ key, loading, items }) => key !== ALL_TAB && (loading || items.length))
      .map((tab) => ({
        key: tab.id,
        title: tab.label,
        kind: "poster",
        source: tab.source,
        tab,
        items: tab.items,
        cardWidth,
        cardHeight,
        live: tab.items.some(page.isLive),
        loading: tab.loading
      }));
    rows = customiseRows(allRows, Boolean(mosaic.customising), scopes);
    slides = heroItems(rows);
    const rowsTop = FOLDER.top + FOLDER.title;
    tops = rowTops(rows, slides.length ? rowsTop + FOLDER.heroHeight + FOLDER.heroSpace : rowsTop);
    hero.classList.toggle("is-empty", !slides.length);
    if (!slides.length && state.zone === "hero") state.zone = "rows";
    if (!usable().some(({ key }) => key === state.rowKey)) state.rowKey = usable()[0]?.key || "";
    const tabs = data.tabs();
    const failed = tabs.find(({ error }) => error);
    message.textContent = rows.length || !tabs.length ? "" : failed?.error || "Nothing here yet.";
  }

  function update() {
    const inRows = state.zone === "rows";
    const row = focusedRow();
    const index = rows.indexOf(row);
    const scroll = inRows && row ? Math.max(0, tops[index] - FOLDER.focusedRowTop) : 0;
    setTransform(moved, `translate3d(0,${-scroll}px,0)`);
    const near = rowWindow(rows, tops, scroll);
    mosaic.nodes.forEach((entry, key) => {
      if (near.has(key)) return;
      entry.section.remove();
      mosaic.nodes.delete(key);
    });
    rows.forEach((one, at) => {
      if (near.has(one.key)) cards.drawMosaicRow(one, tops[at], inRows && one === row);
    });
    const focused = inRows ? focusedCard() : null;
    moved.querySelectorAll(".mosaic-card.focused").forEach((node) => {
      if (node !== focused) node.classList.remove("focused");
    });
    focused?.classList.add("focused");
    buttonNodes.forEach((node, at) => {
      node.classList.toggle("is-focused", !inRows && at === state.button);
    });
    hero.classList.toggle("is-focused", !inRows);
    drawSlide();
    page.colourPage(inRows && row ? row.items[cards.mosaicColumn(row)] : slides[slideAt()]);
    const { tab } = row || {};
    if (inRows && tab?.hasMore && cards.mosaicColumn(row) >= row.items.length - LOAD_MORE_WITHIN) {
      data.loadMore(tab);
    }
  }

  function drawSlide() {
    const item = slides[slideAt()];
    if (!item || shownSlide === item.id) return;
    shownSlide = item.id;
    state.slide = item.id;
    const old = [...art.children];
    picture("mosaic-hero-picture", sized(item.background, "w1280"), art);
    old.forEach((node) => node.classList.remove("is-loaded"));
    page.after("heroArt", 420, () => old.forEach((node) => node.remove()));
    words.innerHTML = "";
    const name = () => element("mosaic-folder-hero-name", null, item.name);
    if (item.logo) {
      const logo = picture("mosaic-folder-hero-logo", item.logo, words);
      logo.onerror = () => logo.replaceWith(name());
    } else words.appendChild(name());
    element("mosaic-hero-details", words).innerHTML = cards.mosaicDetails(item);
    if (item.description) element("mosaic-hero-synopsis", words, item.description);
  }

  /** The picture moves on by itself, but holds still while one of its buttons has focus. */
  function waitToTurn() {
    page.after("turn", TURN_MS, () => {
      if (state.zone !== "hero" && slides.length > 1) turn();
      waitToTurn();
    });
  }

  function turn() {
    state.slide = slides[(slideAt() + 1) % slides.length].id;
    drawSlide();
  }

  function refresh() {
    const row = focusedRow();
    const before = row && itemKey(row.items[cards.mosaicColumn(row)] || {});
    clearTimeout(page.timers.open);
    mosaic.openKey = "";
    arrange();
    // Focus starts on the big picture's Watch Now, unless the remote has been used.
    if (!state.touched && slides.length) state.zone = "hero";
    const at = focusedRow()?.items.findIndex((item) => itemKey(item) === before);
    if (at >= 0) state.columns.set(state.rowKey, at);
    update();
    waitToOpen();
    page.showHints(mosaic.customising, mosaic.moving);
  }

  function waitToOpen() {
    clearTimeout(page.timers.open);
    if (state.zone !== "rows" || mosaic.customising) return;
    page.after("open", OPEN_AFTER_MS, () => {
      const row = focusedRow();
      const card = focusedCard();
      if (!card || row.live || Router.getCurrent() !== "folderDetail") return;
      const column = cards.mosaicColumn(row);
      const item = row.items[column];
      if (!item.background || item.background === item.poster) return;
      cards.addMosaicOpenPanel(card, item);
      mosaic.openKey = `${row.key}|${column}`;
      update();
    });
  }

  // ---- Moving about ----

  function focus(change) {
    Object.assign(state, change);
    mosaic.openKey = "";
    update();
    waitToOpen();
  }

  function moveItem(direction) {
    const { rowKey, itemKey: item } = mosaic.moving;
    const step = { left: -1, right: 1, up: -1, down: 1 }[direction];
    const sideways = direction === "left" || direction === "right";
    const row = rows.find(({ key }) => key === rowKey);
    if (!row || sideways !== Boolean(item)) return;
    const done = item
      ? Customise.move(scopes.row(rowKey), row.items.map(itemKey), item, step)
      : Customise.move(
          scopes.rows,
          rows.map(({ key }) => key),
          rowKey,
          step
        );
    if (done) refresh();
  }

  function move(direction) {
    state.touched = true;
    if (mosaic.moving) {
      moveItem(direction);
      return;
    }
    if (state.zone === "hero") {
      if (direction === "down" && usable().length) focus({ zone: "rows", rowKey: usable()[0].key });
      else if (direction === "left") focus({ button: 0 });
      else if (direction === "right" && !state.button) focus({ button: 1 });
      else if (direction === "right" && slides.length > 1) turn();
      return;
    }
    const row = focusedRow();
    if (!row) return;
    const column = cards.mosaicColumn(row);
    if (direction === "left" || direction === "right") {
      const next = column + (direction === "right" ? 1 : -1);
      if (!row.items[next]) return;
      state.columns.set(row.key, next);
      focus({});
      return;
    }
    const next = usable()[usable().indexOf(row) + (direction === "down" ? 1 : -1)];
    if (next) focus({ rowKey: next.key });
    else if (direction === "up" && slides.length) focus({ zone: "hero" });
  }

  function ok() {
    state.touched = true;
    if (mosaic.moving) {
      mosaic.moving = null;
      refresh();
    } else if (state.zone === "hero") {
      const item = slides[slideAt()];
      page.open(item, state.button ? {} : { playOnLoad: true });
    } else {
      const row = focusedRow();
      if (row) page.open(row.items[cards.mosaicColumn(row)]);
    }
  }

  function hold() {
    const row = focusedRow();
    if (state.zone !== "rows" || !row || mosaic.moving) return false;
    const item = row.items[cards.mosaicColumn(row)];
    clearTimeout(page.timers.open);
    const items = customiseItems({
      row,
      item,
      allRows,
      scopes,
      customising: mosaic.customising,
      set: (scope, key, hide) => {
        Customise.setHidden(scope, key, hide);
        mosaic.customising = mosaic.customising || hide;
        refresh();
      },
      start: (moving) => {
        mosaic.customising = true;
        mosaic.moving = moving;
        refresh();
      },
      more: () => page.moreOptions(item)
    }).map((entry) => ({
      ...entry,
      run: () => {
        page.closeMenu();
        entry.run();
      }
    }));
    page.showMenu(
      openCustomiseMenu(shell, focusedCard(), item.name, items, () => page.closeMenu())
    );
    return true;
  }

  function back() {
    if (mosaic.moving) mosaic.moving = null;
    else if (mosaic.customising) mosaic.customising = false;
    else return false;
    refresh();
    return true;
  }

  refresh();
  waitToTurn();
  return { refresh, redraw: update, move, ok, hold, back };
}
