import assert from "node:assert/strict";
import test from "node:test";
import { normalizePlayerSettings } from "./playerSettingsStore.js";

test("one-press play replaces the old default once and then keeps the viewer's choice", () => {
  const upgraded = normalizePlayerSettings({ streamAutoPlayMode: "MANUAL" });
  assert.equal(upgraded.streamAutoPlayMode, "FIRST_STREAM");
  assert.equal(upgraded.streamAutoPlayFallbackOnFailure, true);
  assert.equal(upgraded.streamAutoPlayFallbackStartupTimeoutSeconds, 40);
  const chosen = normalizePlayerSettings({ ...upgraded, streamAutoPlayMode: "MANUAL" });
  assert.equal(chosen.streamAutoPlayMode, "MANUAL");
});
