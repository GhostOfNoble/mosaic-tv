// Mosaic's Search page, laid out and behaving like the Android app's (ui/screens/genres/GenresScreen.kt and
// ui/screens/search/KeyboardSearchScreen.kt). It opens on Trending and the genres; OK on the search box brings up the
// keyboard. Resting on a row shows its posters, and moving into them swaps the lists for details of the one in focus.
//
// Only posters near the screen exist, and everything moves with transforms.
import { BrowseDetails } from "../../core/browse/browseDetails.js";
import { BrowseRepository, isUsedUp, requestKey } from "../../core/browse/browseRepository.js";
import { mergeResults } from "../../core/browse/searchMerge.js";
import { LayoutPreferences } from "../../data/local/layoutPreferences.js";
import { SearchHistoryStore } from "../../data/local/searchHistoryStore.js";
import { addonRepository } from "../../data/repository/addonRepository.js";
import { catalogRepository } from "../../data/repository/catalogRepository.js";
import { watchedItemsRepository } from "../../data/repository/watchedItemsRepository.js";
import { Platform } from "../../platform/index.js";
import {
  activateLegacySidebarAction,
  getSidebarProfileState,
  renderRootSidebar,
  setLegacySidebarExpanded
} from "../components/sidebarNavigation.js";
import { buildWatchedTitleIdSet, isTitleItemWatched } from "../components/watchedTitleBadge.js";
import { focusWithoutScroll } from "../navigation/focusWithoutScroll.js";
import { Router } from "../navigation/routerState.js";
import { ScreenUtils } from "../navigation/screen.js";
import { buildSearchTargets } from "../screens/search/searchCatalogTargets.js";
import {
  COLUMNS,
  KEYBOARDS,
  MODES,
  ROW,
  comingOn,
  entryRows,
  genreRows,
  moveKey,
  movePoster,
  requestFor,
  scrollTo,
  shownPosters,
  typeKey
} from "./mosaicSearchModel.js";

const REST_MS = 220;
const PREFETCH_MS = 350;
const SEARCH_MS = 350;
const KEYWORDS_MS = 300;
const RESULTS_MS = 150;
const DETAILS_MS = 120;
const DETAILS_LOAD_MS = 300;
const HOLD_MS = 500;
const ADDON_MS = 15_000;
const MIN_QUERY = 2;
const MAX_SUGGESTIONS = 12;
const MAX_RECENT = 5;
const LIST_ROW = 68;
const LIST_VIEW = 852;
const GRID_VIEW = 876;
const DIRECTIONS = { 37: "left", 38: "up", 39: "right", 40: "down" };
const BROWSING = new Set(["box", "pills", "genres"]);

function element(className, parent = null, text = "") {
  const node = document.createElement("div");
  node.className = className;
  if (text) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

function icon(name, parent) {
  const node = element("mosaic-search-icon material-icons", parent, name);
  node.setAttribute("aria-hidden", "true");
  return node;
}

function image(src, parent, className = "") {
  const node = document.createElement("img");
  node.className = className;
  node.alt = "";
  node.decoding = "async";
  node.addEventListener("error", () => node.remove());
  node.src = src;
  parent.appendChild(node);
  return node;
}

/** A tiny copy of a TMDB picture: its colours are all that's wanted. */
const small = (url) => String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)\w+\//, "$1w92/");

const inTime = (work, ms, onLate) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => {
      onLate();
      resolve(null);
    }, ms);
    work.then(resolve, () => resolve(null)).then(() => clearTimeout(timer));
  });

const emptyGrid = () => ({ items: [], next: null, status: "loading", at: 0, more: false });

const freshState = () => ({
  zone: "genres",
  mode: "all",
  genre: 0,
  entry: 0,
  query: "",
  keyword: null,
  filter: "all",
  typing: false,
  page: "letters",
  key: { row: 0, at: 0 },
  pill: 0,
  row: 0,
  browse: emptyGrid(),
  results: emptyGrid()
});

export const MosaicSearchScreen = {
  getRouteStateKey: () => "search",

  async mount(params = {}, { isBackNavigation = false } = {}) {
    this.container = document.getElementById("search");
    ScreenUtils.show(this.container);
    this.mountToken = (this.mountToken || 0) + 1;
    const token = this.mountToken;
    const returning = isBackNavigation && this.state;
    if (!returning) this.state = freshState();
    this.timers = {};
    this.lists = [];
    this.found = this.found || [];
    this.keywords = (returning && this.keywords) || [];
    this.ranked = (returning && this.ranked) || [];
    this.cards = new Map();
    this.genres = genreRows(this.state.mode);
    this.entries = entryRows(this.genres[this.state.genre]);
    this.modes = MODES.filter(({ mode }) => mode !== "anime" || BrowseRepository.usesTmdb());
    this.draw();

    getSidebarProfileState()
      .then((profile) => {
        if (token !== this.mountToken) return;
        this.profile = profile;
        this.drawMenu();
      })
      .catch(() => {});
    this.loadWatched(token);
    if (returning) {
      // Something that was still on its way when the title was opened is asked for again.
      if (this.state.browse.status === "loading") this.loadBrowse(0);
      if (this.searching() && this.state.results.status === "loading")
        this.search(this.state.query);
      return;
    }
    this.loadBrowse(0);
    if (params.query) this.setQuery(String(params.query));
  },

  cleanup() {
    this.mountToken += 1;
    Object.values(this.timers).forEach((timer) => clearTimeout(timer));
    this.stopSearch();
    this.container.innerHTML = "";
    this.shell = null;
    this.cards.clear();
    ScreenUtils.hide(this.container);
  },

  after(name, ms, work) {
    clearTimeout(this.timers[name]);
    this.timers[name] = setTimeout(work, ms);
  },

  async loadWatched(token) {
    const items = await watchedItemsRepository.getAll(5000).catch(() => []);
    if (token !== this.mountToken) return;
    this.watched = buildWatchedTitleIdSet(items);
    this.drawPosters();
  },

  // ---- What's showing ----

  /** The page of someone looking for a title, rather than the genres. */
  searching() {
    const { typing, query, keyword } = this.state;
    return Boolean(typing || query || keyword);
  },

  showsResults() {
    return !this.state.keyword && this.state.query.trim().length >= MIN_QUERY;
  },

  grid() {
    return this.showsResults() ? this.state.results : this.state.browse;
  },

  request() {
    const { mode, genre, entry, keyword, filter } = this.state;
    if (keyword) return { mode: filter, keyword };
    if (this.searching()) return { mode: "all", trending: "day" };
    return requestFor(mode, this.genres[genre], this.entries[entry]);
  },

  // ---- The page ----

  draw() {
    this.container.innerHTML = "";
    const shell = element("home-shell mosaic-search", this.container);
    shell.tabIndex = -1;
    this.shell = shell;
    this.wash = element("mosaic-search-wash", shell);
    const head = element("mosaic-page-title mosaic-search-title", shell);
    element("mosaic-star", head);
    element("mosaic-search-name", head, "Search");
    this.box = element("mosaic-search-box", head);
    this.pills = element("mosaic-search-pills", head);
    this.pillNodes = this.modes.map(({ label }) =>
      element("mosaic-search-pill", this.pills, label)
    );
    this.first = this.createList("mosaic-search-first");
    this.second = this.createList("mosaic-search-second");
    this.panel = element("mosaic-search-panel", shell);
    const grid = element("mosaic-search-grid", shell);
    this.heading = element("mosaic-search-heading", grid);
    this.message = element("mosaic-search-message", grid);
    this.view = element("mosaic-search-view", grid);
    this.track = element("mosaic-search-track", this.view);
    this.keyboard = element("mosaic-search-keyboard", shell);
    this.drawMenu();
    this.drawLists();
    this.drawKeyboard();
    this.drawGrid();
    this.update();
    focusWithoutScroll(shell);
  },

  createList(className) {
    const panel = element(`mosaic-search-list ${className}`, this.shell);
    const view = element("mosaic-search-list-view", panel);
    return { panel, track: element("mosaic-search-track", view), nodes: [] };
  },

  drawMenu() {
    const focused = this.shell.querySelector(".root-sidebar .focused")?.dataset.action;
    this.shell.querySelector(".root-sidebar")?.remove();
    this.shell.insertAdjacentHTML(
      "beforeend",
      renderRootSidebar({
        selectedRoute: "search",
        profile: this.profile,
        layout: LayoutPreferences.get(),
        expanded: this.state.zone === "menu"
      })
    );
    if (focused) this.shell.querySelector(`[data-action="${focused}"]`)?.classList.add("focused");
  },

  fillList(list, rows) {
    list.track.innerHTML = "";
    list.nodes = rows.map(({ label, heading }) => {
      if (heading) return element("mosaic-search-row is-heading", list.track, label);
      const node = element("mosaic-search-row", list.track);
      element("mosaic-search-row-name", node, label);
      element("mosaic-star", node);
      return node;
    });
  },

  drawLists() {
    if (this.searching()) {
      this.rows = this.searchRows();
      this.state.row = this.rowNear(this.state.row);
      this.fillList(this.first, this.rows);
      return;
    }
    this.fillList(this.first, this.genres);
    this.fillList(this.second, this.entries);
  },

  /** Beside the results: which kind to show and what else to try. Before anything is typed: what was looked for. */
  searchRows() {
    const { query, keyword, filter } = this.state;
    const rows = [];
    if (!query.trim() && !keyword) {
      const recent = SearchHistoryStore.list().slice(0, MAX_RECENT);
      if (recent.length) rows.push({ label: "Recent", heading: true });
      recent.forEach((label) => rows.push({ label, pick: () => this.pickText(label) }));
      return rows;
    }
    if (keyword || this.showsResults()) {
      rows.push({ label: "Show results for", heading: true });
      ["all", "movies", "shows"].forEach((mode) => {
        const { label } = MODES.find((entry) => entry.mode === mode);
        rows.push({ label, selected: filter === mode, pick: () => this.setFilter(mode) });
      });
    }
    if (!this.keywords.length) return rows;
    const words = BrowseRepository.usesTmdb();
    rows.push({ label: words ? "Suggested Keywords" : "Suggestions", heading: true });
    this.keywords.slice(0, MAX_SUGGESTIONS).forEach((entry) => {
      rows.push({
        label: entry.label,
        selected: words && entry.id === keyword?.id,
        pick: () => (words ? this.setKeyword(entry) : this.pickText(entry.label))
      });
    });
    return rows;
  },

  /** The row itself, or the nearest one that can have focus. */
  rowNear(at) {
    const usable = this.rows.map((_, index) => index).filter((index) => !this.rows[index].heading);
    return usable.find((index) => index >= at) ?? usable[usable.length - 1] ?? -1;
  },

  drawKeyboard() {
    this.keyboard.innerHTML = "";
    this.keyNodes = KEYBOARDS[this.state.page].map((row) => {
      const line = element("mosaic-search-keys", this.keyboard);
      return row.map((key) => {
        const node = element("mosaic-search-key", line, key.char || key.label || "");
        node.style.width = `${key.span * 60 - 7}px`;
        if (key.icon) icon(key.icon, node);
        if (key.action === "page") node.classList.add("is-small");
        return node;
      });
    });
  },

  /** Classes for where focus is; the styles place each part from them. */
  update() {
    const { zone, typing, query, genre, entry, mode, pill, key, row } = this.state;
    const searching = this.searching();
    const classes = this.shell.classList;
    classes.toggle("is-searching", searching);
    classes.toggle("is-typing", typing);
    classes.toggle("is-posters", zone === "posters");
    classes.toggle("is-entries", !searching && zone === "entries");

    this.box.classList.toggle("is-focused", zone === "box");
    this.box.classList.toggle("is-empty", !query);
    this.box.innerHTML = "";
    icon("search", this.box);
    if (query) element("mosaic-search-query", this.box, query).dir = "auto";
    this.pillNodes.forEach((node, at) => {
      node.classList.toggle("is-focused", zone === "pills" && at === pill);
      node.classList.toggle("is-selected", this.modes[at].mode === mode);
    });
    if (searching) {
      this.markList(this.first, row, zone === "rows", (at) => this.rows[at].selected);
      this.first.panel.classList.toggle("is-empty", !this.rows.length);
    } else {
      this.markList(this.first, genre, zone === "genres", (at) => at === genre);
      this.markList(this.second, entry, zone === "entries", (at) => at === entry);
      this.first.panel.classList.remove("is-empty");
    }
    this.keyNodes.forEach((nodes, at) =>
      nodes.forEach((node, column) => {
        const here = zone === "keys" && key.row === at && key.at === column;
        node.classList.toggle("is-focused", here);
      })
    );
    this.updatePosters();
  },

  markList(list, focused, active, isSelected) {
    list.nodes.forEach((node, at) => {
      node.classList.toggle("is-focused", active && at === focused);
      node.classList.toggle("is-selected", Boolean(isSelected(at)));
    });
    const total = list.nodes.length * LIST_ROW - 12;
    const top = scrollTo(Math.max(0, focused) * LIST_ROW, LIST_VIEW, total);
    list.track.style.transform = `translate3d(0, ${-top}px, 0)`;
    list.panel.classList.toggle("has-above", top > 0);
    list.panel.classList.toggle("has-below", top + LIST_VIEW < total);
  },

  setZone(zone) {
    this.state.zone = zone;
    this.enterWhenLoaded = false;
    const inMenu = zone === "menu";
    this.shell.querySelectorAll(".root-sidebar .focused").forEach((node) => {
      node.classList.remove("focused");
    });
    setLegacySidebarExpanded(this.shell, inMenu);
    if (inMenu) this.focusMenuItem(this.shell.querySelector('[data-action="gotoSearch"]'));
    else focusWithoutScroll(this.shell);
    this.update();
  },

  focusMenuItem(node) {
    if (!node) return;
    this.shell.querySelectorAll(".root-sidebar .focused").forEach((item) => {
      item.classList.remove("focused");
    });
    node.classList.add("focused");
    focusWithoutScroll(node);
  },

  // ---- Posters ----

  /** A new set of titles, or more of the same. */
  drawGrid() {
    const { items, status, more } = this.grid();
    const { keyword, query, genre, entry } = this.state;
    this.heading.innerHTML = "";
    let title = "";
    let subtitle = "";
    if (keyword) subtitle = keyword.label;
    else if (this.showsResults()) subtitle = `“${query.trim()}”`;
    else if (this.searching()) subtitle = BrowseRepository.usesTmdb() ? "Trending" : "Popular";
    else {
      title = this.genres[genre].label;
      subtitle = this.entries[entry].label;
    }
    if (title) element("mosaic-search-heading-title", this.heading, title);
    element("mosaic-search-heading-bar", this.heading);
    element("mosaic-search-heading-text", this.heading, subtitle);

    let text = "";
    if (!items.length && status === "failed") text = "Couldn't load these titles. OK tries again.";
    else if (!items.length && status === "ready") {
      text = this.showsResults() ? `No results for “${query.trim()}”` : "Nothing here yet.";
    }
    this.message.textContent = text;
    const waiting = !items.length && status === "loading";
    this.view.classList.toggle("is-waiting", status === "loading" && items.length > 0 && !more);
    let tail = 0;
    if (waiting) tail = 3 * COLUMNS;
    else if (more) tail = ((COLUMNS - (items.length % COLUMNS)) % COLUMNS) + COLUMNS;
    this.count = items.length + tail;
    this.drawPosters();
  },

  /** Every poster on screen again. */
  drawPosters() {
    if (!this.shell) return;
    this.cards.forEach((node) => node.remove());
    this.cards.clear();
    this.updatePosters();
  },

  updatePosters() {
    const grid = this.grid();
    const { items } = grid;
    grid.at = Math.max(0, Math.min(grid.at, items.length - 1));
    const rows = Math.ceil(this.count / COLUMNS);
    const top = scrollTo(Math.floor(grid.at / COLUMNS) * ROW, GRID_VIEW, rows * ROW + 60);
    this.track.style.transform = `translate3d(0, ${-top}px, 0)`;
    const [first, last] = shownPosters(top, GRID_VIEW, this.count);
    this.cards.forEach((node, at) => {
      if (at >= first && at <= last) return;
      node.remove();
      this.cards.delete(at);
    });
    for (let at = first; at <= last; at += 1) {
      if (!this.cards.has(at)) this.cards.set(at, this.createPoster(at, items[at]));
      const focused = this.state.zone === "posters" && at === grid.at;
      this.cards.get(at).classList.toggle("is-focused", focused);
    }
    this.colourPage(this.state.zone === "posters" ? items[grid.at] : items[0]);
    if (grid.next && last >= items.length - 2 * COLUMNS) this.loadMore();
  },

  createPoster(at, item) {
    const node = element("mosaic-search-poster", this.track);
    node.style.left = `${8 + (at % COLUMNS) * 242}px`;
    node.style.top = `${12 + Math.floor(at / COLUMNS) * ROW}px`;
    if (!item) {
      node.classList.add("is-coming");
      return node;
    }
    if (item.poster) image(item.poster, node);
    else element("mosaic-search-poster-name", node, item.name);
    if (this.watched && isTitleItemWatched(item, this.watched)) icon("check", node);
    const date = comingOn(item.released);
    if (date) element("mosaic-search-poster-date", node, date);
    return node;
  },

  /** The page takes on the colours of what's showing. */
  colourPage(item) {
    const art = small(item?.background || item?.poster);
    if (art === this.art) return;
    this.art = art;
    this.after("wash", DETAILS_MS, () => {
      this.wash.innerHTML = "";
      if (art) image(art, this.wash);
    });
  },

  showDetails() {
    const item = this.grid().items[this.grid().at];
    if (!item) return;
    this.after("details", DETAILS_MS, () => {
      this.drawPanel(item, BrowseDetails.preview(item));
      if (BrowseDetails.has(item)) return;
      this.after("details", DETAILS_LOAD_MS - DETAILS_MS, async () => {
        const token = this.mountToken;
        const details = await BrowseDetails.load(item);
        if (token !== this.mountToken) return;
        const { items, at } = this.grid();
        if (items[at]?.id === item.id) this.drawPanel(item, details);
      });
    });
  },

  drawPanel(item, details) {
    this.panel.innerHTML = "";
    const name = element("mosaic-search-panel-name", this.panel);
    if (details.logo) {
      const logo = image(details.logo, name);
      logo.addEventListener("error", () => {
        name.textContent = details.title;
      });
    } else name.textContent = details.title;
    const body = element("mosaic-search-panel-body", this.panel);
    if (item.poster) image(small(item.poster), element("mosaic-search-panel-colours", body));
    const text = element("mosaic-search-panel-text", body);
    const line = (values, between = "  ·  ") => values.filter(Boolean).join(between);
    const facts = line([details.year, details.runtime, details.ageRating]);
    if (facts) element("mosaic-search-panel-facts", text, facts);
    if (details.rating) {
      const rating = element("mosaic-search-panel-rating", text);
      element(`mosaic-search-source is-${details.source.toLowerCase()}`, rating, details.source);
      element("mosaic-search-score", rating, Number(details.rating).toFixed(1));
    }
    if (details.genres.length) element("mosaic-search-panel-genres", text, line(details.genres));
    element("mosaic-search-panel-divider", text);
    if (details.overview) element("mosaic-search-panel-overview", text, details.overview);
    if (!details.cast.length) return;
    element("mosaic-search-panel-divider", text);
    element("mosaic-search-panel-cast", text, line(details.cast, ", "));
  },

  // ---- Browsing ----

  /** The posters for what's picked. What's there stays, dimmed, until they arrive. */
  loadBrowse(rest = REST_MS) {
    const grid = this.state.browse;
    const request = this.request();
    const ready = BrowseRepository.cached(request);
    clearTimeout(this.timers.prefetch);
    this.pendingBrowse = request;
    if (ready && !rest) {
      this.showBrowse(ready);
      return;
    }
    grid.next = null;
    grid.more = false;
    grid.status = ready ? "ready" : "loading";
    this.drawGrid();
    this.after("browse", rest, async () => {
      const token = this.mountToken;
      const page = await BrowseRepository.load(request).catch((error) => {
        console.warn("Mosaic: titles did not load", error?.message);
        return null;
      });
      if (token !== this.mountToken || requestKey(request) !== requestKey(this.request())) return;
      if (page) {
        this.showBrowse(page);
        return;
      }
      Object.assign(grid, emptyGrid(), { status: "failed" });
      this.pendingBrowse = null;
      this.drawGrid();
    });
  },

  showBrowse({ items, next }) {
    clearTimeout(this.timers.browse);
    this.pendingBrowse = null;
    Object.assign(this.state.browse, {
      items,
      next: isUsedUp(next) ? null : next,
      status: "ready",
      more: false,
      at: 0
    });
    if (this.showsResults()) return;
    this.drawGrid();
    this.entered();
    if (!this.searching()) this.after("prefetch", PREFETCH_MS, () => this.prefetch());
  },

  /** The rows either side of this one, so the next step is there already. */
  async prefetch() {
    const { mode, genre, entry, zone } = this.state;
    const inGenres = BROWSING.has(zone) || zone === "menu";
    const requests = [1, -1]
      .map((step) => {
        if (!inGenres)
          return this.entries[entry + step] && [this.genres[genre], this.entries[entry + step]];
        const next = this.genres[genre + step];
        return next && [next, this.entryFor(next)];
      })
      .filter(Boolean)
      .map(([next, row]) => requestFor(mode, next, row));
    const token = this.mountToken;
    for (const request of requests) {
      if (token !== this.mountToken || this.pendingBrowse) return;
      await BrowseRepository.load(request).catch(() => {});
    }
  },

  async loadMore() {
    const grid = this.grid();
    if (grid.more || !grid.next || grid.status !== "ready") return;
    grid.more = true;
    const request = this.request();
    const token = this.mountToken;
    // Drawn on its own turn: this can be reached while the posters are being drawn.
    await Promise.resolve();
    this.drawGrid();
    const page = await BrowseRepository.load(request, grid.next).catch(() => null);
    if (requestKey(request) !== requestKey(this.request()) || !grid.more) return;
    const seen = new Set(grid.items.map(({ id, type }) => type + id));
    const fresh = (page?.items || []).filter(({ id, type }) => !seen.has(type + id));
    grid.items = [...grid.items, ...fresh];
    grid.next = page && !isUsedUp(page.next) ? page.next : null;
    grid.more = false;
    if (token === this.mountToken) this.drawGrid();
  },

  /** The same sort in another genre; a keyword belongs to its own. */
  entryFor(genre) {
    const { sort } = this.entries[this.state.entry];
    const rows = entryRows(genre);
    return rows.find((row) => sort && row.sort === sort) || rows[0];
  },

  selectGenre(at) {
    const genre = this.genres[at];
    const { label } = this.entryFor(genre);
    this.state.genre = at;
    this.entries = entryRows(genre);
    this.state.entry = this.entries.findIndex((row) => row.label === label);
    this.fillList(this.second, this.entries);
    this.loadBrowse();
    this.update();
  },

  selectEntry(at) {
    this.state.entry = at;
    this.loadBrowse();
    this.update();
  },

  selectMode(mode) {
    if (mode === this.state.mode) return;
    const { id } = this.genres[this.state.genre];
    this.state.mode = mode;
    this.genres = genreRows(mode);
    this.state.genre = this.genres.findIndex((genre) => genre.id === id);
    if (this.state.genre < 0) {
      this.state.genre = 0;
      this.state.entry = 0;
      this.entries = entryRows(this.genres[0]);
    }
    this.drawLists();
    this.loadBrowse(0);
    this.update();
  },

  // ---- Searching ----

  setQuery(query) {
    const { state } = this;
    const wasSearching = this.searching();
    const hadKeyword = state.keyword;
    state.query = query;
    if (query.trim()) state.keyword = null;
    const typed = query.trim();
    this.stopSearch();
    ["search", "keywords"].forEach((name) => clearTimeout(this.timers[name]));
    if (typed.length < MIN_QUERY) {
      state.results = emptyGrid();
      this.keywords = [];
      this.ranked = [];
      this.found = [];
    } else {
      state.results.status = "loading";
      this.after("search", SEARCH_MS, () => this.search(typed));
      this.after("keywords", KEYWORDS_MS, () => this.suggest(typed));
    }
    this.afterSearchChange(wasSearching, hadKeyword);
  },

  /** Lists and posters once the words, the keyword or the keyboard have changed. */
  afterSearchChange(wasSearching, reload) {
    if (!this.searching()) {
      this.drawLists();
      this.loadBrowse(0);
    } else {
      if (!wasSearching || reload) this.loadBrowse(0);
      this.drawLists();
      this.drawGrid();
    }
    this.update();
  },

  pickText(text) {
    this.setQuery(text);
    SearchHistoryStore.save(text);
  },

  setKeyword(keyword) {
    if (keyword?.id === this.state.keyword?.id) return;
    this.state.keyword = keyword;
    this.afterSearchChange(true, true);
  },

  setFilter(filter) {
    this.state.filter = filter;
    this.state.results.at = 0;
    this.drawLists();
    if (this.state.keyword) this.loadBrowse(0);
    else this.drawResults();
    this.update();
  },

  stopSearch() {
    this.searchRun = null;
    this.stopping?.forEach((controller) => controller.abort());
    this.stopping = new Set();
  },

  async suggest(typed) {
    const token = this.mountToken;
    const current = () => token === this.mountToken && this.state.query.trim() === typed;
    if (!BrowseRepository.usesTmdb()) return;
    BrowseRepository.searchTitles(typed)
      .then((ranked) => {
        if (!current()) return;
        this.ranked = ranked;
        this.drawResultsSoon();
      })
      .catch(() => {});
    const keywords = await BrowseRepository.searchKeywords(typed).catch(() => []);
    if (!current()) return;
    this.keywords = keywords;
    this.drawLists();
    this.update();
  },

  /** Asks every add-on that can search, and shows what each finds as it answers. */
  async search(typed) {
    const run = {};
    this.stopSearch();
    this.searchRun = run;
    const query = typed.trim();
    const addons = await addonRepository
      .getInstalledAddons({ includeMediaServers: true })
      .catch(() => []);
    if (this.searchRun !== run) return;
    const found = [];
    await Promise.all(
      buildSearchTargets(addons).map(async ({ type, ...target }, at) => {
        const controller = new AbortController();
        this.stopping.add(controller);
        const work = catalogRepository.getCatalog({
          ...target,
          type,
          skip: 0,
          extraArgs: { search: query },
          signal: controller.signal
        });
        const result = await inTime(work, ADDON_MS, () => controller.abort());
        if (this.searchRun !== run) return;
        found[at] = (result?.status === "success" && result.data.items) || [];
        this.found = found;
        if (found[at].length) this.drawResultsSoon();
      })
    );
    if (this.searchRun !== run) return;
    this.found = found;
    this.state.results.status = "ready";
    this.drawResults();
  },

  drawResultsSoon() {
    if (this.resultsTimer) return;
    this.resultsTimer = true;
    this.after("results", RESULTS_MS, () => this.drawResults());
  },

  drawResults() {
    clearTimeout(this.timers.results);
    this.resultsTimer = false;
    if (!this.shell || !this.showsResults()) return;
    const { state } = this;
    const lists = [...this.found].filter(Boolean);
    state.results.items = mergeResults(lists, state.query, state.filter, this.ranked);
    state.results.more = state.results.status === "loading" && state.results.items.length > 0;
    if (!BrowseRepository.usesTmdb()) {
      const names = new Set(state.results.items.map(({ name }) => name));
      this.keywords = [...names].slice(0, MAX_SUGGESTIONS).map((label) => ({ label }));
      this.drawLists();
      this.update();
    }
    this.drawGrid();
    if (state.zone === "posters" && !state.results.items.length) this.leavePosters();
    else if (state.zone === "posters") this.showDetails();
    this.entered();
  },

  // ---- Moving about ----

  openKeyboard() {
    const wasSearching = this.searching();
    this.state.typing = true;
    this.state.zone = "keys";
    this.afterSearchChange(wasSearching, false);
  },

  closeKeyboard(zone = "box") {
    this.state.typing = false;
    this.state.zone = zone;
    this.afterSearchChange(true, false);
  },

  /** Into the posters, or as soon as they arrive. */
  enterPosters() {
    // A row picked a moment ago whose posters are here already.
    if (this.pendingBrowse && !this.showsResults()) {
      const ready = BrowseRepository.cached(this.pendingBrowse);
      if (ready) this.showBrowse(ready);
    }
    const grid = this.grid();
    if (!this.showsResults() && grid.status === "failed") {
      this.loadBrowse(0);
      return;
    }
    const waiting = this.showsResults() ? !grid.items.length : this.pendingBrowse;
    if (waiting) {
      this.enterWhenLoaded = grid.status === "loading";
      return;
    }
    if (!grid.items.length) return;
    if (this.showsResults()) SearchHistoryStore.save(this.state.query);
    this.state.back = this.state.zone;
    this.setZone("posters");
    this.showDetails();
  },

  entered() {
    if (!this.enterWhenLoaded) return;
    this.enterWhenLoaded = false;
    this.enterPosters();
  },

  leavePosters() {
    if (!this.searching()) this.setZone("entries");
    else if (this.state.typing) this.setZone("keys");
    else this.setZone(this.state.back === "rows" && this.rows.length ? "rows" : "box");
  },

  async openPoster() {
    const { items, at } = this.grid();
    if (!items[at] || this.opening) return;
    this.opening = true;
    const token = this.mountToken;
    const item = await BrowseRepository.toOpen(items[at]).catch(() => items[at]);
    this.opening = false;
    if (token !== this.mountToken) return;
    Router.navigate("detail", {
      itemId: item.id,
      itemType: item.type || "movie",
      fallbackTitle: item.name,
      fallbackPoster: item.poster || "",
      fallbackBackground: item.background || "",
      addonBaseUrl: item.addonBaseUrl || "",
      addonId: item.addonId || "",
      addonName: item.addonName || ""
    });
  },

  onKeyDown(event) {
    if (Platform.isBackEvent(event)) {
      event.preventDefault?.();
      this.consumeBackRequest();
      return;
    }
    const code = Number(event.keyCode || 0);
    if (code !== 13 && !DIRECTIONS[code]) {
      this.typeFromKeyboard(event);
      return;
    }
    event.preventDefault?.();
    this.enterWhenLoaded = false;
    if (code === 13) this.okDown(event);
    else this.move(DIRECTIONS[code], event.repeat);
  },

  /** A real keyboard types straight into the box. */
  typeFromKeyboard({ key = "", ctrlKey, altKey, metaKey }) {
    const { zone, query } = this.state;
    if (zone === "posters" || zone === "menu" || ctrlKey || altKey || metaKey) return;
    if (key === " ") this.press({ action: "space" });
    else if ([...key].length === 1 && /[^\s!-/:-@[-`{-~]/.test(key))
      this.setQuery(query + key.toLowerCase());
  },

  okDown(event) {
    if (event.repeat || this.ok) return;
    this.ok = { held: false };
    const { zone, page, key } = this.state;
    const press = this.ok;
    if (zone !== "keys" || KEYBOARDS[page][key.row][key.at].action !== "delete") return;
    this.after("hold", HOLD_MS, () => {
      if (this.ok !== press) return;
      press.held = true;
      this.setQuery("");
    });
  },

  onKeyUp(event) {
    if (Number(event.keyCode || 0) !== 13 || !this.ok) return;
    const { held } = this.ok;
    this.ok = null;
    clearTimeout(this.timers.hold);
    if (!held) this.okPressed();
  },

  okPressed() {
    const { zone, page, key, pill, row } = this.state;
    if (zone === "menu") {
      const node = this.shell.querySelector(".root-sidebar .focused");
      if (node) activateLegacySidebarAction(node.dataset.action, "search");
    } else if (zone === "box") this.openKeyboard();
    else if (zone === "pills") this.selectMode(this.modes[pill].mode);
    else if (zone === "genres") this.setZone("entries");
    else if (zone === "entries") this.enterPosters();
    else if (zone === "rows") this.rows[row].pick();
    else if (zone === "keys") this.press(KEYBOARDS[page][key.row][key.at]);
    else this.openPoster();
  },

  press(key) {
    if (key.action === "done") {
      this.enterPosters();
      if (this.state.zone === "keys" && !this.enterWhenLoaded) this.closeKeyboard();
      return;
    }
    if (key.action === "page") {
      this.state.page = this.state.page === "letters" ? "symbols" : "letters";
      this.drawKeyboard();
      this.update();
      return;
    }
    const text = typeKey(this.state.query, key);
    if (text !== null) this.setQuery(text);
  },

  move(direction, repeat) {
    const step = direction === "down" || direction === "right" ? 1 : -1;
    const vertical = direction === "up" || direction === "down";
    const { zone } = this.state;
    if (zone === "menu") this.moveMenu(direction, vertical, step);
    else if (zone === "box") this.moveBox(direction, repeat);
    else if (zone === "pills") this.movePill(direction, vertical, step);
    else if (zone === "genres") this.moveGenre(direction, vertical, step, repeat);
    else if (zone === "entries") this.moveEntry(direction, vertical, step);
    else if (zone === "rows") this.moveSearchRow(direction, vertical, step, repeat);
    else if (zone === "keys") this.moveKeys(direction);
    else this.movePosters(direction, repeat);
  },

  moveMenu(direction, vertical, step) {
    if (direction === "right") {
      if (!this.searching()) this.setZone("genres");
      else this.setZone(this.state.typing ? "keys" : "box");
      return;
    }
    if (!vertical) return;
    const nodes = [...this.shell.querySelectorAll(".root-sidebar .focusable")];
    this.focusMenuItem(nodes[nodes.findIndex((node) => node.classList.contains("focused")) + step]);
  },

  moveBox(direction, repeat) {
    if (direction === "left" && !repeat) this.setZone("menu");
    if (this.searching()) {
      if (direction === "right") this.enterPosters();
      if (direction === "down" && this.rows.length) {
        this.state.row = this.rowNear(0);
        this.setZone("rows");
      }
      return;
    }
    if (direction === "right") {
      this.state.pill = 0;
      this.setZone("pills");
    }
    if (direction === "down") this.setZone("genres");
  },

  movePill(direction, vertical, step) {
    if (direction === "down") this.setZone("genres");
    if (vertical) return;
    if (direction === "left" && this.state.pill === 0) this.setZone("box");
    else if (this.modes[this.state.pill + step]) {
      this.state.pill += step;
      this.update();
    }
  },

  moveGenre(direction, vertical, step, repeat) {
    const next = this.state.genre + step;
    if (direction === "right") this.setZone("entries");
    else if (direction === "left") {
      if (!repeat) this.setZone("menu");
    } else if (next < 0) {
      if (!repeat) this.setZone("box");
    } else if (this.genres[next]) this.selectGenre(next);
  },

  moveEntry(direction, vertical, step) {
    const next = this.state.entry + step;
    if (direction === "right") this.enterPosters();
    else if (direction === "left") this.setZone("genres");
    else if (next < 0) this.setZone("box");
    else if (this.entries[next]) this.selectEntry(next);
  },

  moveSearchRow(direction, vertical, step, repeat) {
    if (direction === "right") this.enterPosters();
    else if (direction === "left") {
      if (!repeat) this.setZone("menu");
    } else {
      let next = this.state.row + step;
      while (this.rows[next]?.heading) next += step;
      if (next < 0) this.setZone("box");
      else if (this.rows[next]) {
        this.state.row = next;
        this.update();
      }
    }
  },

  moveKeys(direction) {
    const next = moveKey(KEYBOARDS[this.state.page], this.state.key, direction);
    if (next) {
      this.state.key = next;
      this.update();
    } else if (direction === "right") this.enterPosters();
    else if (direction === "up") this.closeKeyboard();
    else if (direction === "left") this.setZone("menu");
    else {
      this.closeKeyboard();
      if (!this.searching()) this.setZone("genres");
      else if (this.rows.length) {
        this.state.row = this.rowNear(0);
        this.setZone("rows");
      }
    }
  },

  movePosters(direction, repeat) {
    const grid = this.grid();
    const next = movePoster(grid.at, grid.items.length, direction);
    if (next !== null) {
      grid.at = next;
      this.updatePosters();
      this.showDetails();
    } else if (direction === "left" && !repeat) this.leavePosters();
  },

  /** Back goes one step at a time: up the posters, the lists or the keyboard, what was typed, then the menu. */
  consumeBackRequest() {
    const { zone, typing, query, keyword } = this.state;
    if (zone === "menu") return false;
    if (zone === "posters") {
      if (this.searching() && this.grid().at >= COLUMNS) {
        this.grid().at = 0;
        this.updatePosters();
        this.showDetails();
      } else this.leavePosters();
    } else if (typing) this.closeKeyboard();
    else if (query || keyword) {
      this.state.zone = "box";
      this.state.keyword = null;
      this.setQuery("");
    } else if (zone === "entries") this.setZone("genres");
    else this.setZone("menu");
    return true;
  }
};
