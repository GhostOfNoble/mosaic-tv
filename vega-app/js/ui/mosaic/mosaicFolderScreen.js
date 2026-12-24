// A collection's page, laid out and behaving like the Android app's (ui/screens/collection/FolderDetailScreen.kt): tabs
// over a grid, or a big picture over rows, whichever the collection is set to. Each has its own file; this is what they
// share: loading, the remote, and opening things.
import { LiveContent } from "../../core/live/liveContent.js";
import { CollectionsStore } from "../../data/local/collectionsStore.js";
import { LayoutPreferences } from "../../data/local/layoutPreferences.js";
import { watchedItemsRepository } from "../../data/repository/watchedItemsRepository.js";
import { Platform } from "../../platform/index.js";
import { PosterOptionsDialogController } from "../components/posterOptionsMenu.js";
import { buildWatchedTitleIdSet } from "../components/watchedTitleBadge.js";
import { focusWithoutScroll } from "../navigation/focusWithoutScroll.js";
import { Router } from "../navigation/routerState.js";
import { ScreenUtils } from "../navigation/screen.js";
import { drawHints } from "./mosaicCustomise.js";
import { createFolderData } from "./mosaicFolderData.js";
import { createFolderRows } from "./mosaicFolderRows.js";
import { createFolderTabs } from "./mosaicFolderTabs.js";
import { element, icon, image, small } from "./mosaicPosters.js";

const HOLD_MS = 500;
const WASH_MS = 120;
const DIRECTIONS = { 37: "left", 38: "up", 39: "right", 40: "down" };
const EMOJI = /[\u2600-\u27bf]|[\ud83c-\ud83e][\udc00-\udfff]|\ufe0f|\u200d/g;

const plain = (text) =>
  String(text || "")
    .replace(EMOJI, "")
    .trim();

export const MosaicFolderScreen = {
  getRouteStateKey({ collectionId, folderId } = {}) {
    return collectionId && folderId ? `folderDetail:${collectionId}:${folderId}` : null;
  },

  mount(params = {}, { isBackNavigation = false } = {}) {
    this.container = document.getElementById("folderDetail");
    ScreenUtils.show(this.container);
    this.mountToken = (this.mountToken || 0) + 1;
    this.timers = {};
    this.menu = null;
    this.ok = null;
    this.art = null;
    const key = this.getRouteStateKey(params);
    const returning = isBackNavigation && this.kept?.key === key;
    this.collection = CollectionsStore.get().find(({ id }) => String(id) === params.collectionId);
    this.folder = this.collection?.folders?.find(({ id }) => String(id) === params.folderId);
    this.container.innerHTML = "";
    this.shell = element("home-shell mosaic-page mosaic-folder", this.container);
    this.shell.tabIndex = -1;
    this.wash = element("mosaic-search-wash", this.shell);
    focusWithoutScroll(this.shell);
    if (!this.folder) {
      this.view = null;
      element("mosaic-folder-missing", this.shell, "This collection isn't here any more.");
      return;
    }
    if (!returning) {
      const { catalogTypeSuffixEnabled } = LayoutPreferences.get();
      const { collection, folder } = this;
      const showTypes = catalogTypeSuffixEnabled !== false;
      this.kept = { key, state: {}, data: createFolderData({ collection, folder, showTypes }) };
    }
    const { data, state } = this.kept;
    this.data = data;
    const tabbed =
      String(this.collection.viewMode || "TABBED_GRID").toUpperCase() === "TABBED_GRID";
    this.view = (tabbed ? createFolderTabs : createFolderRows)(this, state);
    data.resume(() => this.view?.refresh());
    if (returning) this.view.refresh();
    else void data.start();
    void this.loadWatched();
  },

  cleanup() {
    this.mountToken += 1;
    this.data?.pause();
    this.view?.stop?.();
    this.options?.destroy({ restoreFocus: false });
    this.options = null;
    Object.values(this.timers).forEach((timer) => clearTimeout(timer));
    this.container.innerHTML = "";
    this.shell = null;
    this.view = null;
    this.menu = null;
    ScreenUtils.hide(this.container);
  },

  after(name, ms, work) {
    clearTimeout(this.timers[name]);
    this.timers[name] = setTimeout(work, ms);
  },

  async loadWatched() {
    const token = this.mountToken;
    const items = await watchedItemsRepository.getAll(5000).catch(() => []);
    if (token !== this.mountToken) return;
    this.watched = buildWatchedTitleIdSet(items);
    this.view?.redraw();
  },

  /** The collection's cover and name. */
  drawTitle(parent, crest = "") {
    const { coverImageUrl = "", title } = this.folder;
    const head = element("mosaic-folder-title", parent);
    // The IPTV add-on's live tiles are portrait pictures that say nothing when small.
    const liveTile = String(coverImageUrl || "").includes("/tile.svg?");
    if (liveTile || coverImageUrl) {
      const cover = element("mosaic-folder-cover", head);
      cover.classList.toggle("is-live", liveTile);
      if (!liveTile) image(coverImageUrl, cover);
      else if (crest && !/[?&]k=today\b/.test(coverImageUrl)) image(crest, cover);
      else icon("sports_soccer", cover);
    }
    const words = element("mosaic-folder-words", head);
    const of = plain(this.collection.title);
    if (of) element("mosaic-section-label", words, of);
    element("mosaic-folder-name", words, plain(title)).dir = "auto";
    return head;
  },

  /** The page takes on the colours of a title. */
  colourPage(item) {
    const art = small(item?.background || item?.poster);
    if (art === this.art) return;
    this.art = art;
    this.after("wash", WASH_MS, () => {
      this.wash.innerHTML = "";
      if (art) image(art, this.wash);
    });
  },

  // ---- Opening things ----

  open(item, extra = {}) {
    Router.navigate("detail", {
      itemId: item.id,
      itemType: item.type || "movie",
      fallbackTitle: item.name,
      fallbackPoster: item.poster || "",
      fallbackBackground: item.background || "",
      addonBaseUrl: item.addonBaseUrl || "",
      addonId: item.addonId || "",
      addonName: item.addonName || "",
      catalogType: item.type || "movie",
      ...extra
    });
  },

  isLive: (item) => LiveContent.isLive(item.id, item.type, item.addonBaseUrl),

  showMenu(menu) {
    this.menu = menu;
  },

  closeMenu() {
    this.menu?.close();
    this.menu = null;
  },

  showHints(customising, moving) {
    drawHints(this.shell, customising, moving);
  },

  /** Nuvio's own choices for a title: its details, the library, and watched. */
  moreOptions(item) {
    this.options = this.options || this.createOptions();
    void this.options.open({ ...item, title: item.name, catalogType: item.type });
  },

  createOptions() {
    return new PosterOptionsDialogController({
      onDetails: (item) => this.open({ ...item, name: item.title }),
      onDismiss: () => {
        if (this.shell) focusWithoutScroll(this.shell);
      },
      onChanged: () => this.loadWatched()
    });
  },

  // ---- The remote ----

  onKeyDown(event) {
    if (this.options?.dialog) return true;
    if (Platform.isBackEvent(event)) {
      event.preventDefault?.();
      if (!this.consumeBackRequest()) Router.back();
      return undefined;
    }
    const code = Number(event.keyCode || 0);
    const direction = DIRECTIONS[code];
    if ((code !== 13 && !direction) || !this.view) return undefined;
    event.preventDefault?.();
    if (code === 13) this.okDown(event);
    else if (this.menu) this.menu.move(direction);
    else this.view.move(direction, event.repeat);
    return undefined;
  },

  okDown(event) {
    if (event.repeat || this.ok) return;
    const press = { held: false };
    this.ok = press;
    if (this.menu) return;
    this.after("hold", HOLD_MS, () => {
      if (this.ok === press) press.held = Boolean(this.view.hold());
    });
  },

  onKeyUp(event) {
    if (Number(event.keyCode || 0) !== 13) return;
    const press = this.ok;
    this.ok = null;
    clearTimeout(this.timers.hold);
    if (!press || press.held || !this.view) return;
    if (this.menu) this.menu.press();
    else this.view.ok();
  },

  consumeBackRequest() {
    if (this.options?.dialog) {
      this.options.destroy();
      return true;
    }
    if (this.menu) {
      this.closeMenu();
      return true;
    }
    return Boolean(this.view?.back());
  }
};
