// Mosaic's Watchlist: every title in a bin, laid out like the Android app's (ui/screens/library/LibraryScreen.kt).
// Only posters near the screen exist, and everything moves with transforms.
import { sortOf, SORTS } from "../../core/bins/bins.js";
import { mapWithConcurrency } from "../../core/network/mapWithConcurrency.js";
import { binsRepository } from "../../data/repository/binsRepository.js";
import { metaRepository } from "../../data/repository/metaRepository.js";
import { watchedItemsRepository } from "../../data/repository/watchedItemsRepository.js";
import { buildWatchedTitleIdSet, isTitleItemWatched } from "../components/watchedTitleBadge.js";
import { Router } from "../navigation/routerState.js";
import { createHoldMenu } from "./mosaicHoldMenu.js";
import { mosaicPage } from "./mosaicPage.js";
import { element, icon, image } from "./mosaicPosters.js";
import { movePoster } from "./mosaicSearchModel.js";
import {
  COLUMN,
  COLUMNS,
  FILTERS,
  GRID_TOP,
  ROW,
  arrange,
  scrollFor,
  shownTitles
} from "./mosaicWatchlistModel.js";

const FRESHEN_AT_ONCE = 4;
const SORT_PILL = FILTERS.length;
const fresh = new Map();

export const MosaicWatchlistScreen = {
  ...mosaicPage({ route: "library", action: "gotoLibrary" }),

  async mount(params = {}, { isBackNavigation = false } = {}) {
    if (!isBackNavigation || !this.state)
      this.state = { zone: "titles", filter: "all", sort: "recent", pill: 0, at: 0, key: "" };
    const token = this.openPage("mosaic-watchlist");
    this.titles = null;
    this.shown = [];
    this.cards = new Map();
    this.draw();
    const [{ titles, sort }, watched] = await Promise.all([
      binsRepository.watchlist(),
      watchedItemsRepository.getAll(5000).catch(() => [])
    ]);
    if (token !== this.mountToken) return;
    this.watched = buildWatchedTitleIdSet(watched);
    this.titles = titles.map((title) => ({ ...title, ...fresh.get(title.key) }));
    this.state.sort = sort;
    this.arrange();
    this.freshen(token);
  },

  // ---- The page ----

  draw() {
    const head = element("mosaic-page-title", this.page);
    element("mosaic-star", head);
    element("", head, "Watchlist");
    this.count = element("mosaic-page-count", head);
    const pills = element("mosaic-pills", this.page);
    this.pills = FILTERS.map(({ label }) => element("mosaic-pill", pills, label));
    const sort = element("mosaic-pill is-sort", pills);
    element("mosaic-pill-hint", sort, "Sort");
    this.sortLabel = element("", sort);
    icon("keyboard_arrow_down", sort, "mosaic-pill-icon");
    this.pills.push(sort);
    this.empty = element("mosaic-page-empty", this.page);
  },

  /** The titles for the filter and sort in use, keeping focus on the same one. */
  arrange() {
    const { filter, sort, key } = this.state;
    this.shown = arrange(this.titles, filter, sort);
    const at = this.shown.findIndex((title) => title.key === key);
    this.state.at = at < 0 ? Math.min(this.state.at, Math.max(0, this.shown.length - 1)) : at;
    if (this.state.zone === "titles" && !this.shown.length) this.state.zone = "pills";
    this.cards.forEach((node) => node.remove());
    this.cards.clear();
    const { length } = this.titles;
    this.count.textContent = `${length} ${length === 1 ? "title" : "titles"}`;
    this.sortLabel.textContent = sortOf({ sort }).label;
    this.empty.innerHTML = "";
    if (!this.shown.length) {
      element("mosaic-page-empty-title", this.empty, "This bin is empty");
      element("", this.empty, "Open any title and use its Bin button to add it here.");
    }
    this.update();
  },

  update() {
    if (!this.titles) return;
    const { zone, pill, at, filter } = this.state;
    const inTitles = zone === "titles";
    this.pills.forEach((node, index) => {
      node.classList.toggle("is-focused", zone === "pills" && index === pill);
      node.classList.toggle("is-selected", FILTERS[index]?.id === filter);
    });
    const top = zone === "pills" ? 0 : scrollFor(at, this.shown.length);
    this.page.style.transform = `translate3d(0, ${-top}px, 0)`;
    const [first, last] = shownTitles(top, this.shown.length);
    this.cards.forEach((node, index) => {
      if (index >= first && index <= last) return;
      node.remove();
      this.cards.delete(index);
    });
    for (let index = first; index <= last; index += 1) {
      if (!this.cards.has(index)) this.cards.set(index, this.createCard(index));
      this.cards.get(index).classList.toggle("is-focused", inTitles && index === at);
    }
    this.colourPage(this.shown[inTitles ? at : 0]);
  },

  createCard(at) {
    const title = this.shown[at];
    const node = element("mosaic-title", this.page);
    node.style.left = `${196 + (at % COLUMNS) * COLUMN}px`;
    node.style.top = `${GRID_TOP + Math.floor(at / COLUMNS) * ROW}px`;
    const poster = element("mosaic-title-poster", node);
    if (title.poster) image(title.poster, poster);
    else element("mosaic-search-poster-name", poster, title.name);
    if (isTitleItemWatched(title, this.watched)) icon("check", poster, "mosaic-title-watched");
    element("mosaic-title-name", node, title.name);
    return node;
  },

  /** What the add-ons say about the titles now, once while the app is open. The saved list itself isn't touched. */
  async freshen(token) {
    const wanted = this.titles.filter(({ key }) => !fresh.has(key));
    let found = false;
    await mapWithConcurrency(wanted, FRESHEN_AT_ONCE, async ({ key, id, type }) => {
      if (token !== this.mountToken) return;
      const result = await metaRepository.getMetaFromAllAddons(type, id).catch(() => null);
      if (result?.status !== "success") return;
      const { name, poster, background } = result.data;
      const facts = Object.entries({ name, poster, background }).filter(([, value]) => value);
      fresh.set(key, Object.fromEntries(facts));
      found = true;
    });
    if (!found || token !== this.mountToken) return;
    const before = JSON.stringify(this.titles);
    this.titles = this.titles.map((title) => ({ ...title, ...fresh.get(title.key) }));
    if (JSON.stringify(this.titles) !== before) this.arrange();
  },

  // ---- Moving about ----

  enter() {
    this.setZone(this.shown.length ? "titles" : "pills");
  },

  focusTitle(at) {
    this.state.at = at;
    this.state.key = this.shown[at]?.key || "";
    this.update();
  },

  move(direction, repeat) {
    const { zone, pill, at } = this.state;
    if (zone === "pills") {
      if (direction === "down" && this.shown.length) {
        this.state.at = 0;
        this.setZone("titles");
        this.focusTitle(0);
      } else if (direction === "left" && !pill && !repeat) this.setZone("menu");
      else if (direction === "left" || direction === "right") {
        this.state.pill = Math.max(0, Math.min(SORT_PILL, pill + (direction === "right" ? 1 : -1)));
        this.update();
      }
      return;
    }
    const next = movePoster(at, this.shown.length, direction);
    if (next !== null) this.focusTitle(next);
    else if (direction === "left" && !repeat) this.setZone("menu");
    else if (direction === "up" && !repeat) this.setZone("pills");
  },

  okPressed() {
    const { zone, pill } = this.state;
    if (!this.titles) return;
    if (zone === "titles") this.openTitle();
    else if (pill === SORT_PILL) this.openSort();
    else {
      this.state.filter = FILTERS[pill].id;
      this.arrange();
    }
  },

  openSort() {
    const pill = this.pills[SORT_PILL];
    this.menu = createHoldMenu(this.shell, {
      items: SORTS.map(({ id, label }) => ({
        icon: "sort",
        label,
        checked: id === this.state.sort,
        run: () => {
          this.closeMenu();
          binsRepository.setSort(id);
          this.state.sort = id;
          this.state.at = 0;
          this.state.key = "";
          this.arrange();
        }
      })),
      style: { left: `${pill.offsetLeft + 196}px`, top: "228px" }
    });
  },

  openTitle() {
    const title = this.shown[this.state.at];
    if (!title) return;
    this.state.key = title.key;
    binsRepository.viewed(title.key);
    Router.navigate("detail", {
      itemId: title.id,
      itemType: title.type || "movie",
      fallbackTitle: title.name,
      fallbackPoster: title.poster,
      fallbackBackground: title.background,
      addonBaseUrl: title.addonBaseUrl
    });
  }
};
