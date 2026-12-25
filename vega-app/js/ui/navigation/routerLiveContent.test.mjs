import assert from "node:assert/strict";
import test from "node:test";
import { LiveContent } from "../../core/live/liveContent.js";
import { createRouterMethods02 } from "./routerMethods-02-complete-route-return-back-guard.js";

// The redirect runs before the route lookup, so an empty route table shows where it goes.
function router() {
  const asked = [];
  const { navigate } = createRouterMethods02();
  const routes = new Proxy({}, { get: (_target, name) => void asked.push(String(name)) });
  return { asked, navigate, routes, current: "home", currentParams: {} };
}

test("a channel opens its sources, and leaving it returns to where it was opened", async (t) => {
  t.mock.method(console, "error", () => {});
  assert.equal(LiveContent.isLive("xtl:1", "tv"), true);
  const instance = router();
  await instance.navigate("detail", { itemId: "xtl:1", itemType: "tv" });
  assert.equal(instance.asked[0], "stream");
  assert.equal(instance.liveOrigin.route, "home");
  await instance.navigate("detail", { itemId: "xtl:1", itemType: "tv" }, { replaceHistory: true });
  assert.equal(instance.asked[1], "home");
});

test("films and shows keep their details page", async (t) => {
  t.mock.method(console, "error", () => {});
  const instance = router();
  await instance.navigate("detail", { itemId: "tt1", itemType: "tv" });
  assert.equal(instance.asked[0], "detail");
});
