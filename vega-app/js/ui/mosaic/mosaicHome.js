// Mosaic's Home, laid out and behaving like the Android app's (ui/newlook/home/NewLookHome.kt).
//
// Nuvio's Home screen still loads all the data and opens everything; this replaces only what's drawn and how the
// remote moves. The page and each row move with transforms, and only cards near the screen exist, so the stick
// has little to lay out while moving.
import { BuiltInRows } from "../../core/home/builtInRows.js";
import { placeBuiltIns } from "../../core/home/builtInRanking.js";
import { savedLibraryRepository } from "../../data/repository/savedLibraryRepository.js";
import { LiveContent } from "../../core/live/liveContent.js";
import { hasMarkedFirstHomePaint, markFirstHomePaint } from "../../core/diagnostics/bootTiming.js";
import { LiveChannels, liveDisplayName, toChannel } from "../../core/live/liveChannels.js";
import { ProfileManager } from "../../core/profile/profileManager.js";
import { Customise } from "../../core/customise/customise.js";
import { SimpleMode } from "../../data/local/simpleModeStore.js";
import { showUpdateToast } from "../components/updateBanner.js";
import { requestAppExit } from "../navigation/appExit.js";
import { renderWatchedBadgeGlyph } from "../components/watchedTitleBadge.js";
import * as internals from "../screens/home/homeScreenContext.js";
import { isLiveContinueWatchingItem } from "../screens/home/liveContinueWatching.js";
import {
  CONTINUE_WATCHING_KEY,
  HOME,
  UPCOMING_KEY,
  cardSize,
  cardWindow,
  detailParts,
  keepFocus,
  liveRowsFirst,
  pageScroll,
  rowTops,
  rowWindow
} from "./mosaicHomeModel.js";
import {
  ROWS_SCOPE,
  customiseItems,
  customiseRows,
  drawHints,
  itemKey,
  openCustomiseMenu,
  rowScope
} from "./mosaicCustomise.js";
import { simpleRows } from "./mosaicSimpleHome.js";

export const OPEN_AFTER_MS = 750;
const REPEAT_MS = 95;
const LOAD_MORE_WITHIN = 5;
const SKELETON_CARDS = 8;
const nothing = () => false;

function element(className, parent = null) {
  const node = document.createElement("div");
  node.className = className;
  parent?.appendChild(node);
  return node;
}

export function picture(className, source, parent, fallback = "") {
  const image = document.createElement("img");
  image.className = className;
  image.alt = "";
  image.decoding = "async";
  image.onload = () => image.classList.add("is-loaded");
  image.onerror = () => {
    if (fallback && image.src !== fallback) {
      const next = fallback;
      fallback = "";
      image.src = next;
    } else {
      image.classList.add("is-missing");
    }
  };
  image.src = source;
  parent.appendChild(image);
  return image;
}

// TMDB serves every size of a picture; a card doesn't need the full one.
export const sized = (url, size) =>
  String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)(original|w1280|w780|w500)\//, `$1${size}/`);

export const setTransform = (node, value) => {
  if (node.mosaicTransform !== value) {
    node.mosaicTransform = value;
    node.style.transform = value;
  }
};

export function createMosaicHome(base) {
  const {
    Router,
    Platform,
    CW_HOLD_DELAY_MS,
    catalogRepository,
    buildModernRowKey,
    formatCatalogRowTitle,
    getDirectionFromKeyCode,
    isCollectionFolderItem,
    isTitleItemWatched,
    normalizeCatalogItem,
    normalizeCollectionFolderItem,
    normalizeContinueWatchingItem,
    partitionContinueWatchingRows,
    activateLegacySidebarAction,
    renderRootSidebar
  } = internals;

  const isLiveItem = (item, row) =>
    LiveContent.isLive(item?.id, item?.type, item?.addonBaseUrl || row?.addonBaseUrl);

  return {
    // ---- What's on the page ----

    mosaicState() {
      this.mosaic = this.mosaic || {
        rows: [],
        tops: [],
        focusedKey: "",
        columns: new Map(),
        nodes: new Map(),
        heroItem: null
      };
      return this.mosaic;
    },

    buildMosaicRows() {
      const rows = [];
      const continueWatching = this.layoutPrefs?.continueWatchingEnabled !== false;
      const parts = continueWatching
        ? partitionContinueWatchingRows(
            (this.continueWatchingDisplay || []).filter(
              (item) => !isLiveContinueWatchingItem(item)
            ),
            this.layoutPrefs?.continueWatchingSortMode
          )
        : { main: [], upcoming: [] };
      this.continueWatchingRenderedItems = [...parts.main, ...parts.upcoming];
      const cwRow = (key, title, items, offset) => ({
        key,
        title,
        kind: "cw",
        items: items.map((item, index) => ({
          ...normalizeContinueWatchingItem(item),
          cwIndex: offset + index
        })),
        cardWidth: HOME.cw[0],
        cardHeight: HOME.cw[1]
      });
      if (parts.main.length) {
        rows.push(cwRow(CONTINUE_WATCHING_KEY, "Continue Watching", parts.main, 0));
      } else if (continueWatching && this.continueWatchingLoading) {
        rows.push({ ...cwRow(CONTINUE_WATCHING_KEY, "Continue Watching", [], 0), loading: true });
      }
      if (parts.upcoming.length) {
        rows.push(cwRow(UPCOMING_KEY, "Upcoming", parts.upcoming, parts.main.length));
      }

      const catalogs = (this.rows || []).map((source, index) => {
        const collection = source.rowKind === "collection";
        const items = (source.result?.data?.items || [])
          .map((item) =>
            collection || isCollectionFolderItem(item)
              ? normalizeCollectionFolderItem(item, source.collection)
              : normalizeCatalogItem(item, source.type || "movie")
          )
          .filter(Boolean);
        const kind = collection ? "collection" : "poster";
        const [cardWidth, cardHeight] = cardSize(kind, items[0]?.tileShape);
        return {
          key: String(source.homeCatalogKey || buildModernRowKey(source)),
          title: collection
            ? source.collectionTitle
            : formatCatalogRowTitle(
                source.catalogName,
                source.type,
                this.layoutPrefs?.catalogTypeSuffixEnabled !== false
              ),
          kind,
          source,
          sourceIndex: index,
          items,
          cardWidth,
          cardHeight,
          live:
            !collection &&
            (LiveContent.isLiveAddonId(source.addonId) ||
              items.some((item) => isLiveItem(item, source))),
          iptv:
            LiveContent.isLiveAddonId(source.addonId) ||
            items.some((item) =>
              LiveContent.isFromIptv(item.id, item.addonBaseUrl || source.addonBaseUrl)
            ),
          loading: source.result?.status === "loading"
        };
      });
      const seen = new Set(rows.map((row) => row.key));
      liveRowsFirst(catalogs, (row) => row.live).forEach((row) => {
        if ((row.items.length || row.loading) && !seen.has(row.key)) {
          seen.add(row.key);
          rows.push(row);
        }
      });
      if (this.mosaic.simple) {
        const { showFavourites, showMostWatched } = LiveChannels.options();
        return simpleRows(rows, {
          favourites: showFavourites ? LiveChannels.favourites() : [],
          mostWatched: showMostWatched ? LiveChannels.mostWatched() : [],
          isIptv: (item) => LiveContent.isFromIptv(item.contentId)
        });
      }
      const own = BuiltInRows.get().map(({ ranked, ...row }) => ({
        ...row,
        kind: "highlight",
        ranked,
        cardWidth: HOME.highlight[0] + (ranked ? HOME.rankPad : 0),
        cardHeight: HOME.highlight[1]
      }));
      const lead = rows.filter(({ kind }) => kind === "cw").length;
      const placed = placeBuiltIns(rows, own, lead);
      this.mosaic.allRows = placed;
      return customiseRows(placed, Boolean(this.mosaic.customising));
    },

    /** Draws the rows again after something was hidden, shown or moved. */
    refreshMosaicRows() {
      const state = this.mosaic;
      const previous = state.rows.map((row) => row.key);
      clearTimeout(state.openTimer);
      state.openKey = "";
      const before = this.mosaicFocusedRow();
      const focused = before?.items[this.mosaicColumn(before)];
      this.placeMosaicRows();
      // Focus stays on the same card, wherever it is in the row now.
      const after = state.rows.find((row) => row.key === before?.key);
      const at = focused && after ? after.items.map(itemKey).indexOf(itemKey(focused)) : -1;
      if (at >= 0) state.columns.set(after.key, at);
      state.focusedKey = keepFocus(
        previous,
        state.rows.filter((row) => row.items.length).map((row) => row.key),
        state.focusedKey
      );
      drawHints(state.shell, state.customising, state.moving);
      this.updateMosaicView();
      this.restoreMosaicFocus();
    },

    placeMosaicRows() {
      const state = this.mosaic;
      state.rows = this.buildMosaicRows();
      state.tops = rowTops(state.rows, state.simple ? HOME.simpleRowsTop : HOME.rowsTop);
    },

    render() {
      this.cancelScheduledRender();
      if (!this.container) return;
      const released = this.updateHomeStableGate();
      const state = this.mosaicState();
      state.simple = SimpleMode.isActive();
      // Coming back keeps the place through every redraw that follows, not just the first.
      if (this.homeRouteEnterPending) state.returned = false;
      if (this.isRestoringFocusFromBack) state.returned = true;
      this.mountMosaicShell();
      state.shell.classList.toggle("is-simple", state.simple);
      if (released) {
        const previous = state.rows.filter((row) => row.items.length).map((row) => row.key);
        this.placeMosaicRows();
        const keys = state.rows.filter((row) => row.items.length).map((row) => row.key);
        const moved = this.hasUserInteractedSinceHomePaint || state.returned;
        state.focusedKey = moved ? keepFocus(previous, keys, state.focusedKey) : keys[0] || "";
        this.updateMosaicView();
        this.restoreMosaicFocus();
        this.loadMosaicWatchlist();
        this.loadBuiltInRows();
      }
      this.renderedLayoutMode = this.layoutMode;
      this.homeRouteEnterPending = false;
      this.releaseMosaicSplash(released);
    },

    releaseMosaicSplash(released) {
      if (!hasMarkedFirstHomePaint()) requestAnimationFrame(() => markFirstHomePaint());
      const guard = globalThis.NuvioBootGuard;
      // While the app is still starting, the router takes the splash away itself.
      if (released && guard?.isSplashVisible() && !guard.isActive()) guard.ready();
    },

    mountMosaicShell() {
      const state = this.mosaicState();
      const menu = renderRootSidebar({
        selectedRoute: "home",
        profile: this.sidebarProfile,
        layout: this.layoutPrefs,
        expanded: Boolean(this.sidebarExpanded)
      });
      if (state.shell?.isConnected && this.container.contains(state.shell)) {
        if (state.menu !== menu) {
          const focused = this.getCurrentFocusedNode();
          const action = this.isSidebarNode(focused) ? focused.dataset.action : "";
          state.shell.querySelector(".root-sidebar")?.remove();
          state.shell.insertAdjacentHTML("afterbegin", menu);
          state.menu = menu;
          this.bindMosaicMenu();
          if (action) {
            this.setFocusedNode(
              state.shell.querySelector(`.root-sidebar [data-action="${action}"]`)
            );
          }
        }
        return;
      }
      this.container.innerHTML = "";
      state.nodes = new Map();
      state.heroShown = "";
      state.shell = element("home-shell home-screen-shell mosaic-home", this.container);
      state.shell.innerHTML = menu;
      state.menu = menu;
      const main = document.createElement("main");
      main.className = "home-main mosaic-main";
      state.shell.appendChild(main);
      state.hero = element("mosaic-hero", main);
      state.heroArt = element("mosaic-hero-art", state.hero);
      element("mosaic-hero-shade", state.hero);
      state.page = element("mosaic-home-page", main);
      state.heroText = element("mosaic-hero-text", state.page);
      this.bindMosaicMenu();
    },

    bindMosaicMenu() {
      this.mosaic.shell.querySelectorAll(".root-sidebar .focusable").forEach((node) => {
        node.onclick = (event) => {
          event.stopPropagation();
          activateLegacySidebarAction(node.dataset.action, "home");
        };
      });
    },

    // ---- Drawing ----

    mosaicColumn(row) {
      const column = Number(this.mosaic.columns.get(row.key) || 0);
      return Math.max(0, Math.min(column, row.items.length - 1));
    },

    updateMosaicView() {
      const state = this.mosaicState();
      const focusedIndex = state.rows.findIndex((row) => row.key === state.focusedKey);
      const scroll = state.atTop ? 0 : pageScroll(state.rows, state.tops, focusedIndex);
      setTransform(state.page, `translate3d(0,${-scroll}px,0)`);
      const near = rowWindow(state.rows, state.tops, scroll);
      state.nodes.forEach((entry, key) => {
        if (!near.has(key)) {
          entry.section.remove();
          state.nodes.delete(key);
        }
      });
      state.rows.forEach((row, index) => {
        if (near.has(row.key)) this.drawMosaicRow(row, state.tops[index], index === focusedIndex);
      });
      // The big picture belongs to the first row, and goes when focus moves further down.
      state.shell.classList.toggle("is-below-hero", focusedIndex > 0);
      this.drawMosaicHero(state.rows[focusedIndex]);
    },

    drawMosaicRow(row, top, focused) {
      const state = this.mosaic;
      let entry = state.nodes.get(row.key);
      if (!entry) {
        const section = element("mosaic-row", state.page);
        entry = {
          section,
          title: element("mosaic-row-title", section),
          track: element("mosaic-track", section),
          details: element("mosaic-row-details", section),
          cards: new Map()
        };
        section.dataset.rowKey = row.key;
        section.classList.toggle("is-highlight-row", row.kind === "highlight");
        section.classList.toggle("is-ranked-row", Boolean(row.ranked));
        state.nodes.set(row.key, entry);
      }
      setTransform(entry.section, `translate3d(0,${top}px,0)`);
      const heading = row.hidden ? `${row.title}  ·  Hidden` : row.title;
      if (entry.titleText !== heading) {
        entry.titleText = heading;
        entry.title.textContent = heading;
      }
      entry.section.classList.toggle("is-focused", focused);
      const column = this.mosaicColumn(row);
      const step = row.cardWidth + HOME.gap;
      const waiting = !row.items.length;
      const [from, to] = cardWindow(
        column,
        waiting ? SKELETON_CARDS : row.items.length,
        row.cardWidth
      );
      setTransform(entry.track, `translate3d(${-column * step}px,0,0)`);
      const wanted = new Map();
      for (let index = from; index < to; index += 1) {
        const item = row.items[index];
        const signature = item ? this.mosaicCardSignature(row, item) : "skeleton";
        wanted.set(index, signature);
      }
      entry.cards.forEach((card, index) => {
        if (wanted.get(index) !== card.signature) {
          card.node.remove();
          entry.cards.delete(index);
        }
      });
      wanted.forEach((signature, index) => {
        if (!entry.cards.has(index)) {
          entry.cards.set(index, {
            signature,
            node: this.createMosaicCard(row, row.items[index], index, entry.track)
          });
        }
      });
      const open = focused && state.openKey === `${row.key}|${column}` ? column : -1;
      entry.cards.forEach(({ node }, index) => {
        const shift = open >= 0 && index > open ? HOME.openWidth - row.cardWidth : 0;
        setTransform(node, `translate3d(${index * step + shift}px,0,0)`);
        node.classList.toggle("is-passed", index < column);
        node.classList.toggle("is-open", index === open);
      });
      if (row.kind === "highlight") this.completeHighlights(row, from, to);
      if (row.kind === "poster" || row.kind === "highlight") {
        const text = focused ? this.mosaicRowDetails(row, column) : "";
        if (entry.detailsText !== text) {
          entry.detailsText = text;
          if (text) entry.details.innerHTML = text;
        }
        entry.details.style.top = `${HOME.rowHead + HOME.cardTop + row.cardHeight + 10}px`;
      }
    },

    /** Under the card in focus: the details line and, for a highlighted row, what it's about. */
    mosaicRowDetails(row, column) {
      const item = row.items[column];
      const line = this.mosaicDetails(item);
      if (row.kind !== "highlight" || !item?.description) return line;
      const about = internals.escapeHtml(item.description);
      return `<div class="mosaic-row-line">${line}</div><p class="mosaic-row-about">${about}</p>`;
    },

    /** Logos, genres and running times for the cards on screen, which TMDB's lists come without. */
    async completeHighlights(row, from, to) {
      if (await BuiltInRows.complete(row.items.slice(from, to))) this.requestRender();
    },

    mosaicCardSignature(row, item) {
      const id = String(item.contentId || item.id);
      return [
        id,
        this.mosaicCardMark(row, item),
        row.ranked && row.items.indexOf(item),
        item.poster,
        item.background,
        item.logo,
        item.name,
        row.kind === "cw"
          ? [item.videoId, item.progressFraction, item.episodeThumbnail, item.progressStatus]
          : [isTitleItemWatched(item, this.watchedTitleIds), Boolean(this.mosaic.saved?.has(id))]
      ].join("|");
    },

    /** While customising: whether a card is hidden, or on the move. */
    mosaicCardMark(row, item) {
      const { customising, moving } = this.mosaic;
      if (!customising) return "";
      const key = itemKey(item);
      const isMoving =
        moving?.rowKey === row.key && (moving.itemKey === null || moving.itemKey === key);
      return [
        (row.hidden || row.hiddenItems?.has(key)) && "is-hidden-card",
        isMoving && "is-moving"
      ]
        .filter(Boolean)
        .join(" ");
    },

    createMosaicCard(row, item, index, track) {
      const node = element(
        `mosaic-card is-${row.kind}${item ? " focusable" : " is-skeleton"}`,
        track
      );
      node.style.width = `${row.cardWidth}px`;
      node.style.height = `${row.cardHeight}px`;
      if (!item) return node;
      node.tabIndex = -1;
      Object.assign(node.dataset, {
        navZone: "main",
        navRowKey: row.key,
        navCol: String(index),
        itemIndex: String(index),
        rowIndex: String(row.sourceIndex ?? 0),
        itemId: item.contentId || item.id,
        itemType: item.type || "movie",
        itemTitle: item.rawTitle || item.name || ""
      });
      if (row.kind === "cw") this.fillContinueWatchingCard(node, item);
      else if (row.kind === "collection") this.fillCollectionCard(node, item);
      else if (row.kind === "highlight") this.fillHighlightCard(node, row, item);
      else this.fillPosterCard(node, row, item);
      const mark = this.mosaicCardMark(row, item);
      if (mark) node.classList.add(...mark.split(" "));
      if (mark.includes("is-hidden-card")) {
        const eye = element("mosaic-hidden-mark material-icons", node);
        eye.textContent = "visibility_off";
      }
      return node;
    },

    fillContinueWatchingCard(node, item) {
      node.dataset.action = "resumeProgress";
      node.dataset.cwIndex = String(item.cwIndex);
      node.dataset.videoId = item.videoId || "";
      const wide = item.episodeCode ? item.episodeThumbnail : item.backdrop;
      picture("mosaic-card-art", sized(wide || item.poster, "w780"), node, item.background || "");
      const copy = element("mosaic-card-copy", node);
      element("mosaic-card-title", copy).textContent = item.title;
      const line = [item.episodeCode, item.episodeTitle].filter(Boolean).join(" • ");
      const status = item.isNextUp ? item.progressStatus : "";
      const text = [line, status].filter(Boolean).join(" • ");
      if (text) element("mosaic-card-line", copy).textContent = text;
      if (item.progressFraction > 0) {
        const bar = element("mosaic-progress", node);
        element("", bar).style.width = `${Math.round(item.progressFraction * 100)}%`;
      }
    },

    fillCollectionCard(node, item) {
      Object.assign(node.dataset, {
        action: "openCollectionFolder",
        collectionId: item.collectionId,
        folderId: item.folderId,
        collectionTitle: item.collectionTitle || ""
      });
      if (item.poster) picture("mosaic-card-art", item.poster, node);
      else element("mosaic-card-emoji", node).textContent = item.coverEmoji || "";
      if (!item.hideTitle) {
        node.classList.add("has-title");
        element("mosaic-tile-title", node).textContent = item.title;
      }
    },

    fillPosterCard(node, row, item) {
      const source = row.source || {};
      Object.assign(node.dataset, {
        action: "openDetail",
        posterSrc: item.poster || "",
        backdropSrc: item.background || "",
        logoSrc: item.logo || "",
        addonBaseUrl: item.addonBaseUrl || source.addonBaseUrl || "",
        addonId: item.addonId || source.addonId || "",
        addonName: item.addonName || source.addonName || "",
        catalogType: source.type || item.type || "movie"
      });
      element("mosaic-card-name", node).textContent = item.name;
      if (item.poster) picture("mosaic-card-art", sized(item.poster, "w342"), node);
      if (row.live) node.classList.add("is-live");
      if (isTitleItemWatched(item, this.watchedTitleIds)) {
        element("mosaic-watched", node).innerHTML = renderWatchedBadgeGlyph();
      }
      if (this.mosaic.saved?.has(String(item.id))) element("mosaic-saved", node);
    },

    /** A wide picture with the title's logo and, in a Top 20, its number behind it. */
    fillHighlightCard(node, row, item) {
      Object.assign(node.dataset, {
        action: "openDetail",
        posterSrc: item.poster,
        backdropSrc: item.background,
        logoSrc: item.logo,
        catalogType: item.type
      });
      if (row.ranked) {
        node.classList.add("is-ranked");
        const rank = String(row.items.indexOf(item) + 1);
        const number = element("mosaic-rank", node);
        number.classList.toggle("is-long", rank.length > 1);
        number.dataset.rank = rank;
        element("", number).textContent = rank;
      }
      const card = element("mosaic-highlight", node);
      picture("mosaic-card-art", sized(item.background, "w1280"), card);
      if (item.logo) picture("mosaic-highlight-logo", item.logo, card);
      else element("mosaic-highlight-title", card).textContent = item.name;
    },

    /** The parts of the details line, safe to put on the page. */
    mosaicDetails(item) {
      if (!item) return "";
      const parts = detailParts(item).map((part) => `<span>${internals.escapeHtml(part)}</span>`);
      const rating = Number(item.imdbRating || 0);
      if (rating > 0)
        parts.push(`<b class="mosaic-imdb">IMDb</b><span>${rating.toFixed(1)}</span>`);
      return parts.join("");
    },

    drawMosaicHero(row) {
      const state = this.mosaic;
      if (state.simple) return;
      if (state.rows[0]?.kind === "cw" && state.rows[0].items.length) {
        state.heroItem = state.rows[0].items[this.mosaicColumn(state.rows[0])];
      } else {
        const featured = state.rows.find(
          (item) =>
            (item.kind === "poster" || item.kind === "highlight") && !item.live && item.items.length
        );
        const own = row && row === state.rows[0] && row === featured ? this.mosaicColumn(row) : 0;
        state.heroItem = featured?.items[own] || null;
      }
      const item = state.heroItem;
      const art = item ? (item.episodeCode && item.episodeThumbnail) || item.background || "" : "";
      const shown = item
        ? [item.contentId || item.id, art, item.logo, item.description].join("|")
        : "";
      if (state.heroShown === shown) return;
      state.heroShown = shown;
      clearTimeout(state.heroTimer);
      // While the remote is held, only the card it stops on gets its picture drawn.
      state.heroTimer = setTimeout(
        () => this.showMosaicHero(item, art),
        state.heroArt.childNodes.length ? 160 : 0
      );
    },

    showMosaicHero(item, art) {
      const state = this.mosaic;
      const old = Array.from(state.heroArt.children);
      if (art) picture("mosaic-hero-picture", sized(art, "w1280"), state.heroArt);
      old.forEach((image) => image.classList.remove("is-loaded"));
      setTimeout(() => old.forEach((image) => image.remove()), 420);
      state.heroText.innerHTML = "";
      if (!item) return;
      const name = () => {
        const title = document.createElement("h1");
        title.className = "mosaic-hero-title";
        title.textContent = item.title || item.name;
        return title;
      };
      if (item.logo) {
        const logo = picture("mosaic-hero-logo", item.logo, state.heroText);
        logo.onerror = () => logo.replaceWith(name());
      } else {
        state.heroText.appendChild(name());
      }
      const details = this.mosaicDetails(item);
      const episode = [item.episodeCode, item.episodeTitle].filter(Boolean).join(" • ");
      if (episode) element("mosaic-hero-episode", state.heroText).textContent = episode;
      if (details) element("mosaic-hero-details", state.heroText).innerHTML = details;
      const text = item.episodeDescription || item.description;
      if (text) element("mosaic-hero-synopsis", state.heroText).textContent = text;
    },

    async loadBuiltInRows() {
      const profile = ProfileManager.getActiveProfileId();
      if (this.mosaic.builtInsFor !== profile) BuiltInRows.forgetPersonal();
      this.mosaic.builtInsFor = profile;
      if (await BuiltInRows.refresh()) this.requestRender();
    },

    async loadMosaicWatchlist() {
      const saved = await savedLibraryRepository.getAll(1000).catch(() => null);
      if (!saved || !this.mosaic) return;
      const ids = new Set(saved.map((item) => String(item.contentId || item.id || "")));
      const signature = Array.from(ids).sort().join("|");
      if (signature === this.mosaic.savedSignature) return;
      this.mosaic.savedSignature = signature;
      this.mosaic.saved = ids;
      this.updateMosaicView();
      this.restoreMosaicFocus();
    },

    // ---- Focus ----

    mosaicFocusedRow() {
      return this.mosaic?.rows.find((row) => row.key === this.mosaic.focusedKey) || null;
    },

    mosaicFocusedCard() {
      const row = this.mosaicFocusedRow();
      const entry = row && this.mosaic.nodes.get(row.key);
      return entry?.cards.get(this.mosaicColumn(row))?.node || null;
    },

    /** Puts focus back on the card it belongs to after the page has been redrawn. */
    restoreMosaicFocus() {
      const current = this.getCurrentFocusedNode();
      if (this.isSidebarNode(current) && current.isConnected) return true;
      const card = this.mosaicFocusedCard();
      if (!card) {
        if (!this.mosaicFocusedRow()) this.setCurrentFocusedNode(null);
        return false;
      }
      this.lastMainFocus = card;
      if (card !== current || !card.classList.contains("focused")) {
        this.setFocusedNode(card);
        this.scheduleMosaicOpen();
      }
      this.isRestoringFocusFromBack = false;
      this.clearStoredReturnFocusState();
      return true;
    },

    moveMosaicFocus(rowKey, column) {
      const state = this.mosaic;
      state.atTop = false;
      state.openKey = "";
      clearTimeout(state.openTimer);
      state.focusedKey = rowKey;
      state.columns.set(rowKey, column);
      this.updateMosaicView();
      this.restoreMosaicFocus();
      this.loadMoreMosaic(this.mosaicFocusedRow());
    },

    /** A film or show left focused for a moment opens to its wide picture. */
    scheduleMosaicOpen() {
      const state = this.mosaic;
      clearTimeout(state.openTimer);
      state.openTimer = setTimeout(() => {
        const row = this.mosaicFocusedRow();
        if (state.simple || state.customising) return;
        if (row?.kind !== "poster" || row.live || Router.getCurrent() !== "home") return;
        const column = this.mosaicColumn(row);
        const item = row.items[column];
        const card = this.mosaicFocusedCard();
        if (
          !item?.background ||
          item.background === item.poster ||
          this.getCurrentFocusedNode() !== card
        )
          return;
        this.addMosaicOpenPanel(card, item);
        state.openKey = `${row.key}|${column}`;
        this.updateMosaicView();
      }, OPEN_AFTER_MS);
    },

    /** The wide picture a card opens to. */
    addMosaicOpenPanel(card, item) {
      if (card.querySelector(".mosaic-open")) return;
      const panel = element("mosaic-open", card);
      picture("mosaic-card-art", sized(item.background, "w780"), panel);
      if (item.logo) picture("mosaic-open-logo", sized(item.logo, "w500"), panel);
      else element("mosaic-open-title", panel).textContent = item.name;
      // The panel has to be on the page closed before it can slide open.
      void panel.offsetWidth;
    },

    async loadMoreMosaic(row) {
      const data = row?.source?.result?.data;
      if (!data?.hasMore || row.source.supportsSkip === false || data.supportsSkip === false)
        return;
      if (this.mosaicColumn(row) < row.items.length - LOAD_MORE_WITHIN || data.mosaicLoading)
        return;
      data.mosaicLoading = true;
      const token = this.homeLoadToken;
      const source = row.source;
      const skip = Math.max(Number(data.nextSkip) || 0, data.items.length);
      try {
        const result = await catalogRepository.getCatalog({
          addonBaseUrl: source.addonBaseUrl || "",
          addonId: source.addonId || "",
          addonName: source.addonName || "",
          catalogId: source.catalogId || "",
          catalogName: source.catalogName || "",
          type: source.type || "movie",
          skip,
          skipStep: source.skipStep,
          extraArgs: source.extraArgs,
          supportsSkip: true
        });
        if (result?.status !== "success") return;
        const incoming = result.data?.items || [];
        const seen = new Set(data.items.map((item) => String(item.id)));
        const fresh = incoming.filter((item) => item?.id && !seen.has(String(item.id)));
        data.items = [...data.items, ...fresh];
        data.nextSkip = Math.max(Number(result.data?.nextSkip) || 0, skip + incoming.length);
        data.hasMore = fresh.length > 0 && result.data?.hasMore !== false;
        if (token === this.homeLoadToken && fresh.length) this.requestRender();
      } catch (error) {
        console.warn("Home could not load more of a row", error);
      } finally {
        data.mosaicLoading = false;
      }
    },

    // ---- The remote ----

    onKeyDown(event) {
      const code = Number(event?.keyCode || 0);
      const direction = getDirectionFromKeyCode(code);
      if (code === 13 || direction) this.markUserInteractionSinceHomePaint();
      if (this._homeHoldDialog) return true;
      if (Platform.isBackEvent(event)) {
        event.preventDefault?.();
        this.consumeBackRequest();
        return undefined;
      }
      if (this.mosaic?.holdMenu || this.mosaic?.moving) {
        event.preventDefault?.();
        if (direction) this.moveInCustomise(direction);
        else if (code === 13 && !event.repeat) this.mosaic.okDown = true;
        return undefined;
      }
      if (direction) {
        event.preventDefault?.();
        this.handleHomeDpad(event);
        return undefined;
      }
      if (code !== 13) return undefined;
      event.preventDefault?.();
      if (this.suppressHoldMenuEnterUntilKeyUp || event.repeat) return undefined;
      const node = this.getCurrentFocusedNode();
      if (this.isSidebarNode(node)) {
        activateLegacySidebarAction(node.dataset.action, "home");
        return undefined;
      }
      this.cancelPendingContinueWatchingHold();
      if (!node) return undefined;
      const hold = { node, opened: false };
      this.mosaicHold = hold;
      if (this.isHomeHoldTarget(node)) {
        this.pendingContinueWatchingHoldTimer = setTimeout(() => {
          if (this.mosaicHold !== hold || Router.getCurrent() !== "home") return;
          hold.opened = true;
          this.openHoldMenuForNode(node);
        }, CW_HOLD_DELAY_MS);
      }
      return undefined;
    },

    onKeyUp(event) {
      if (Number(event?.keyCode || 0) !== 13) return this._homeHoldDialog ? true : undefined;
      const state = this.mosaicState();
      if (state.okDown) {
        state.okDown = false;
        event.preventDefault?.();
        if (state.holdMenu) state.holdMenu.press();
        else this.dropMoving();
        return undefined;
      }
      const hold = this.mosaicHold;
      this.mosaicHold = null;
      this.cancelPendingContinueWatchingHold();
      if (this.suppressHoldMenuEnterUntilKeyUp) {
        this.suppressHoldMenuEnterUntilKeyUp = false;
        event.preventDefault?.();
        return undefined;
      }
      if (this._homeHoldDialog) return true;
      if (!hold || hold.opened || hold.node !== this.getCurrentFocusedNode()) return undefined;
      event.preventDefault?.();
      if (
        Number(event.keyDownDurationMs || 0) >= CW_HOLD_DELAY_MS &&
        this.openHoldMenuForNode(hold.node)
      ) {
        return undefined;
      }
      this.openMosaicCard(hold.node);
      return undefined;
    },

    openHoldMenuForNode(node) {
      if (!this.isHomeHoldTarget(node)) return false;
      const row = this.mosaicFocusedRow();
      const item = row?.items[Number(node.dataset.navCol)];
      if (!item) return false;
      // `true`: opened without OK still being held.
      const own = (pressed) => base.openHoldMenuForNode.call(this, node, pressed);
      if (this.mosaic.simple) {
        // Mum mode keeps one thing to do here, with nothing to read: a channel joins or leaves her Favourites.
        if (!row.live) return row.kind === "collection" || own();
        const added = LiveChannels.toggleFavourite(toChannel(item));
        const name = liveDisplayName(item.name);
        showUpdateToast(added ? `${name} added to Favourites` : `${name} removed from Favourites`);
        this.refreshMosaicRows();
        return true;
      }
      const state = this.mosaic;
      clearTimeout(state.openTimer);
      const closeThen = (work) => () => {
        this.closeCustomiseMenu();
        work();
      };
      const items = customiseItems({
        row,
        item,
        allRows: state.allRows,
        customising: state.customising,
        set: (scope, key, hide) => {
          Customise.setHidden(scope, key, hide);
          state.customising = state.customising || hide;
          this.refreshMosaicRows();
        },
        start: (moving) => {
          state.customising = true;
          state.moving = moving;
          this.refreshMosaicRows();
        },
        more: row.kind === "collection" ? null : () => own(true)
      }).map((entry) => ({ ...entry, run: closeThen(entry.run) }));
      state.holdMenu = openCustomiseMenu(state.shell, node, item.title || item.name, items);
      return true;
    },

    closeCustomiseMenu() {
      this.mosaic.holdMenu?.close();
      this.mosaic.holdMenu = null;
    },

    moveInCustomise(direction) {
      const state = this.mosaic;
      if (state.holdMenu) {
        state.holdMenu.move(direction);
        return;
      }
      const { rowKey, itemKey: moved } = state.moving;
      const step = { left: -1, right: 1, up: -1, down: 1 }[direction];
      const sideways = direction === "left" || direction === "right";
      const row = state.rows.find(({ key }) => key === rowKey);
      if (!row || sideways !== Boolean(moved)) return;
      if (!moved) {
        const keys = state.rows.map(({ key }) => key);
        if (Customise.move(ROWS_SCOPE, keys, rowKey, step)) this.refreshMosaicRows();
        return;
      }
      const keys = row.items.map(itemKey);
      if (!Customise.move(rowScope(rowKey), keys, moved, step)) return;
      this.refreshMosaicRows();
    },

    dropMoving() {
      this.mosaic.moving = null;
      this.refreshMosaicRows();
    },

    openMosaicCard(node) {
      if (node.dataset.action === "resumeProgress") this.openContinueWatchingFromNode(node);
      else this.openDetailFromNode(node);
    },

    handleHomeDpad(event) {
      const direction = getDirectionFromKeyCode(Number(event?.keyCode || 0));
      if (!direction) return false;
      this.lastHomeInputAt = Date.now();
      const state = this.mosaicState();
      if (event.repeat) {
        if (this.lastHomeInputAt - Number(state.lastRepeatAt || 0) < REPEAT_MS) return true;
        state.lastRepeatAt = this.lastHomeInputAt;
      }
      state.shell?.classList.toggle("is-fast", Boolean(event.repeat));
      const current = this.getCurrentFocusedNode();
      if (this.isSidebarNode(current)) {
        if (direction === "right") return this.closeSidebarToContent() || true;
        if (direction === "left") return true;
        const nodes = Array.from(state.shell.querySelectorAll(".root-sidebar .focusable"));
        const next = nodes[nodes.indexOf(current) + (direction === "down" ? 1 : -1)];
        if (next) this.setFocusedNode(next);
        return true;
      }
      const row = this.mosaicFocusedRow();
      if (!row) {
        if (direction === "left") this.openSidebar();
        return true;
      }
      const column = this.mosaicColumn(row);
      if (direction === "right") {
        if (column < row.items.length - 1) this.moveMosaicFocus(row.key, column + 1);
      } else if (direction === "left") {
        if (column > 0) this.moveMosaicFocus(row.key, column - 1);
        else if (!event.repeat) this.openSidebar();
      } else {
        const rows = state.rows.filter((item) => item.items.length);
        const next = rows[rows.indexOf(row) + (direction === "down" ? 1 : -1)];
        if (next) this.moveMosaicFocus(next.key, this.mosaicColumn(next));
        else if (direction === "up" && state.simple && !event.repeat) this.openSidebar();
      }
      return true;
    },

    /** Back goes one step at a time: start of the row, then the menu, then out of the app. */
    consumeBackRequest() {
      const dialogOpen =
        this._homeHoldDialog ||
        this.continueWatchingMenu ||
        this.posterHoldMenu ||
        document.body.classList.contains("nuvio-modal-open");
      if (dialogOpen) return base.consumeBackRequest.call(this);
      const state = this.mosaicState();
      if (state.holdMenu) {
        this.closeCustomiseMenu();
        return true;
      }
      if (state.moving) {
        this.dropMoving();
        return true;
      }
      if (state.customising) {
        state.customising = false;
        this.refreshMosaicRows();
        return true;
      }
      if (state.simple) {
        const at = this.mosaicFocusedRow();
        if (at && this.mosaicColumn(at) > 0) this.moveMosaicFocus(at.key, 0);
        else requestAppExit();
        return true;
      }
      const current = this.getCurrentFocusedNode();
      if (this.isSidebarNode(current)) {
        const home = this.container.querySelector('.root-sidebar [data-action="gotoHome"]');
        if (current !== home) this.setFocusedNode(home);
        else requestAppExit();
        return true;
      }
      const row = this.mosaicFocusedRow();
      if (row && this.mosaicColumn(row) > 0) this.moveMosaicFocus(row.key, 0);
      else this.openSidebar();
      return true;
    },

    openSidebar() {
      // Mum mode has no menu: the way out of the top corner is Who's watching.
      if (this.mosaic?.simple) {
        void ProfileManager.getProfiles().then((profiles) => {
          if (profiles.length > 1 && Router.getCurrent() === "home") {
            Router.navigate("profileSelection", { watching: true });
          }
        });
        return true;
      }
      const home = this.container?.querySelector('.root-sidebar [data-action="gotoHome"]');
      if (!home) return false;
      const state = this.mosaicState();
      clearTimeout(state.openTimer);
      state.openKey = "";
      this.updateMosaicView();
      this.setFocusedNode(home);
      this.setSidebarExpanded(true);
      return true;
    },

    closeSidebarToContent() {
      this.sidebarOpenedByBack = false;
      const card = this.mosaicFocusedCard();
      if (!card) return false;
      this.mosaic.atTop = false;
      this.setSidebarExpanded(false);
      this.setFocusedNode(card);
      this.updateMosaicView();
      this.scheduleMosaicOpen();
      return true;
    },

    /** OK on Home while on Home: back to the top, with focus left on the menu. */
    onSidebarReselect() {
      const state = this.mosaicState();
      const first = state.rows.find((row) => row.items.length);
      if (!first) return;
      state.focusedKey = first.key;
      state.columns.clear();
      this.updateMosaicView();
      this.lastMainFocus = this.mosaicFocusedCard();
    },

    // ---- Fitting in with Nuvio's Home ----

    mount(...args) {
      this.mosaicState().openKey = "";
      return base.mount.apply(this, args);
    },

    cleanup(...args) {
      const state = this.mosaicState();
      clearTimeout(state.openTimer);
      clearTimeout(state.heroTimer);
      state.heroShown = "";
      state.openKey = "";
      this.closeCustomiseMenu();
      Object.assign(state, { customising: false, moving: null, okDown: false });
      this.mosaicHold = null;
      return base.cleanup.apply(this, args);
    },

    resetForSignOut(...args) {
      this.mosaic = null;
      return base.resetForSignOut.apply(this, args);
    },

    ensureDelegatedEventsBound() {
      if (this.boundHomeEventContainer === this.container) return;
      this.boundHomeClickHandler = (event) => {
        const card = event.target?.closest?.(".mosaic-card.focusable");
        if (!card || !this.container.contains(card)) return;
        this.markUserInteractionSinceHomePaint();
        this.moveMosaicFocus(card.dataset.navRowKey, Number(card.dataset.navCol));
        this.openMosaicCard(card);
      };
      this.container.addEventListener("click", this.boundHomeClickHandler);
      this.boundHomeEventContainer = this.container;
    },

    captureCurrentFocusState() {
      const row = this.mosaicFocusedRow();
      const inMenu = this.isSidebarNode(this.getCurrentFocusedNode());
      return {
        layoutMode: this.layoutMode,
        focusKind: inMenu ? "sidebar" : "item",
        rowKey: row?.key || "",
        itemIndex: row ? this.mosaicColumn(row) : 0
      };
    },

    captureCurrentContentFocusState() {
      return { ...this.captureCurrentFocusState(), focusKind: "item" };
    },

    captureFocusStateForNode() {
      return this.captureCurrentContentFocusState();
    },

    restoreFocusState(state = null) {
      if (this.homeHoldFocusLocked || !this.mosaic?.shell) return false;
      if (state?.rowKey && this.mosaic.rows.some((row) => row.key === state.rowKey)) {
        this.mosaic.focusedKey = state.rowKey;
        this.mosaic.columns.set(state.rowKey, Number(state.itemIndex || 0));
      }
      this.setCurrentFocusedNode(null);
      this.updateMosaicView();
      return this.restoreMosaicFocus();
    },

    scheduleReturnFocusRestore() {},

    isContinueWatchingHoldTarget(node) {
      return Boolean(node?.matches?.(".mosaic-card.is-cw.focusable"));
    },

    isPosterHoldTarget(node) {
      return Boolean(node?.matches?.(".mosaic-card.is-poster.focusable"));
    },

    isHomeHoldTarget(node) {
      return Boolean(node?.matches?.(".mosaic-card.focusable"));
    },

    getPosterItemFromNode(node) {
      if (!this.isPosterHoldTarget(node)) return null;
      const data = node.dataset;
      return normalizeCatalogItem(
        {
          id: data.itemId,
          type: data.itemType,
          name: data.itemTitle || "Untitled",
          poster: data.posterSrc || null,
          background: data.backdropSrc || null,
          backdrop: data.backdropSrc || null,
          logo: data.logoSrc || null,
          addonBaseUrl: data.addonBaseUrl,
          addonId: data.addonId,
          addonName: data.addonName,
          catalogType: data.catalogType
        },
        data.itemType
      );
    },

    captureHoldMenuScrollState: () => null,

    restoreContinueWatchingMenuFocus() {
      this.unlockHomeHoldFocus();
      this.pendingContinueWatchingFocusIndex = null;
      this.pendingContinueWatchingFocusRowKey = null;
      this.restoreMosaicFocus();
    },

    restorePosterHoldMenuFocus() {
      this.unlockHomeHoldFocus();
      this.pendingPosterHoldFocus = null;
      this.mosaic.savedSignature = null;
      this.loadMosaicWatchlist();
      this.restoreMosaicFocus();
    },

    getInitialFocusSelector: () => ".mosaic-card.focusable",

    // Nuvio's own hero, trailers, scrolling and picture loading: none of it applies to this page.
    scheduleModernHeroUpdate: nothing,
    scheduleFocusedPosterFlow: nothing,
    cancelFocusedPosterFlow: nothing,
    collapseFocusedPoster: nothing,
    syncFocusedCollectionCardState: nothing,
    scheduleHomeLazyImageHydration: nothing,
    scheduleHomeViewportFocusSync: nothing,
    bindHomeViewportEvents: nothing,
    setupContinueWatchingProgressiveRendering: nothing,
    setupModernTrackScrollPagination: nothing,
    scheduleModernRowFadeUpdate: nothing,
    ensureHomeTruncationObservers: nothing,
    scheduleHomeTruncationUpdate: nothing,
    applyHeroToDom: nothing,
    startHeroRotation: nothing,
    buildNavigationModel: nothing,
    enrichCurrentHeroAsync: async () => null
  };
}
