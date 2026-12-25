// "Start in the last channel" (Settings, Live TV): the first time Home opens after the app starts, the last channel
// watched plays straight away, and Back returns to Home. It waits for the profile, whose setting and channel they are.
import { LiveChannels } from "../../core/live/liveChannels.js";
import { Router } from "../navigation/router.js";

const CHECK_MS = 300;
const SETTLE_MS = 600;

export function startInLastChannel() {
  const timer = setInterval(() => {
    if (Router.getCurrent() !== "home") return;
    clearInterval(timer);
    setTimeout(() => {
      const channel = LiveChannels.options().startInLast && LiveChannels.last();
      if (channel && Router.getCurrent() === "home") {
        Router.navigate("live", { play: channel, returnHome: true });
      }
    }, SETTLE_MS);
  }, CHECK_MS);
}
