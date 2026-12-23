import assert from "node:assert/strict";
import test from "node:test";
import { LiveContent } from "./liveContent.js";

test("channels and games are live, films and shows never are", () => {
  LiveContent.updateInstalledAddons([
    {
      id: "com.nabil.iptv.mum",
      baseUrl: "https://iptv.example.test/x/manifest.json",
      resources: ["catalog", { name: "stream", idPrefixes: ["game:", "tt"] }]
    },
    { id: "org.other", baseUrl: "https://other.example.test", idPrefixes: ["oth:"] }
  ]);
  assert.equal(LiveContent.isLive("xtl:12"), true);
  assert.equal(LiveContent.isLive("game:9", "sport"), true);
  assert.equal(LiveContent.isLive("game:9", "movie"), false);
  assert.equal(LiveContent.isLive("game:9"), false);
  assert.equal(LiveContent.isLive("tt123", "tv"), false);
  assert.equal(LiveContent.isLive("1399", "tv"), false);
  assert.equal(LiveContent.isLive("oth:1", "other"), false);
  assert.equal(LiveContent.isLive("bbc", "channel"), true);
  assert.equal(LiveContent.isLive("z", "event", "https://iptv.example.test/x"), true);
});
