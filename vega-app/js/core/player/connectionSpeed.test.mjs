import assert from "node:assert/strict";
import test from "node:test";
import {
  connectionSpeed,
  isTooSlow,
  rememberSpeed,
  sourceBytes,
  sourcesThatFit,
  usualSeconds
} from "./connectionSpeed.js";

const GB = 1024 ** 3;
const source = (id, gb) => ({ id, behaviorHints: gb ? { videoSize: gb * GB } : {} });
const list = [source("uhd", 25), source("hd", 8), source("web", 3), source("unknown", 0)];
const ids = (streams) => streams.map((stream) => stream.id);

test("sources above the measured speed are left out, in the add-on's order", () => {
  assert.deepEqual(ids(sourcesThatFit(list, 6000, 20e6)), ["hd", "web", "unknown"]);
  assert.deepEqual(ids(sourcesThatFit(list, 6000, 0)), ids(list));
  assert.deepEqual(ids(sourcesThatFit(list.slice(0, 3), 6000, 1e6)), ["web"]);
});

test("sizes come from the add-on or from its text", () => {
  assert.equal(sourceBytes(source("a", 2)), 2 * GB);
  assert.equal(sourceBytes({ description: "Elf 2160p\n💾 14.5 GB ⚡" }), 14.5 * GB);
  assert.equal(sourceBytes({ name: "1080p" }), 0);
});

test("a measurement counts after 8 MB and is kept for six hours", () => {
  const kept = new Map();
  globalThis.localStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value)
  };
  assert.equal(rememberSpeed({ speed: 5e6, loaded: 1e6 }, 1000), false);
  assert.equal(rememberSpeed({ speed: 5e6, loaded: 1e7 }, 1000), true);
  assert.equal(connectionSpeed(2000), 5e6);
  assert.equal(connectionSpeed(1000 + 7 * 3600e3), 0);
  delete globalThis.localStorage;
});

test("too slow means less than the film needs with little left in hand", () => {
  const network = { need: 20e6, speed: 10e6, loaded: 1e7 };
  assert.equal(isTooSlow(network, 2), true);
  assert.equal(isTooSlow(network, 20), false);
  assert.equal(isTooSlow({ ...network, speed: 25e6 }, 2), false);
  assert.equal(isTooSlow(null, 0), false);
});

test("a title without a length gets a usual one", () => {
  assert.equal(usualSeconds({ runtime: "97 min" }), 5820);
  assert.equal(usualSeconds({}), 6000);
  assert.equal(usualSeconds({ season: 1 }), 2400);
});
