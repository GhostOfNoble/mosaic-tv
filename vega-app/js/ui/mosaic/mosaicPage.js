// What Mosaic's own pages share: the menu beside them, OK on letting go of the button, timers that end with the page,
// a small menu on top, and the wash of colour behind everything. A page adds `draw`, `move`, `okPressed`, `enter`
// (focus comes back from the menu) and, when Back has steps of its own, `stepBack`.
import { SimpleMode } from "../../data/local/simpleModeStore.js";
import { Router } from "../navigation/router.js";
import { LayoutPreferences } from "../../data/local/layoutPreferences.js";
import { Platform } from "../../platform/index.js";
import {
  activateLegacySidebarAction,
  getSidebarProfileState,
  renderRootSidebar,
  setLegacySidebarExpanded
} from "../components/sidebarNavigation.js";
import { focusWithoutScroll } from "../navigation/focusWithoutScroll.js";
import { ScreenUtils } from "../navigation/screen.js";
import { element, image, small } from "./mosaicPosters.js";

const WASH_MS = 120;
const DIRECTIONS = { 37: "left", 38: "up", 39: "right", 40: "down" };

export const mosaicPage = ({ route, action }) => ({
  getRouteStateKey: () => route,

  openPage(className) {
    this.container = document.getElementById(route);
    ScreenUtils.show(this.container);
    this.mountToken = (this.mountToken || 0) + 1;
    this.timers = {};
    this.menu = null;
    this.art = null;
    this.ok = false;
    this.container.innerHTML = "";
    this.shell = element(`home-shell mosaic-page ${className}`, this.container);
    this.shell.tabIndex = -1;
    this.wash = element("mosaic-search-wash", this.shell);
    this.page = element("mosaic-page-content", this.shell);
    this.drawMenu();
    focusWithoutScroll(this.shell);
    const token = this.mountToken;
    getSidebarProfileState()
      .then((profile) => {
        if (token !== this.mountToken) return;
        this.profile = profile;
        this.drawMenu();
      })
      .catch(() => {});
    return token;
  },

  cleanup() {
    this.mountToken += 1;
    Object.values(this.timers).forEach((timer) => clearTimeout(timer));
    this.container.innerHTML = "";
    this.shell = null;
    this.menu = null;
    ScreenUtils.hide(this.container);
  },

  after(name, ms, work) {
    clearTimeout(this.timers[name]);
    this.timers[name] = setTimeout(work, ms);
  },

  // ---- The menu on the left ----

  drawMenu() {
    const focused = this.shell.querySelector(".root-sidebar .focused")?.dataset.action;
    this.shell.querySelector(".root-sidebar")?.remove();
    this.shell.insertAdjacentHTML(
      "beforeend",
      renderRootSidebar({
        selectedRoute: route,
        profile: this.profile,
        layout: LayoutPreferences.get(),
        expanded: this.state.zone === "menu"
      })
    );
    if (focused) this.shell.querySelector(`[data-action="${focused}"]`)?.classList.add("focused");
  },

  setZone(zone) {
    // Mum mode has no menu: where it would be, you go Home.
    if (zone === "menu" && SimpleMode.isActive()) {
      Router.navigate("home");
      return;
    }
    this.state.zone = zone;
    const inMenu = zone === "menu";
    this.clearMenuFocus();
    setLegacySidebarExpanded(this.shell, inMenu);
    if (inMenu) this.focusMenuItem(this.shell.querySelector(`[data-action="${action}"]`));
    else focusWithoutScroll(this.shell);
    this.update();
  },

  clearMenuFocus() {
    this.shell.querySelectorAll(".root-sidebar .focused").forEach((node) => {
      node.classList.remove("focused");
    });
  },

  focusMenuItem(node) {
    if (!node) return;
    this.clearMenuFocus();
    node.classList.add("focused");
    focusWithoutScroll(node);
  },

  moveMenu(direction) {
    if (direction === "right") this.enter();
    if (direction !== "up" && direction !== "down") return;
    const nodes = [...this.shell.querySelectorAll(".root-sidebar .focusable")];
    const at = nodes.findIndex((node) => node.classList.contains("focused"));
    this.focusMenuItem(nodes[at + (direction === "down" ? 1 : -1)]);
  },

  // ---- The remote ----

  onKeyDown(event) {
    if (Platform.isBackEvent(event)) {
      event.preventDefault?.();
      this.consumeBackRequest();
      return;
    }
    const code = Number(event.keyCode || 0);
    const direction = DIRECTIONS[code];
    if (code !== 13 && !direction) return;
    event.preventDefault?.();
    if (code === 13) this.ok = this.ok || !event.repeat;
    else if (this.menu) this.menu.move(direction);
    else if (this.state.zone === "menu") this.moveMenu(direction);
    else this.move(direction, event.repeat);
  },

  onKeyUp(event) {
    if (Number(event.keyCode || 0) !== 13 || !this.ok) return;
    this.ok = false;
    if (this.menu) this.menu.press();
    else if (this.state.zone !== "menu") this.okPressed();
    else {
      const node = this.shell.querySelector(".root-sidebar .focused");
      if (node) activateLegacySidebarAction(node.dataset.action, route);
    }
  },

  /** Back closes what's on top, then takes the page's own steps, then goes to the menu. */
  consumeBackRequest() {
    if (this.menu) this.closeMenu();
    else if (this.state.zone === "menu") return false;
    else if (!this.stepBack?.()) this.setZone("menu");
    return true;
  },

  closeMenu() {
    this.menu?.close();
    this.menu = null;
  },

  // ---- Colour ----

  /** The page takes on the colours of a title. */
  colourPage(item) {
    const art = small(item?.background || item?.poster);
    if (art === this.art) return;
    this.art = art;
    this.after("wash", WASH_MS, () => {
      this.wash.innerHTML = "";
      if (art) image(art, this.wash);
    });
  }
});
