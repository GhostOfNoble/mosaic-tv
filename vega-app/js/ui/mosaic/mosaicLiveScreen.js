// Mosaic's Live TV screen, laid out and behaving like the Android app's (ui/screens/live/LiveScreen.kt): categories,
// the channel playing in a small window, and the guide. OK plays a channel in the window, OK again fills the screen.
//
// On the stick the picture is drawn behind this page, so the page leaves a hole where the window is. Only rows near
// the screen exist, and they move with transforms.
import { Router } from "../navigation/router.js";
import { catalogRepository } from "../../data/repository/catalogRepository.js";
import { addonRepository } from "../../data/repository/addonRepository.js";
import { LayoutPreferences } from "../../data/local/layoutPreferences.js";
import { Platform } from "../../platform/index.js";
import { LiveChannels, liveDisplayName, toChannel } from "../../core/live/liveChannels.js";
import { buildCategories, joinSections, liveRows } from "../../core/live/liveCategories.js";
import { LiveGuide, nowSeconds } from "../../core/live/liveGuide.js";
import { SimpleMode } from "../../data/local/simpleModeStore.js";
import { showUpdateToast } from "../components/updateBanner.js";
import { ScreenUtils } from "../navigation/screen.js";
import { focusWithoutScroll } from "../navigation/focusWithoutScroll.js";
import { requestAppExit } from "../navigation/appExit.js";
import {
  activateLegacySidebarAction,
  getSidebarProfileState,
  renderRootSidebar,
  setLegacySidebarExpanded
} from "../components/sidebarNavigation.js";
import { createLivePlayer } from "./mosaicLivePlayer.js";
import { drawHints, openCustomiseMenu } from "./mosaicCustomise.js";
import { LiveCustomise } from "./mosaicLiveCustomise.js";
import {
  HALF_HOUR,
  clockText,
  dayClockText,
  earlierThan,
  guideCells,
  guideLayout,
  guideScroll,
  laterThan,
  listScroll,
  pickedProgramme,
  timeLeft,
  visibleRows,
  windowStart
} from "./mosaicLiveModel.js";

const REST_MS = 250;
const HOLD_MS = 500;
const MAX_PAGES = 6;
const MANIFEST_MS = 4_000;
const BANNER_MS = 4_000;
const WATCHED_MS = 60_000;
const TICK_MS = 15_000;
const PREVIEW = Object.freeze({ left: 546, top: 140, width: 480, height: 270 });
const FAVOURITES = "favourites";
const RECENT = "recent";

const DIRECTIONS = { 37: "left", 38: "up", 39: "right", 40: "down" };
const CHANNEL_UP = new Set([427, 33]);
const CHANNEL_DOWN = new Set([428, 34]);

const EMPTY_TEXT = {
  [FAVOURITES]: "No favourites yet. Hold OK on a channel to add it.",
  [RECENT]: "Channels you watch show here.",
  catalog: "No channels in this group."
};

function element(className, parent = null, text = "") {
  const node = document.createElement("div");
  node.className = className;
  if (text) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

function icon(name, parent) {
  const node = element("mosaic-live-icon material-icons", parent, name);
  node.setAttribute("aria-hidden", "true");
  return node;
}

const move = (node, top) => {
  if (node.mosaicTop === top) return;
  node.mosaicTop = top;
  node.style.transform = `translate3d(0, ${top}px, 0)`;
};

async function loadSource({ addon, catalog }) {
  const items = [];
  const seen = new Set();
  const supportsSkip = (catalog.extra || []).some(({ name }) => name === "skip");
  let skip = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await catalogRepository.getCatalog({
      addonBaseUrl: addon.baseUrl,
      addonId: addon.id,
      addonName: addon.displayName || addon.name,
      catalogId: catalog.id,
      catalogName: catalog.name,
      type: catalog.apiType,
      skip,
      skipStep: catalog.pageSize || 100,
      supportsSkip,
      forceRefresh: true
    });
    if (result?.status !== "success") {
      if (page === 0) return null;
      break;
    }
    const fresh = (result.data?.items || []).filter(({ id }) => id && !seen.has(id));
    fresh.forEach(({ id }) => seen.add(id));
    items.push(...fresh.map((item) => toChannel({ ...item, addonBaseUrl: addon.baseUrl })));
    if (!fresh.length || !result.data?.hasMore) break;
    skip = result.data.nextSkip;
  }
  return items;
}

/** Every part of a category. A part the add-on doesn't answer for keeps what was saved. */
async function loadCategory(group) {
  const saved = LiveChannels.savedList(group.key) || [];
  let answered = false;
  const parts = await Promise.all(
    group.sections.map(async ({ title, sources }) => {
      const lists = await Promise.all(
        sources.map((source) => loadSource(source).catch(() => null))
      );
      if (lists.every((list) => !list)) {
        return saved.find((part) => part.title === title) || { title, channels: [] };
      }
      answered = true;
      return { title, channels: lists.flatMap((list) => list || []) };
    })
  );
  if (answered) LiveChannels.saveList(group.key, parts);
  return answered || saved.length ? parts : null;
}

async function loadGroups() {
  const installed = await addonRepository.getInstalledAddons();
  const live = installed.filter((addon) => liveRows([addon]).length);
  const fresh = await Promise.all(
    live.map(async (addon) => {
      const result = await addonRepository
        .fetchAddon(addon.baseUrl, { force: true, timeoutMs: MANIFEST_MS })
        .catch(() => null);
      return result?.status === "success" ? result.data : addon;
    })
  );
  return buildCategories(liveRows(fresh));
}

export const MosaicLiveScreen = {
  getRouteStateKey: () => "live",

  /** `play`: a channel to open straight away, full screen (a reminder that has come due). */
  async mount({ play = null, returnHome = false } = {}) {
    this.returnHome = returnHome;
    this.container = document.getElementById("live");
    ScreenUtils.show(this.container);
    this.mountToken = (this.mountToken || 0) + 1;
    const token = this.mountToken;
    this.zone = "loading";
    this.customising = false;
    this.moving = null;
    this.allGroups = [
      { key: FAVOURITES, name: "Favourites", kind: FAVOURITES },
      { key: RECENT, name: "Recent", kind: RECENT }
    ];
    this.groups = LiveCustomise.groups(this.allGroups, false);
    this.groupsLoaded = false;
    this.group = 0;
    this.groupScroll = 0;
    this.parts = [];
    this.hiddenChannels = new Set();
    this.channels = [];
    this.headings = [];
    this.layout = guideLayout(0);
    this.focused = 0;
    this.scroll = 0;
    this.cursor = null;
    this.loading = true;
    this.rowNodes = new Map();
    this.enterWhenLoaded = true;
    this.player = createLivePlayer({ onChange: (state) => this.onPlayer(state) });
    this.draw();
    this.offGuide = LiveGuide.onChange(() => this.scheduleGuideDraw());
    this.tick = setInterval(() => this.onTick(), TICK_MS);

    if (play) {
      this.playNow(play);
    } else {
      const last = LiveChannels.last();
      if (last) this.player.open(last);
    }
    getSidebarProfileState()
      .then((profile) => {
        if (token !== this.mountToken) return;
        this.profile = profile;
        this.drawMenu();
      })
      .catch(() => {});
    try {
      const groups = await loadGroups();
      if (token !== this.mountToken) return;
      this.allGroups = [...this.allGroups, ...groups];
      const picked = this.groups[this.group]?.key;
      this.groups = LiveCustomise.groups(this.allGroups, this.customising);
      this.group = Math.max(
        0,
        this.groups.findIndex(({ key }) => key === picked)
      );
    } catch (error) {
      console.warn("Live TV could not load its categories", error);
      if (token !== this.mountToken) return;
    }
    this.groupsLoaded = true;
    const at = this.groups.findIndex(({ key }) => key === LiveChannels.lastGroup());
    this.drawGroups();
    // A group picked while the categories were still loading stays picked.
    if (this.zone === "loading" || this.enterWhenLoaded || play) {
      const first = this.groups.findIndex(({ kind }) => kind === "catalog");
      this.selectGroup(at >= 0 ? at : Math.max(0, first), { now: true });
    }
  },

  cleanup() {
    this.mountToken += 1;
    [
      this.tick,
      this.guideTimer,
      this.groupTimer,
      this.bannerTimer,
      this.watchTimer,
      this.holdTimer
    ].forEach((timer) => clearTimeout(timer));
    cancelAnimationFrame(this.drawFrame);
    this.drawFrame = 0;
    this.offGuide?.();
    this.player?.stop();
    this.player?.place(null);
    this.container.innerHTML = "";
    this.shell = null;
    ScreenUtils.hide(this.container);
  },

  // ---- The page ----

  draw() {
    this.container.innerHTML = "";
    const shell = element("home-shell mosaic-live", this.container);
    shell.tabIndex = -1;
    this.shell = shell;
    this.wash = element("mosaic-live-wash", shell);
    const page = element("mosaic-live-page", shell);
    this.title = element("mosaic-page-title", page);
    element("mosaic-star", this.title);
    this.title.append("Live TV");
    this.clock = element("mosaic-live-clock", page, clockText(nowSeconds()));
    element("mosaic-section-label mosaic-live-groups-label", page, "Categories");
    this.groupList = element("mosaic-live-groups", page);
    this.groupTrack = element("mosaic-live-track", this.groupList);
    element("mosaic-live-divider", page);
    this.preview = element("mosaic-live-preview", page);
    this.now = element("mosaic-live-now", page);
    this.message = element("mosaic-live-message", page);
    this.guide = element("mosaic-live-guide", page);
    this.times = element("mosaic-live-times", this.guide);
    this.grid = element("mosaic-live-grid", this.guide);
    this.track = element("mosaic-live-track", this.grid);
    this.nowDot = element("mosaic-live-now-dot", this.guide);
    this.nowLine = element("mosaic-live-now-line", this.guide);
    this.full = element("mosaic-live-full", shell);
    this.drawMenu();
    // The stick draws the picture behind the page; elsewhere the page has nothing to show through to.
    shell.classList.toggle("has-window", this.player.place(PREVIEW));
    this.drawGroups();
    this.drawGuide();
    this.drawPreview();
    focusWithoutScroll(shell);
  },

  drawMenu() {
    const focused = this.shell.querySelector(".root-sidebar .focused")?.dataset.action;
    this.shell.querySelector(".root-sidebar")?.remove();
    this.shell.insertAdjacentHTML(
      "beforeend",
      renderRootSidebar({
        selectedRoute: "live",
        profile: this.profile,
        layout: LayoutPreferences.get(),
        expanded: this.zone === "menu"
      })
    );
    if (focused) this.shell.querySelector(`[data-action="${focused}"]`)?.classList.add("focused");
  },

  drawGroups() {
    this.groupTrack.innerHTML = "";
    this.groupNodes = this.groups.map(({ name, key }) => {
      const node = element("mosaic-live-group", this.groupTrack);
      element("mosaic-star", node);
      element("mosaic-live-group-name", node, name);
      if (this.customising && LiveCustomise.isGroupHidden(key)) {
        icon("visibility_off", element("mosaic-hidden-mark", node));
      }
      node.classList.toggle("is-moving", this.moving?.group === key);
      return node;
    });
    this.updateGroups();
  },

  updateGroups() {
    this.groupNodes.forEach((node, index) => {
      node.classList.toggle("is-selected", index === this.group);
      node.classList.toggle("is-focused", index === this.group && this.zone === "groups");
    });
    this.groupScroll = listScroll(this.group, this.groups.length, this.groupScroll);
    move(this.groupTrack, -this.groupScroll);
  },

  focusedChannel() {
    return this.channels[this.focused] || null;
  },

  scheduleGuideDraw() {
    if (this.drawFrame) return;
    this.drawFrame = requestAnimationFrame(() => {
      this.drawFrame = 0;
      if (!this.shell) return;
      if (this.zone === "full") this.drawFull();
      else this.drawGuide();
    });
  },

  /** The guide from scratch: a new list, a new time, or programmes that have just arrived. */
  drawGuide() {
    const now = nowSeconds();
    this.windowStart = windowStart(now, this.cursor);
    const text = this.messageText();
    this.message.textContent = text;
    this.guide.classList.toggle("is-hidden", Boolean(text));
    this.track.innerHTML = "";
    this.rowNodes.clear();
    this.layout.marks.forEach(({ top, title }) => {
      const node = element("mosaic-live-heading", this.track, title);
      node.style.top = `${top}px`;
    });
    this.times.innerHTML = "";
    this.times.classList.toggle("is-later", this.cursor !== null);
    if (this.cursor !== null) element("mosaic-live-back", this.times, "Back: now");
    const part = 100 / 4;
    for (let slot = 0; slot < 4; slot += 1) {
      const node = element(
        "mosaic-live-time",
        element("mosaic-live-slot", this.times),
        dayClockText(this.windowStart + slot * HALF_HOUR, now)
      );
      node.parentNode.style.left = `calc(316px + (100% - 316px) * ${(slot * part) / 100})`;
    }
    const fraction = (now - this.windowStart) / (4 * HALF_HOUR);
    const inView = fraction >= 0 && fraction < 1;
    [this.nowDot, this.nowLine].forEach((node) => {
      node.classList.toggle("is-hidden", !inView);
      node.style.left = `calc(316px + (100% - 316px) * ${fraction})`;
    });
    this.updateGuide();
  },

  messageText() {
    if (this.channels.length) return "";
    if (!this.groupsLoaded || this.loading) return "Loading channels…";
    if (this.allGroups.length <= 2) return "No live TV addon is installed.";
    return EMPTY_TEXT[this.groups[this.group].kind];
  },

  /** Moves the list to the focused row, adding rows that come near the screen and dropping the rest. */
  updateGuide() {
    this.scroll = guideScroll(this.layout, this.focused, this.scroll);
    move(this.track, -this.scroll);
    const visible = visibleRows(this.layout, this.scroll);
    const keep = new Set(visible);
    this.rowNodes.forEach((node, index) => {
      if (keep.has(index)) return;
      node.remove();
      this.rowNodes.delete(index);
    });
    visible.forEach((index) => {
      if (!this.rowNodes.has(index)) this.rowNodes.set(index, this.createRow(index));
    });
    this.markRows();
    this.drawNow();
    clearTimeout(this.guideTimer);
    this.guideTimer = setTimeout(() => {
      const shown = visibleRows(this.layout, this.scroll, 0).map((index) => this.channels[index]);
      LiveGuide.load(shown);
    }, REST_MS);
  },

  createRow(index) {
    const channel = this.channels[index];
    const node = element("mosaic-live-row", this.track);
    node.style.top = `${this.layout.rows[index].top}px`;
    if (this.hiddenChannels.has(channel.id)) {
      icon("visibility_off", element("mosaic-hidden-mark", node));
    }
    node.classList.toggle("is-moving", this.moving?.channel === channel.id);
    const label = element("mosaic-live-channel", node);
    element("mosaic-live-number", label, String(index + 1));
    element("mosaic-live-name", label, liveDisplayName(channel.name));
    const now = nowSeconds();
    const cells = element("mosaic-live-cells", node);
    const list = guideCells(
      LiveGuide.upcoming(channel.id, now),
      this.windowStart,
      now,
      this.cursor
    );
    const restart = LiveGuide.restartable(channel.id, now);
    if (!list.length) {
      const cell = element("mosaic-live-cell is-picked is-now is-empty", cells);
      const text = element("mosaic-live-cell-text", cell);
      element("mosaic-live-cell-title", text, liveDisplayName(channel.name));
      element("mosaic-live-cell-time", text, "No guide");
      element("mosaic-live-tag", cell, "LIVE");
    }
    list.forEach(({ programme, picked, isNow, clipped, left, width }) => {
      const cell = element("mosaic-live-cell", cells);
      cell.classList.toggle("is-picked", picked);
      cell.classList.toggle("is-now", isNow);
      cell.style.left = `${left}px`;
      cell.style.width = `${width}px`;
      const text = element("mosaic-live-cell-text", cell);
      element("mosaic-live-cell-title", text, programme.title);
      const ends = `to ${clockText(programme.end)}`;
      element(
        "mosaic-live-cell-time",
        text,
        clipped ? ends : `${clockText(programme.start)} ${ends}`
      );
      if (isNow && restart) icon("replay", cell);
      if (LiveGuide.hasReminder(channel.id, programme)) icon("notifications_active", cell);
      if (isNow) element("mosaic-live-tag", cell, "LIVE");
    });
    return node;
  },

  markRows() {
    const { channel, status } = this.player.state;
    const inGuide = this.zone === "channels" || this.zone === "hold";
    this.rowNodes.forEach((node, index) => {
      node.classList.toggle("is-focused", inGuide && index === this.focused);
      node.classList.toggle(
        "is-playing",
        status === "playing" && this.channels[index]?.id === channel?.id
      );
    });
  },

  /** What's on, beside the picture. */
  drawNow() {
    const { now: panel } = this;
    const channel = this.focusedChannel() || this.player.state.channel;
    panel.innerHTML = "";
    if (!channel) return;
    const now = nowSeconds();
    const name = liveDisplayName(channel.name);
    const head = element("mosaic-live-now-head", panel);
    if (this.focusedChannel()) element("mosaic-live-now-number", head, String(this.focused + 1));
    element("mosaic-live-now-name", head, name);
    const upcoming = LiveGuide.upcoming(channel.id, now);
    const later = pickedProgramme(upcoming, this.cursor, now);
    const on = LiveGuide.nowAndNext(channel.id, now);
    const shown = later || on.now;
    element("mosaic-live-now-title", panel, shown?.title || name);
    const line = element("mosaic-live-now-line-text", panel);
    if (shown) {
      element("mosaic-live-gold", line, later ? "Later" : "Now");
      element("", line, `${dayClockText(shown.start, now)} to ${clockText(shown.end)}`);
    } else {
      element("", line, "No programme guide for this channel");
    }
    if (shown && !later) {
      const bar = element("mosaic-live-progress", line);
      element("", bar).style.width =
        `${Math.min(100, (100 * (now - shown.start)) / (shown.end - shown.start))}%`;
      element("", line, timeLeft(shown, now));
    }
    const restart = later ? null : LiveGuide.restartable(channel.id, now);
    if (restart) {
      const minutes = Math.floor((now - restart.start) / 60);
      const hint = element("mosaic-live-now-line-text mosaic-live-gold", panel);
      icon("replay", hint);
      element("", hint, `Hold OK · Watch from the start (started ${minutes} min ago)`);
    }
    if (shown?.description) {
      const about = element("mosaic-live-about", panel, shown.description);
      about.classList.toggle("is-short", Boolean(restart));
    }
    const foot = element("mosaic-live-now-foot", panel);
    if (later) {
      const set = LiveGuide.hasReminder(channel.id, later);
      icon(set ? "notifications_active" : "notifications_none", foot);
      element("", foot, set ? "Reminder set. OK to cancel it" : "OK: remind me when it starts");
    } else if (on.next) {
      element("mosaic-live-muted", foot, "Next");
      element("mosaic-live-next", foot, `${clockText(on.next.start)}  ${on.next.title}`);
    } else {
      const same = this.player.state.channel?.id === channel.id;
      element(
        "mosaic-live-muted",
        foot,
        same ? "OK to watch full screen" : "OK to play it in the preview, OK again for full screen"
      );
    }
  },

  drawPreview() {
    const { status, channel } = this.player.state;
    const box = this.preview;
    box.innerHTML = "";
    box.className = `mosaic-live-preview is-${status}`;
    const focused = this.zone === "preview";
    box.classList.toggle("is-focused", focused);
    if (status === "tuning") {
      element("mosaic-live-spinner", box);
      element("", box, "Tuning in…");
    } else if (status === "failed") {
      element("", box, "This channel didn't start. OK tries it full screen.");
    } else if (status === "playing") {
      element("mosaic-live-dot", box);
    }
    if (focused) {
      const pill = element("mosaic-live-pill is-end", box);
      icon("fullscreen", pill);
      element("", pill, "Full screen");
    } else if (channel && status !== "failed" && channel.id !== this.focusedChannel()?.id) {
      element("mosaic-live-pill", box, liveDisplayName(channel.name));
    }
  },

  onPlayer({ status, channel, recording }) {
    if (!this.shell) return;
    this.drawPreview();
    this.markRows();
    if (this.zone === "full") this.drawFull();
    clearTimeout(this.watchTimer);
    if (status === "playing" && !recording) {
      this.watchTimer = setTimeout(() => LiveChannels.countWatched(channel), WATCHED_MS);
    }
  },

  onTick() {
    const now = nowSeconds();
    this.clock.textContent = clockText(now);
    if (this.cursor !== null && this.cursor <= now) this.cursor = null;
    // Redrawn once a minute, and never behind the full-screen picture.
    const minute = Math.floor(now / 60);
    if (minute === this.minute || this.moving || this.zone === "full" || this.zone === "hold")
      return;
    this.minute = minute;
    this.drawGuide();
  },

  // ---- Categories and channels ----

  selectGroup(index, { now = false } = {}) {
    if (!this.groups[index]) return;
    this.group = index;
    this.updateGroups();
    clearTimeout(this.groupTimer);
    const group = this.groups[index];
    this.loading = true;
    const saved =
      group.kind === FAVOURITES
        ? [{ title: "", channels: LiveChannels.favourites() }]
        : group.kind === RECENT
          ? [{ title: "", channels: LiveChannels.recent() }]
          : LiveChannels.savedList(group.key);
    this.cursor = null;
    this.focused = 0;
    this.scroll = 0;
    if (group.kind !== "catalog") this.loading = false;
    this.showChannels(saved || [], { fresh: true });
    if (group.kind !== "catalog") return;
    this.groupTimer = setTimeout(() => this.refreshGroup(group), now ? 0 : REST_MS);
  },

  async refreshGroup(group) {
    const token = this.mountToken;
    const parts = await loadCategory(group);
    if (token !== this.mountToken || this.groups[this.group]?.key !== group.key) return;
    this.loading = false;
    if (parts) this.showChannels(parts);
    else this.drawGuide();
  },

  showChannels(parts, { fresh = false } = {}) {
    const wanted = fresh ? this.player.state.channel?.id : this.focusedChannel()?.id;
    this.parts = parts;
    const { parts: shown, hidden } = LiveCustomise.parts(
      this.groups[this.group].key,
      parts,
      this.customising
    );
    this.hiddenChannels = hidden;
    const joined = joinSections(shown);
    this.channels = joined.channels;
    this.headings = joined.headings;
    this.layout = guideLayout(this.channels.length, this.headings);
    const at = this.channels.findIndex(({ id }) => id === wanted);
    this.focused = at >= 0 ? at : Math.max(0, Math.min(this.focused, this.channels.length - 1));
    this.drawGuide();
    if (this.enterWhenLoaded && this.channels.length) {
      this.enterWhenLoaded = false;
      this.setZone("channels");
    } else if (this.zone === "loading" && !this.loading) {
      this.setZone("groups");
    } else if (this.zone === "channels" && !this.channels.length) {
      this.setZone("groups");
    }
  },

  setZone(zone) {
    // Mum mode has no menu: where it would be, you go Home.
    if (zone === "menu" && SimpleMode.isActive()) {
      Router.navigate("home");
      return;
    }
    this.zone = zone;
    const inMenu = zone === "menu";
    this.shell.querySelectorAll(".root-sidebar .focused").forEach((node) => {
      node.classList.remove("focused");
    });
    setLegacySidebarExpanded(this.shell, inMenu);
    if (inMenu) this.focusMenuItem(this.shell.querySelector('[data-action="gotoLive"]'));
    else focusWithoutScroll(this.shell);
    this.updateGroups();
    this.markRows();
    this.drawPreview();
  },

  focusMenuItem(node) {
    if (!node) return;
    this.shell.querySelectorAll(".root-sidebar .focused").forEach((item) => {
      item.classList.remove("focused");
    });
    node.classList.add("focused");
    focusWithoutScroll(node);
  },

  focusChannels() {
    if (this.channels.length) this.setZone("channels");
    else this.enterWhenLoaded = this.loading;
  },

  watch(channel) {
    LiveChannels.onStarted(channel);
    const group = this.groups[this.group];
    if (group?.kind === "catalog") LiveChannels.setLastGroup(group.key);
  },

  playNow(channel) {
    if (this.zone === "hold") this.closeHold();
    if (this.zone === "groupMenu") this.closeGroupMenu();
    if (this.moving) this.recustomise({ moving: null });
    this.enterWhenLoaded = false;
    LiveChannels.onStarted(channel);
    this.player.open(channel);
    this.enterFull();
  },

  okOnChannel(channel) {
    const { channel: playing, status, recording } = this.player.state;
    if (playing?.id === channel.id && !recording) {
      if (status === "failed") this.player.open(channel);
      this.watch(channel);
      this.enterFull();
      return;
    }
    this.watch(channel);
    this.player.open(channel);
    this.drawNow();
  },

  // ---- Customise: hiding and moving categories and channels ----

  /** Draws both lists again after a change, keeping the same category and channel picked. */
  recustomise(change = {}) {
    Object.assign(this, change);
    const { key } = this.groups[this.group];
    this.groups = LiveCustomise.groups(this.allGroups, this.customising);
    const at = this.groups.findIndex((group) => group.key === key);
    this.group = Math.max(0, at);
    this.drawGroups();
    drawHints(this.shell, this.customising, this.moving);
    if (at < 0) this.selectGroup(0);
    else this.showChannels(this.parts);
  },

  openGroupMenu() {
    const group = this.groups[this.group];
    const items = LiveCustomise.menu(group, this.customising, {
      set: (hidden) => {
        LiveCustomise.setGroupHidden(group.key, hidden);
        this.recustomise({ customising: this.customising || hidden });
      },
      move: () => this.recustomise({ customising: true, moving: { group: group.key } }),
      showHidden: () => this.recustomise({ customising: true })
    });
    this.zone = "groupMenu";
    this.groupMenu = openCustomiseMenu(
      this.shell,
      this.groupNodes[this.group],
      group.name,
      items,
      () => this.closeGroupMenu()
    );
  },

  closeGroupMenu() {
    this.groupMenu.close();
    this.groupMenu = null;
    this.setZone("groups");
  },

  moveItem(step) {
    const { group, channel } = this.moving;
    const moved = group
      ? LiveCustomise.moveGroup(this.groups, group, step)
      : LiveCustomise.moveChannel(this.groups[this.group].key, this.parts, channel, step);
    if (moved) this.recustomise();
  },

  // ---- Full screen ----

  enterFull() {
    this.setZone("full");
    this.shell.classList.add("is-full");
    this.player.place(null);
    this.showBanner();
  },

  leaveFull() {
    clearTimeout(this.bannerTimer);
    this.shell.classList.remove("is-full");
    this.player.place(PREVIEW);
    const at = this.channels.findIndex(({ id }) => id === this.player.state.channel?.id);
    if (at >= 0) this.focused = at;
    this.drawGuide();
    this.setZone("preview");
  },

  showBanner() {
    this.bannerShown = true;
    this.drawFull();
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      this.bannerShown = false;
      this.full.querySelector(".mosaic-live-banner")?.classList.add("is-away");
    }, BANNER_MS);
  },

  drawFull() {
    const { status, channel, recording } = this.player.state;
    this.full.innerHTML = "";
    if (status === "tuning") element("mosaic-live-spinner", this.full);
    if (status === "failed") {
      element("mosaic-live-full-text", this.full, "This channel didn't start. OK tries it again.");
    }
    if (!channel || !this.bannerShown) return;
    const now = nowSeconds();
    const on = LiveGuide.nowAndNext(channel.id, now);
    const banner = element("mosaic-live-banner", this.full);
    const head = element("mosaic-live-banner-head", banner);
    const at = this.channels.findIndex(({ id }) => id === channel.id);
    if (at >= 0) element("mosaic-live-gold", head, String(at + 1));
    element("mosaic-live-banner-name", head, liveDisplayName(channel.name));
    const programme = recording || on.now;
    if (programme) {
      const span = `${clockText(programme.start)} - ${clockText(programme.end)}`;
      element("mosaic-live-banner-now", banner, `${span}  ${programme.title}`);
    }
    if (recording) {
      element("mosaic-live-banner-next", banner, "From the start · Hold OK to watch live");
    } else if (on.next) {
      const next = `Next ${clockText(on.next.start)}  ${on.next.title}`;
      element("mosaic-live-banner-next", banner, next);
    }
  },

  zap(step) {
    if (!this.channels.length) return;
    const at = this.channels.findIndex(({ id }) => id === this.player.state.channel?.id);
    const count = this.channels.length;
    const next = this.channels[(Math.max(0, at) + step + count) % count];
    this.watch(next);
    this.player.open(next);
    LiveGuide.load([next]);
    this.showBanner();
  },

  // ---- Hold OK ----

  openHold() {
    const { channel: playing, recording } = this.player.state;
    const from = this.zone;
    const channel = from === "full" ? playing : this.focusedChannel();
    if (!channel) return;
    const now = nowSeconds();
    const programme = LiveGuide.restartable(channel.id, now);
    const url = programme ? LiveGuide.restartUrl(channel, programme) : "";
    const inRecording = recording && playing?.id === channel.id;
    const actions = [];
    if (inRecording) {
      actions.push({
        icon: "live_tv",
        text: "Watch live",
        run: () => {
          this.player.open(channel);
          this.enterFull();
        }
      });
    } else if (url) {
      actions.push({
        icon: "replay",
        text: "From the start",
        run: () => {
          this.watch(channel);
          this.player.openRecording(channel, programme, url);
          this.enterFull();
        }
      });
    }
    const favourite = LiveChannels.isFavourite(channel.id);
    actions.push({
      icon: favourite ? "star" : "star_border",
      text: favourite ? "Remove from Favourites" : "Add to Favourites",
      run: () => {
        const added = LiveChannels.toggleFavourite(channel);
        const name = liveDisplayName(channel.name);
        showUpdateToast(added ? `${name} added to Favourites` : `${name} removed from Favourites`);
        if (this.groups[this.group].kind === FAVOURITES) this.selectGroup(this.group);
      }
    });
    if (from === "channels") actions.push(...this.customiseActions(channel));
    this.hold = { actions, at: 0, from };
    this.zone = "hold";
    const back = element("mosaic-live-hold", this.shell);
    const box = element("mosaic-live-hold-box", back);
    if (programme) {
      const minutes = Math.floor((now - programme.start) / 60);
      const started = `Started at ${clockText(programme.start)} · ${minutes} min ago`;
      element("mosaic-live-gold mosaic-live-hold-started", box, started);
    }
    const name = liveDisplayName(channel.name);
    element("mosaic-live-hold-title", box, programme?.title || name);
    if (programme) element("mosaic-live-hold-name", box, name);
    const rows = [element("mosaic-live-hold-actions", box)];
    if (from === "channels") rows.push(element("mosaic-live-hold-actions", box));
    this.hold.nodes = actions.map((action) => {
      const node = element("mosaic-live-button", rows[action.row || 0]);
      icon(action.icon, node);
      element("", node, action.text);
      return node;
    });
    this.hold.back = back;
    this.markHold();
  },

  /** Hide and Move, on a line of their own. */
  customiseActions(channel) {
    const { key } = this.groups[this.group];
    const hidden = this.hiddenChannels.has(channel.id);
    return [
      {
        row: 1,
        icon: hidden ? "visibility" : "visibility_off",
        text: hidden ? "Show" : "Hide",
        run: () => {
          LiveCustomise.setChannelHidden(key, this.parts, channel.id, !hidden);
          this.recustomise({ customising: true });
        }
      },
      {
        row: 1,
        icon: "swap_vert",
        text: "Move",
        run: () => this.recustomise({ customising: true, moving: { channel: channel.id } })
      }
    ];
  },

  markHold() {
    this.hold.nodes.forEach((node, index) => {
      node.classList.toggle("is-focused", index === this.hold.at);
    });
  },

  closeHold() {
    const { from, back } = this.hold;
    back.remove();
    this.hold = null;
    this.zone = from;
    this.markRows();
  },

  // ---- The remote ----

  onKeyDown(event) {
    if (Platform.isBackEvent(event)) {
      event.preventDefault?.();
      this.consumeBackRequest();
      return;
    }
    const code = Number(event.keyCode || 0);
    if (code === 13) {
      event.preventDefault?.();
      this.okDown(event);
      return;
    }
    const direction = DIRECTIONS[code];
    if (this.zone === "full" && (CHANNEL_UP.has(code) || CHANNEL_DOWN.has(code))) {
      this.zap(CHANNEL_UP.has(code) ? -1 : 1);
      return;
    }
    if (!direction) return;
    event.preventDefault?.();
    this.move(direction, event.repeat);
  },

  okDown(event) {
    if (event.repeat || this.ok) return;
    this.ok = { held: false };
    if (this.moving || !["groups", "channels", "full"].includes(this.zone)) return;
    const press = this.ok;
    this.holdTimer = setTimeout(() => {
      if (this.ok !== press || !this.shell) return;
      press.held = true;
      if (this.zone === "groups") this.openGroupMenu();
      else this.openHold();
    }, HOLD_MS);
  },

  onKeyUp(event) {
    if (Number(event.keyCode || 0) !== 13) return;
    clearTimeout(this.holdTimer);
    const press = this.ok;
    this.ok = null;
    // The page before this one may have been left with OK still down.
    if (!press || press.held) return;
    this.pressOk();
  },

  pressOk() {
    const channel = this.focusedChannel();
    if (this.moving) {
      this.recustomise({ moving: null });
    } else if (this.zone === "groupMenu") {
      const menu = this.groupMenu;
      this.closeGroupMenu();
      menu.press();
    } else if (this.zone === "menu") {
      const node = this.shell.querySelector(".root-sidebar .focused");
      activateLegacySidebarAction(node?.dataset.action, "live");
    } else if (this.zone === "groups") {
      this.focusChannels();
    } else if (this.zone === "preview") {
      const { channel: playing } = this.player.state;
      if (playing) this.okOnChannel(playing);
      if (this.zone !== "full") this.enterFull();
    } else if (this.zone === "full") {
      if (this.player.state.status === "failed") this.player.open(this.player.state.channel);
      this.showBanner();
    } else if (this.zone === "hold") {
      const action = this.hold.actions[this.hold.at];
      this.closeHold();
      action.run();
    } else if (this.zone === "channels" && channel) {
      const now = nowSeconds();
      const later = pickedProgramme(LiveGuide.upcoming(channel.id, now), this.cursor, now);
      if (!later) return this.okOnChannel(channel);
      const set = LiveGuide.toggleReminder(channel, later);
      showUpdateToast(
        set
          ? `Reminder set: ${later.title}. Mosaic will switch over when it starts.`
          : `Reminder removed: ${later.title}`
      );
    }
    return undefined;
  },

  move(direction, repeat) {
    const step = direction === "up" ? -1 : 1;
    const vertical = direction === "up" || direction === "down";
    if (this.moving) {
      if (vertical) this.moveItem(step);
      return undefined;
    }
    if (this.zone === "groupMenu") return this.groupMenu.move(direction);
    if (this.zone === "menu") {
      if (direction === "right") return this.leaveMenu();
      if (!vertical) return undefined;
      const nodes = [...this.shell.querySelectorAll(".root-sidebar .focusable")];
      const at = nodes.findIndex((node) => node.classList.contains("focused"));
      return this.focusMenuItem(nodes[at + step]);
    }
    if (this.zone === "loading") {
      if (direction === "left") this.setZone("menu");
      return undefined;
    }
    if (this.zone === "groups") {
      if (vertical && this.groups[this.group + step]) return this.selectGroup(this.group + step);
      if (direction === "right") return this.focusChannels();
      if (direction === "left" && !repeat) this.setZone("menu");
      return undefined;
    }
    if (this.zone === "preview") {
      if (direction === "down") this.focusChannels();
      if (direction === "left") this.setZone("groups");
      return undefined;
    }
    if (this.zone === "full") {
      if (vertical) this.zap(step);
      return undefined;
    }
    if (this.zone === "hold") {
      const { actions, at } = this.hold;
      const line = actions[at].row || 0;
      const next = vertical
        ? actions.findIndex(({ row = 0 }) => row === line + step)
        : at + (direction === "left" ? -1 : 1);
      if (actions[next] && (vertical || (actions[next].row || 0) === line)) {
        this.hold.at = next;
        this.markHold();
      }
      return undefined;
    }
    return vertical ? this.moveRow(step) : this.moveTime(direction, repeat);
  },

  leaveMenu() {
    if (this.channels.length) return this.setZone("channels");
    return this.setZone(this.loading ? "loading" : "groups");
  },

  moveRow(step) {
    if (this.focused + step < 0) return this.setZone("preview");
    if (!this.channels[this.focused + step]) return undefined;
    this.focused += step;
    this.updateGuide();
    this.drawPreview();
    return undefined;
  },

  moveTime(direction, repeat) {
    const now = nowSeconds();
    const programmes = LiveGuide.upcoming(this.focusedChannel().id, now);
    if (direction === "left" && this.cursor === null) {
      if (!repeat) this.setZone("groups");
      return;
    }
    const next =
      direction === "right"
        ? laterThan(programmes, this.cursor, now)
        : earlierThan(programmes, this.cursor, now);
    if (direction === "right" && next === null) return;
    this.cursor = next;
    this.drawGuide();
  },

  /** Back goes one step at a time: full screen, the time picked, the channels, the categories, the menu. */
  consumeBackRequest() {
    if (this.zone === "hold") this.closeHold();
    else if (this.zone === "groupMenu") this.closeGroupMenu();
    else if (this.moving) this.recustomise({ moving: null });
    else if (this.zone === "full" && this.returnHome) Router.navigate("home");
    else if (this.zone === "full") this.leaveFull();
    else if (this.customising) this.recustomise({ customising: false });
    else if (this.zone === "channels" && this.cursor !== null) {
      this.cursor = null;
      this.drawGuide();
    } else if (this.zone === "channels" || this.zone === "preview") this.setZone("groups");
    else if (this.zone === "groups" || this.zone === "loading") this.setZone("menu");
    else return this.leaveFromMenu();
    return true;
  },

  leaveFromMenu() {
    const home = this.shell.querySelector('[data-action="gotoHome"]');
    if (home.classList.contains("focused")) requestAppExit();
    else this.focusMenuItem(home);
    return true;
  }
};
