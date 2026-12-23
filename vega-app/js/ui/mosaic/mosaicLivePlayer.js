// Plays the Live screen's channel in its small window and full screen, on the app's one <video>.
//
// The picture keeps playing while the window grows or shrinks. A channel that freezes is reconnected, then its other
// links are tried, as in the Android app's live watchdog.
import { streamRepository } from "../../data/repository/streamRepository.js";
import { LiveContent } from "../../core/live/liveContent.js";
import { PlayerController } from "../../core/player/playerController.js";

const CHECK_MS = 1_000;
const STALL_MS = 8_000;
const START_MS = 20_000;
const GOOD_MS = 60_000;
const RECONNECTS = 3;

async function findLinks(channel) {
  const bases = [channel.addonBaseUrl, ...LiveContent.addonBaseUrls()].filter(Boolean);
  for (const base of new Set(bases)) {
    const result = await streamRepository
      .getStreamsFromAddon(base, channel.type || "tv", channel.id)
      .catch(() => null);
    const links = (result?.data || [])
      .filter((stream) => /^https?:/i.test(stream?.url || ""))
      .map((stream) => ({
        url: stream.url,
        headers: stream.behaviorHints?.proxyHeaders?.request || {}
      }));
    if (links.length) return links;
  }
  return [];
}

export function createLivePlayer({ onChange, getVideo = () => PlayerController.video }) {
  let token = 0;
  let timer = null;
  let video = null;
  let state = { status: "idle", channel: null, recording: null };

  const set = (change) => {
    state = { ...state, ...change };
    onChange(state);
  };

  const halt = () => {
    clearInterval(timer);
    timer = null;
    token += 1;
    if (!video) return;
    video.removeEventListener("error", onError);
    video.pause();
    video.removeAttribute("src");
    if (!video.loadNativeSource) video.load();
    video = null;
  };

  let onError = () => {};

  function start(links, index = 0) {
    const link = links[index];
    if (!link) {
      halt();
      set({ status: "failed" });
      return;
    }
    let position = -1;
    let stuckMs = 0;
    let goodMs = 0;
    let reconnects = 0;
    let started = false;
    const nextLink = () => {
      clearInterval(timer);
      video?.removeEventListener("error", onError);
      start(links, index + 1);
    };
    const connect = () => {
      const type = PlayerController.guessMediaMimeType(link.url) || "";
      if (video.loadNativeSource) video.loadNativeSource(link.url, type, link.headers);
      else video.src = link.url;
      video.muted = false;
      video.volume = 1;
      // The watchdog below deals with a channel that doesn't start.
      video.play().catch(() => {});
    };
    const reconnect = () => {
      stuckMs = 0;
      goodMs = 0;
      position = -1;
      if (reconnects >= RECONNECTS) return nextLink();
      reconnects += 1;
      console.warn("Live channel stopped, reconnecting", reconnects);
      set({ status: "tuning" });
      return connect();
    };
    video = getVideo();
    if (!video) return set({ status: "failed" });
    onError = () => (started ? reconnect() : nextLink());
    video.addEventListener("error", onError);
    connect();
    clearInterval(timer);
    timer = setInterval(() => {
      const time = video.currentTime;
      const moving = time > 0 && time !== position && video.readyState >= 2;
      position = time;
      if (moving) {
        started = true;
        stuckMs = 0;
        goodMs += CHECK_MS;
        if (goodMs >= GOOD_MS) reconnects = 0;
        if (state.status !== "playing") set({ status: "playing" });
        return;
      }
      stuckMs += CHECK_MS;
      if (stuckMs >= (started ? STALL_MS : START_MS) || video.ended) reconnect();
    }, CHECK_MS);
  }

  return {
    get state() {
      return state;
    },

    async open(channel) {
      halt();
      const mine = token;
      set({ status: "tuning", channel, recording: null });
      const links = await findLinks(channel);
      if (mine === token) start(links);
    },

    /** What's on now from its beginning: the provider's recording, through the add-on. */
    openRecording(channel, programme, url) {
      halt();
      set({ status: "tuning", channel, recording: programme });
      start([{ url, headers: {} }]);
    },

    stop() {
      halt();
      state = { status: "idle", channel: null, recording: null };
    },

    /** Where the picture goes, as parts of the screen; null is all of it. Only the stick's player needs telling. */
    place(rect) {
      const target = getVideo();
      target?.setNativeWindow?.(
        rect && {
          left: rect.left / 1920,
          top: rect.top / 1080,
          width: rect.width / 1920,
          height: rect.height / 1080
        }
      );
      return Boolean(target?.setNativeWindow);
    }
  };
}
