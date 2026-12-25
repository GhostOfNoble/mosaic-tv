import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

// Plays back the responses that Vega reports for one request, hop by hop.
let hops = [];
class FakeXhr {
  status = 0;
  readyState = 0;
  aborted = false;
  open(_method, url) {
    this.responseURL = url;
  }
  setRequestHeader() {}
  getResponseHeader(name) {
    return name === "content-range" ? "bytes 0-0/1000" : null;
  }
  abort() {
    this.aborted = true;
    this.status = 0;
  }
  send() {
    for (const status of hops) {
      this.status = status;
      this.readyState = 2;
      this.onreadystatechange();
      if (this.aborted) return;
    }
    this.readyState = 4;
    this.response = new Uint8Array([7]).buffer;
    this.onreadystatechange();
    this.onload();
  }
}
globalThis.XMLHttpRequest = FakeXhr;

const opened = [];
globalThis.__opened = opened;
const stubs = {
  "nuvio-engine-vega":
    "export const NuvioEngine = { resumePoint: () => 0, openStep: (step) => { const last = globalThis.__step || ''; globalThis.__step = step; return last; }, decodeBase64: (text) => { globalThis.__decoded = text; return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer; } };",
  "@amazon-devices/react-native-w3cmedia": `
    export class MediaSource {}
    export class VideoPlayer {
      paused = true; readyState = 0; currentTime = 0; duration = NaN;
      initialize() {}
      addEventListener() {}
      load() {}
      play() {}
      deinitialize() {}
      setSrcWithCustomHeaders(...args) { globalThis.__opened.push(args); }
    }`,
  "./shaka": "export const getShaka = () => null;",
  "./videoCapabilities":
    "export class UnsupportedVideoCodec extends Error {}; export const missingHevcDecoder = () => false; export const audioSupported = () => true;",
  // Opening the file only asks for its size here.
  mediabunny: `
    export class CustomSource { constructor(options) { Object.assign(this, options); } }
    export class Input {
      constructor({ source }) { this.source = source; }
      async getPrimaryVideoTrack() { globalThis.__size = await this.source.getSize(); throw new Error("stop"); }
      dispose() {}
    }
    export class EncodedAudioPacketSource {} export class EncodedPacket {}
    export class EncodedPacketSink {} export class EncodedVideoPacketSource {}
    export class Mp4OutputFormat {} export class NullTarget {} export class Output {}
    export class WebMOutputFormat {}
    export const MATROSKA = 0, MP4 = 0, QTFF = 0, WEBM = 0;`
};
const { outputFiles } = await build({
  entryPoints: [new URL("nativePlayer.ts", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  plugins: [
    {
      name: "device",
      setup(builder) {
        builder.onResolve({ filter: /.*/ }, ({ path }) =>
          Object.hasOwn(stubs, path) ? { path, namespace: "device" } : null
        );
        builder.onLoad({ filter: /.*/, namespace: "device" }, ({ path }) => ({
          contents: stubs[path]
        }));
      }
    }
  ]
});
const { NativePlayer } = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64")
);
const { request } = await import("../companion/http.js");

async function open(t, statuses, headers) {
  hops = statuses;
  opened.length = 0;
  globalThis.__size = 0;
  const warnings = t.mock.method(console, "warn", () => {}).mock;
  const player = new NativePlayer(
    () => {},
    () => {},
    () => {}
  );
  player.handle({ op: "open", session: 1, url: "https://example.test/a", headers, rate: 1 });
  await player.queue;
  player.close();
  await player.queue;
  return warnings.calls
    .map(({ arguments: args }) => args.join(" "))
    .filter((line) => !/^Mosaic (open|film downloader) /.test(line));
}

test("the file reader follows redirects that report their own headers", async (t) => {
  await open(t, [302, 307, 206], {});
  assert.equal(globalThis.__size, 1000);
});

test("a server without ranges is reported and opened by URL", async (t) => {
  const warnings = await open(t, [302, 200], {});
  assert.deepEqual(warnings, ["File reader unavailable HTTP 200"]);
  assert.deepEqual(opened, [["https://example.test/a", null]]);
});

test("a film that froze the app opens in the native player on the next start", async (t) => {
  assert.equal(globalThis.__step, "");
  let mark = 5381;
  for (const letter of "https://example.test/a") mark = ((mark * 33) ^ letter.charCodeAt(0)) >>> 0;
  globalThis.__step = `tracks:${mark.toString(36)}`;
  const { NativePlayer: Restarted } = await import(
    "data:text/javascript;base64," +
      Buffer.from(`${outputFiles[0].text}\n// restarted`).toString("base64")
  );
  hops = [206];
  opened.length = 0;
  globalThis.__size = 0;
  const warnings = t.mock.method(console, "warn", () => {}).mock;
  const nothing = () => {};
  const player = new Restarted(nothing, nothing, nothing);
  player.handle({ op: "open", session: 1, url: "https://example.test/a", headers: {}, rate: 1 });
  await player.queue;
  player.close();
  await player.queue;
  assert.equal(globalThis.__size, 0);
  assert.deepEqual(opened, [["https://example.test/a", null]]);
  assert.deepEqual(warnings.calls[0].arguments, ["Mosaic froze last time at", "tracks"]);
  assert.equal(globalThis.__step, "");
});

test("declared headers still reach the native player", async (t) => {
  await open(t, [200], { Referer: "https://example.test/" });
  assert.deepEqual(opened, [["https://example.test/a", { Referer: "https://example.test/" }]]);
});

test("the subtitle reader waits for the answer after the redirects", () => {
  const ask = (statuses) => {
    hops = statuses;
    let answer;
    request(
      { method: "GET", protocol: "https:", hostname: "example.test", path: "/a" },
      (response) => {
        answer = response.statusCode;
      }
    ).end();
    return answer;
  };
  assert.equal(ask([302, 206]), 206);
  assert.equal(ask([302, 200]), 200);
});
