// Mosaic's Home, laid out and behaving like the Android app's (ui/newlook/home/NewLookHome.kt).
//
// Nuvio's Home screen still loads all the data and opens everything; this replaces only what's drawn and how the
// remote moves. The page and each row move with transforms, and only cards near the screen exist, so the stick
// has little to lay out while moving.
import { savedLibraryRepository } from "../../data/repository/savedLibraryRepository.js";
import { LiveContent } from "../../core/live/liveContent.js";
import { hasMarkedFirstHomePaint, markFirstHomePaint } from "../../core/diagnostics/bootTiming.js";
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

const OPEN_AFTER_MS = 750;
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

function picture(className, source, parent, fallback = "") {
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
const sized = (url, size) =>
  String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)(original|w1280|w780|w500)\//, `$1${size}/`);

const setTransform = (node, value) => {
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
        offset,
        items: items.map(normalizeContinueWatchingItem),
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
      return rows;
    },

    render() {
      this.cancelScheduledRender();
      if (!this.container) return;
      const released = this.updateHomeStableGate();
      const state = this.mosaicState();
      this.mountMosaicShell();
      if (released) {
        const previous = state.rows.filter((row) => row.items.length).map((row) => row.key);
        state.rows = this.buildMosaicRows();
        state.tops = rowTops(state.rows);
        const keys = state.rows.filter((row) => row.items.length).map((row) => row.key);
        const moved = this.hasUserInteractedSinceHomePaint || this.isRestoringFocusFromBack;
        state.focusedKey = moved ? keepFocus(previous, keys, state.focusedKey) : keys[0] || "";
        this.updateMosaicView();
        this.restoreMosaicFocus();
        this.loadMosaicWatchlist();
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
      state.page = element("mosaic-page", main);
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
        state.nodes.set(row.key, entry);
      }
      setTransform(entry.section, `translate3d(0,${top}px,0)`);
      if (entry.titleText !== row.title) {
        entry.titleText = row.title;
        entry.title.textContent = row.title;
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
      if (row.kind === "poster") {
        const text = focused ? this.mosaicDetails(row.items[column]) : "";
        if (entry.detailsText !== text) {
          entry.detailsText = text;
          if (text) entry.details.innerHTML = text;
        }
        entry.details.style.top = `${HOME.rowHead + HOME.cardTop + row.cardHeight + 10}px`;
      }
    },

    mosaicCardSignature(row, item) {
      const id = String(item.contentId || item.id);
      return [
        id,
        item.poster,
        item.background,
        item.logo,
        item.name,
        row.kind === "cw"
          ? [item.videoId, item.progressFraction, item.episodeThumbnail, item.progressStatus]
          : [isTitleItemWatched(item, this.watchedTitleIds), Boolean(this.mosaic.saved?.has(id))]
      ].join("|");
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
      if (row.kind === "cw") this.fillContinueWatchingCard(node, row, item, index);
      else if (row.kind === "collection") this.fillCollectionCard(node, item);
      else this.fillPosterCard(node, row, item);
      return node;
    },

    fillContinueWatchingCard(node, row, item, index) {
      node.dataset.action = "resumeProgress";
      node.dataset.cwIndex = String(row.offset + index);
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
      if (state.rows[0]?.kind === "cw" && state.rows[0].items.length) {
        state.heroItem = state.rows[0].items[this.mosaicColumn(state.rows[0])];
      } else {
        const featured = state.rows.find(
          (item) => item.kind === "poster" && !item.live && item.items.length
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
      if (details) element("mosaic-details", state.heroText).innerHTML = details;
      const text = item.episodeDescription || item.description;
      if (text) element("mosaic-hero-synopsis", state.heroText).textContent = text;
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
        if (!card.querySelector(".mosaic-open")) {
          const panel = element("mosaic-open", card);
          picture("mosaic-card-art", sized(item.background, "w780"), panel);
          if (item.logo) picture("mosaic-open-logo", sized(item.logo, "w500"), panel);
          else element("mosaic-open-title", panel).textContent = item.name;
          // The panel has to be on the page closed before it can slide open.
          void panel.offsetWidth;
        }
        state.openKey = `${row.key}|${column}`;
        this.updateMosaicView();
      }, OPEN_AFTER_MS);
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
