// The menu on the left behaves as in the Android app (ui/newlook/NewLookScaffold.kt): resting on an item opens its
// screen while focus stays in the menu, OK opens it at once, only Right goes into the page, and Back goes to Home's
// item, then out of the app. Each screen draws its own copy of the menu, so after a change of screen this puts focus
// back on the item the remote was on.
import { SimpleMode } from "../../data/local/simpleModeStore.js";
import { Platform } from "../../platform/index.js";
import { Router } from "../navigation/router.js";
import { requestAppExit } from "../navigation/appExit.js";
import { activateLegacySidebarAction } from "../components/sidebarNavigation.js";
import { ROOT_SIDEBAR_ITEMS } from "../components/sidebarNavigationHelpers-01-root-sidebar-items.js";

const REST_MS = 600;
// A screen that has just opened can take focus for its content for a moment.
const HOLD_MS = 1200;
// The longest a slow screen may take to appear.
const WAIT_MS = 6000;
const CHECK_MS = 40;
const HOME_ACTION = "gotoHome";

const routes = new Map(ROOT_SIDEBAR_ITEMS.map(({ action, route }) => [action, route]));
// Home steps back through its rows itself.
const sections = new Set([...routes.values()].filter((route) => route !== "home"));
let restTimer = null;
let hold = null;

const pageOf = (route) => document.getElementById(route);
const itemsOn = (route) => [...(pageOf(route)?.querySelectorAll(".root-sidebar .focusable") || [])];
const focusedItem = (route = Router.getCurrent()) =>
  itemsOn(route).find((node) => node.classList.contains("focused")) || null;

function focusItem(screen, node) {
  if (screen.focusMenuItem) screen.focusMenuItem(node);
  else if (screen.focusSidebarNode) screen.focusSidebarNode(node);
  else screen.setFocusedNode?.(node);
}

function enterMenu(screen) {
  if (screen.openSidebar) screen.openSidebar();
  else if (screen.setZone) screen.setZone("menu");
  else screen.focusSidebarNode?.();
}

function endHold() {
  clearInterval(hold?.timer);
  hold = null;
}

function keepFocus() {
  const { route, action, startedAt, shownAt } = hold;
  const now = Date.now();
  const waited = now - startedAt;
  if (waited > WAIT_MS || (shownAt && now - shownAt > HOLD_MS)) {
    endHold();
    return;
  }
  if (Router.getCurrent() !== route) return;
  const items = itemsOn(route);
  const target = items.find((node) => node.dataset.action === action);
  if (!target) return;
  hold.shownAt = shownAt || now;
  const screen = Router.getCurrentScreen();
  if (!focusedItem(route)) enterMenu(screen);
  if (!target.classList.contains("focused")) focusItem(screen, target);
}

function openItem(action) {
  clearTimeout(restTimer);
  const route = routes.get(action);
  if (!route) {
    activateLegacySidebarAction(action, Router.getCurrent());
    return;
  }
  if (route === Router.getCurrent()) {
    if (action === HOME_ACTION) Router.getCurrentScreen()?.onSidebarReselect?.();
    return;
  }
  endHold();
  hold = {
    route,
    action,
    startedAt: Date.now(),
    shownAt: 0,
    timer: setInterval(keepFocus, CHECK_MS)
  };
  // Sections replace each other, so Back never walks through every one that was opened.
  Router.navigate(route, {}, { replaceHistory: Router.getCurrent() !== "home" });
}

function scheduleRest() {
  clearTimeout(restTimer);
  const action = focusedItem()?.dataset.action;
  if (!routes.has(action) || routes.get(action) === Router.getCurrent()) return;
  restTimer = setTimeout(() => {
    if (focusedItem()?.dataset.action === action) openItem(action);
  }, REST_MS);
}

const swallow = (event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

/** Up and Down while the next screen is still opening: remembered, and shown as soon as its menu is there. */
function moveHeld(step) {
  const actions = itemsOn(Router.getCurrent()).map((node) => node.dataset.action);
  const next = actions[actions.indexOf(hold.action) + step];
  if (next) hold.action = next;
}

/** Back inside a section: the screen's own steps first, then the section's item in the menu. */
function backToMenu(event) {
  const route = Router.getCurrent();
  if (!sections.has(route)) return;
  swallow(event);
  if (event.repeat) return;
  const screen = Router.getCurrentScreen();
  if (!screen.consumeBackRequest?.()) enterMenu(screen);
}

// In Mum mode there is no menu, and holding Back for about three seconds opens Settings: the only way there. So Back
// acts when it's let go.
const ESCAPE_MS = 3000;
let backAt = 0;

function onSimpleBack(event) {
  const route = Router.getCurrent();
  if (!backAt && (event.type === "keyup" || event.repeat)) return false;
  if (!SimpleMode.isActive() || (route !== "home" && !sections.has(route))) return false;
  if (event.type === "keydown") {
    if (!event.repeat) backAt = Date.now();
    else if (backAt > 0 && Date.now() - backAt >= ESCAPE_MS) {
      backAt = -1;
      Router.navigate("settings");
    }
  } else {
    const held = backAt < 0;
    backAt = 0;
    const screen = Router.getCurrentScreen();
    if (!held && !screen.consumeBackRequest?.()) Router.navigate("home");
  }
  swallow(event);
  return true;
}

let okDown = false;

function onKeyDown(event) {
  if (Platform.isBackEvent(event) && onSimpleBack(event)) return undefined;
  const code = Number(event.keyCode || 0);
  if (hold && Router.getCurrent() === hold.route && !focusedItem()) {
    if (code === 38 || code === 40) moveHeld(code === 38 ? -1 : 1);
    if (code === 38 || code === 40 || code === 13) return swallow(event);
  }
  if (document.body.classList.contains("nuvio-modal-open")) return undefined;
  const item = focusedItem();
  if (!item) return Platform.isBackEvent(event) ? backToMenu(event) : undefined;
  if (code === 13) {
    swallow(event);
    if (!event.repeat) {
      okDown = true;
      openItem(item.dataset.action);
    }
    return undefined;
  }
  if (Platform.isBackEvent(event)) {
    swallow(event);
    if (event.repeat) return undefined;
    if (Router.getCurrent() === "home" && item.dataset.action === HOME_ACTION) requestAppExit();
    else if (Router.getCurrent() === "home")
      focusItem(
        Router.getCurrentScreen(),
        itemsOn("home").find(({ dataset }) => dataset.action === HOME_ACTION)
      );
    else openItem(HOME_ACTION);
    return undefined;
  }
  if (code === 39) endHold();
  // The screen moves its own menu's focus; then the item is known.
  setTimeout(() => {
    if (hold) hold.action = focusedItem()?.dataset.action || hold.action;
    scheduleRest();
  }, 0);
  return undefined;
}

function onKeyUp(event) {
  if (Platform.isBackEvent(event) && onSimpleBack(event)) return;
  // The OK that opened a screen mustn't be let go on whatever has focus there.
  if (!okDown || Number(event.keyCode || 0) !== 13) return;
  okDown = false;
  swallow(event);
}

export function startMosaicMenu() {
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
}
