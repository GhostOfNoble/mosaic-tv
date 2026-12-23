import assert from "node:assert/strict";
import test from "node:test";
import {
  ROOT_SIDEBAR_ITEMS,
  sidebarItems
} from "./sidebarNavigationHelpers-01-root-sidebar-items.js";

test("the menu is in the Android app's order: Home, Search, Live, Calendar, Library, Settings", () => {
  assert.deepEqual(
    ROOT_SIDEBAR_ITEMS.map((item) => item.action),
    ["gotoHome", "gotoSearch", "gotoLive", "gotoCalendar", "gotoLibrary", "gotoSettings"]
  );
});

test("hiding the calendar removes only its sidebar entry", () => {
  assert.deepEqual(
    sidebarItems({ hideCalendar: true }).map((item) => item.action),
    ["gotoHome", "gotoSearch", "gotoLive", "gotoLibrary", "gotoSettings"]
  );
});

test("discover keeps its sidebar slot when enabled", () => {
  assert.deepEqual(
    sidebarItems({ discoverLocation: "in_sidebar" }).map((item) => item.action),
    [
      "gotoHome",
      "gotoSearch",
      "gotoDiscover",
      "gotoLive",
      "gotoCalendar",
      "gotoLibrary",
      "gotoSettings"
    ]
  );
});
