// A collection as tabs over a grid of posters, with details of the one in focus beside them. A page of matches gets the
// match panel and, when it's the only list, a competition picker; a page of channels has no panel, so more fit across.
import { BrowseDetails } from "../../core/browse/browseDetails.js";
import { Customise } from "../../core/customise/customise.js";
import { toChannel } from "../../core/live/liveChannels.js";
import { LiveGuide, nowSeconds } from "../../core/live/liveGuide.js";
import { LiveMatch } from "../../core/live/liveMatch.js";
import { showUpdateToast } from "../components/updateBanner.js";
import { isTitleItemWatched } from "../components/watchedTitleBadge.js";
import { openCustomiseMenu } from "./mosaicCustomise.js";
import { gridLayout, gridMove, gridWindow, tabScroll, tabsHeight } from "./mosaicFolderModel.js";
import { drawMatchPanel, drawMatchTile } from "./mosaicMatch.js";
import { drawTitlePanel, element, icon, image } from "./mosaicPosters.js";
import { scrollTo } from "./mosaicSearchModel.js";

const REST_MS = 140;
const DETAILS_MS = 120;
const DETAILS_LOAD_MS = 300;
const ALL = "All";

export function createFolderTabs(page, state) {
  Object.assign(state, {
    zone: "tabs",
    tab: "",
    at: {},
    competition: "",
    touched: false,
    ...state
  });
  const { shell, data, folder } = page;
  const cards = new Map();
  let customising = false;
  let moving = null;
  let shown = { items: [], layout: gridLayout(false), matches: new Map() };
  let bars = [];

  const panel = element("mosaic-search-panel", shell);
  const heading = element("mosaic-folder-heading", panel);
  const about = element("mosaic-folder-about", panel);
  const main = element("mosaic-folder-main", shell);
  const wideTitle = element("mosaic-folder-wide-title", main);
  const bar = element("mosaic-folder-bar", main);
  const barTrack = element("mosaic-folder-bar-track", bar);
  const view = element("mosaic-folder-view", main);
  const track = element("mosaic-search-track", view);
  const message = element("mosaic-folder-message", main);
  let titled = null;

  const tabsScope = `folder:${folder.id}:tabs`;
  const allTabs = () => data.tabs();
  const movingTab = () => moving?.tab || "";
  const shownTabs = () => {
    const tabs = Customise.apply(tabsScope, allTabs(), ({ id }) => id, Boolean(movingTab()));
    return tabs.length ? tabs : allTabs();
  };
  const current = () => shownTabs().find(({ key }) => key === state.tab) || shownTabs()[0];
  const gridScope = () => `folder:${folder.id}:${current()?.id}`;
  const at = () => Math.min(state.at[state.tab] || 0, Math.max(0, shown.items.length - 1));

  // ---- What's showing ----

  /** The titles of the tab, as customised, and how to lay them out. */
  function arrange() {
    const tab = current();
    if (!tab) return;
    state.tab = tab.key;
    const matches = new Map();
    tab.items.forEach((item) => {
      const match = LiveMatch.of(item);
      if (match) matches.set(item.id, match);
    });
    const names = [...new Set([...matches.values()].map(({ competition }) => competition))];
    const competitions = allTabs().length <= 1 ? names.filter(Boolean) : [];
    if (!competitions.includes(state.competition)) state.competition = "";
    const picked = state.competition
      ? tab.items.filter(({ id }) => matches.get(id)?.competition === state.competition)
      : tab.items;
    const items = Customise.apply(gridScope(), picked, ({ id }) => id, customising);
    const channels =
      items.length > 0 && items.every((item) => !matches.has(item.id) && page.isLive(item));
    const crests = [...matches.values()].flatMap((match) => [match.homeCrest, match.awayCrest]);
    shown = { items, matches, channels, layout: gridLayout(channels), crest: commonest(crests) };
    bars =
      allTabs().length > 1
        ? shownTabs().map((one) => ({ key: one.key, id: one.id, label: one.label, tab: one }))
        : competitions.length > 1
          ? [ALL, ...competitions].map((label) => ({ key: label === ALL ? "" : label, label }))
          : [];
    if (state.zone === "tabs" && !bars.length) state.zone = "grid";
  }

  const selectedBar = () => {
    const key = allTabs().length > 1 ? state.tab : state.competition;
    return Math.max(
      0,
      bars.findIndex((one) => one.key === key)
    );
  };

  function drawFrame() {
    const { channels, crest } = shown;
    shell.classList.toggle("is-channels", Boolean(channels));
    const signature = `${Boolean(channels)}|${crest}`;
    if (titled !== signature) {
      titled = signature;
      heading.innerHTML = "";
      wideTitle.innerHTML = "";
      page.drawTitle(channels ? wideTitle : heading, crest);
    }
    barTrack.innerHTML = "";
    bars.forEach(({ id, label }) => {
      const pill = element("mosaic-search-pill", barTrack, label);
      if (id && movingTab() && Customise.isHidden(tabsScope, id)) {
        icon("visibility_off", element("mosaic-hidden-mark", pill));
      }
      pill.classList.toggle("is-moving", Boolean(id) && movingTab() === id);
    });
    bar.classList.toggle("is-empty", !bars.length);
    const top = (channels ? 96 : 0) + (bars.length ? tabsHeight : 8);
    bar.style.top = `${channels ? 96 : 0}px`;
    view.style.top = `${top}px`;
    view.style.height = `${shown.layout.bottom - top}px`;
    message.style.top = `${top + 16}px`;
    const tab = current();
    const waiting = !shown.items.length && (tab?.loading ?? true);
    if (shown.items.length || waiting) message.textContent = "";
    else message.textContent = tab?.error || "Nothing here yet.";
    shown.viewHeight = shown.layout.bottom - top;
    shown.waiting = waiting;
  }

  function clearCards() {
    cards.forEach((node) => node.remove());
    cards.clear();
  }

  function createCard(index) {
    const { layout, items, matches, channels } = shown;
    const item = items[index];
    const node = element("mosaic-search-poster mosaic-folder-card", track);
    node.style.width = `${layout.width}px`;
    node.style.height = `${layout.height}px`;
    node.style.left = `${8 + (index % layout.columns) * layout.stepX}px`;
    node.style.top = `${12 + Math.floor(index / layout.columns) * layout.stepY}px`;
    if (!item) {
      node.classList.add("is-coming");
      return node;
    }
    const match = matches.get(item.id);
    if (match) drawMatchTile(node, match);
    else if (channels) drawChannel(node, item);
    else if (item.poster) image(item.poster, node);
    else element("mosaic-search-poster-name", node, item.name);
    if (!match && page.watched && isTitleItemWatched(item, page.watched)) icon("check", node);
    if (customising && Customise.isHidden(gridScope(), item.id)) {
      icon("visibility_off", element("mosaic-hidden-mark", node));
    }
    if (moving?.item === item.id) node.classList.add("is-moving");
    return node;
  }

  function update() {
    if (!shown.viewHeight) return;
    const { items, layout, viewHeight, waiting } = shown;
    const inBar = state.zone === "tabs";
    const selected = selectedBar();
    [...barTrack.children].forEach((node, index) => {
      node.classList.toggle("is-selected", index === selected);
      node.classList.toggle("is-focused", inBar && index === selected);
    });
    const pill = barTrack.children[selected];
    if (pill) {
      const left = tabScroll(
        pill.offsetLeft,
        pill.offsetWidth,
        bar.clientWidth,
        barTrack.scrollWidth
      );
      barTrack.style.transform = `translate3d(${-left}px, 0, 0)`;
    }
    const focused = at();
    const count = waiting ? layout.columns * 2 : items.length;
    const rows = Math.ceil(count / layout.columns);
    const row = Math.floor(focused / layout.columns);
    const top = scrollTo(row * layout.stepY, viewHeight, rows * layout.stepY + 60);
    track.style.transform = `translate3d(0, ${-top}px, 0)`;
    const [first, last] = gridWindow(layout, top, viewHeight, count);
    cards.forEach((node, index) => {
      if (index >= first && index <= last) return;
      node.remove();
      cards.delete(index);
    });
    for (let index = first; index <= last; index += 1) {
      if (!cards.has(index)) cards.set(index, createCard(index));
      cards.get(index).classList.toggle("is-focused", !inBar && !waiting && index === focused);
    }
    page.colourPage(items[inBar ? 0 : focused]);
    showAbout(items[inBar ? 0 : focused]);
    const tab = current();
    if (tab?.hasMore && focused >= items.length - layout.columns * 2) data.loadMore(tab);
  }

  function showAbout(item) {
    if (!item || shown.channels) {
      about.innerHTML = "";
      return;
    }
    const match = shown.matches.get(item.id);
    if (match) {
      clearTimeout(page.timers.details);
      const programme = LiveMatch.programme(match);
      drawMatchPanel(about, match, Boolean(programme && LiveGuide.hasReminder(item.id, programme)));
      return;
    }
    page.after("details", DETAILS_MS, () => {
      drawTitlePanel(about, item, BrowseDetails.preview(item));
      if (BrowseDetails.has(item)) return;
      page.after("details", DETAILS_LOAD_MS - DETAILS_MS, async () => {
        const token = page.mountToken;
        const details = await BrowseDetails.load(item);
        const now = shown.items[state.zone === "tabs" ? 0 : at()];
        if (token === page.mountToken && now?.id === item.id) drawTitlePanel(about, item, details);
      });
    });
  }

  function refresh() {
    const before = shown.items[at()]?.id;
    arrange();
    // Focus goes to the posters as soon as there are some, unless the remote has been used.
    if (!state.touched && shown.items.length) state.zone = "grid";
    const now = shown.items.findIndex(({ id }) => id === before);
    if (now >= 0) state.at[state.tab] = now;
    if (state.zone === "grid" && !shown.items.length && bars.length) state.zone = "tabs";
    drawFrame();
    clearCards();
    update();
    page.showHints(customising || Boolean(movingTab()), moving && { itemKey: "sideways" });
  }

  // ---- Moving about ----

  function pickBar(index) {
    const next = bars[index];
    if (!next) return;
    if (next.tab) state.tab = next.key;
    else {
      state.competition = next.key;
      state.at[state.tab] = 0;
    }
    customising = false;
    update();
    page.after("rest", REST_MS, refresh);
  }

  function moveItem(direction) {
    const { items, layout } = shown;
    if (movingTab()) {
      const step = { left: -1, right: 1 }[direction];
      const keys = shownTabs().map(({ id }) => id);
      if (step && Customise.move(tabsScope, keys, movingTab(), step)) refresh();
      return;
    }
    const from = items.findIndex(({ id }) => id === moving.item);
    const step = { left: -1, right: 1, up: -layout.columns, down: layout.columns }[direction];
    const to = Math.max(0, Math.min(items.length - 1, from + step));
    const keys = items.map(({ id }) => id);
    if (from >= 0 && to !== from && Customise.move(gridScope(), keys, moving.item, to - from))
      refresh();
  }

  function move(direction, repeat) {
    state.touched = true;
    if (moving) {
      moveItem(direction);
      return;
    }
    if (state.zone === "tabs") {
      if (direction === "down" && shown.items.length) {
        state.zone = "grid";
        update();
      } else if (direction === "left") pickBar(selectedBar() - 1);
      else if (direction === "right") pickBar(selectedBar() + 1);
      return;
    }
    const next = gridMove(at(), shown.items.length, shown.layout.columns, direction);
    if (next !== null) {
      state.at[state.tab] = next;
      update();
    } else if (direction === "up" && bars.length && !repeat) {
      state.zone = "tabs";
      update();
    }
  }

  function ok() {
    state.touched = true;
    if (moving) {
      moving = null;
      refresh();
      return;
    }
    if (state.zone === "tabs") {
      if (!shown.items.length) return;
      state.at[state.tab] = 0;
      state.zone = "grid";
      update();
      return;
    }
    const item = shown.items[at()];
    if (!item) return;
    const match = shown.matches.get(item.id);
    const programme = match && !match.live && LiveMatch.programme(match);
    if (!programme || programme.start <= nowSeconds()) {
      page.open(item);
      return;
    }
    // Not on yet: OK sets a reminder, or clears it. At kick-off the app switches over.
    const set = LiveGuide.toggleReminder(toChannel(item), programme);
    showUpdateToast(
      set
        ? `Reminder set: ${match.title}. Mosaic will switch over when it starts.`
        : `Reminder removed: ${match.title}`
    );
    update();
  }

  // ---- Hold OK ----

  function openMenu(node, title, entries) {
    const items = entries.filter(Boolean).map((entry) => ({
      ...entry,
      run: () => {
        page.closeMenu();
        entry.run();
      }
    }));
    page.showMenu(openCustomiseMenu(shell, node, title, items, () => page.closeMenu()));
    return true;
  }

  const hideEntry = (scope, key, done) => {
    const hidden = Customise.isHidden(scope, key);
    return {
      icon: hidden ? "visibility" : "visibility_off",
      label: hidden ? "Show" : "Hide",
      run: () => {
        Customise.setHidden(scope, key, !hidden);
        done(!hidden);
      }
    };
  };

  function holdTab() {
    const { id, label, tab } = bars[selectedBar()];
    if (!tab) return false;
    return openMenu(barTrack.children[selectedBar()], label, [
      hideEntry(tabsScope, id, refresh),
      {
        icon: "open_with",
        label: "Move",
        run: () => {
          moving = { tab: id };
          refresh();
        }
      },
      Customise.hiddenCount(tabsScope) > 0 && {
        icon: "visibility",
        label: "Show hidden items",
        run: () => {
          allTabs().forEach((one) => Customise.setHidden(tabsScope, one.id, false));
          refresh();
        }
      }
    ]);
  }

  function hold() {
    if (moving) return false;
    if (state.zone === "tabs") return holdTab();
    const item = shown.items[at()];
    if (!item) return false;
    const customise = (change) => {
      customising = true;
      moving = change;
      refresh();
    };
    return openMenu(cards.get(at()), item.name, [
      hideEntry(gridScope(), item.id, (hidden) => {
        customising = customising || hidden;
        refresh();
      }),
      { icon: "open_with", label: "Move", run: () => customise({ item: item.id }) },
      !customising &&
        Customise.hiddenCount(gridScope()) > 0 && {
          icon: "visibility",
          label: "Show hidden items",
          run: () => customise(null)
        },
      { icon: "more_horiz", label: "More options", run: () => page.moreOptions(item) }
    ]);
  }

  /** Back drops what's being moved, leaves customising, goes to the tabs, and then leaves the page. */
  function back() {
    if (moving) moving = null;
    else if (customising) customising = false;
    else if (state.zone === "grid" && bars.length) {
      state.zone = "tabs";
      state.touched = true;
      update();
      return true;
    } else return false;
    refresh();
    return true;
  }

  refresh();
  const redraw = () => {
    clearCards();
    update();
  };
  return { refresh, redraw, move, ok, hold, back };
}

/** The crest in most of a club's matches, for the title of its page. */
function commonest(crests) {
  const counts = new Map();
  crests.filter(Boolean).forEach((crest) => counts.set(crest, (counts.get(crest) || 0) + 1));
  const [crest, count] = [...counts].sort((a, b) => b[1] - a[1])[0] || ["", 0];
  return count >= 2 ? crest : "";
}

/** The add-on's channel poster is a whole picture; its bare logo fits a small tile better. */
function drawChannel(node, item) {
  node.classList.add("is-channel");
  const poster = String(item.poster || "");
  const logo = poster.includes("/channel.svg?")
    ? poster.replace("/channel.svg?", "/channel-logo.svg?")
    : item.logo || poster;
  const box = element("mosaic-folder-logo", node);
  if (logo) image(logo, box);
  element("mosaic-folder-channel", node, item.name);
}
