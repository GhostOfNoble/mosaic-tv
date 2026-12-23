// When a programme with a reminder starts, a card says so wherever you are: OK switches now, Back stays, and with no
// answer it switches by itself after ten seconds. The Android app's rules (ui/navigation/NuvioNavHost.kt).
import { LiveGuide } from "../../core/live/liveGuide.js";
import { liveDisplayName } from "../../core/live/liveChannels.js";
import { Platform } from "../../platform/index.js";
import { Router } from "../navigation/router.js";

const CHECK_MS = 15_000;
const SECONDS = 10;
// Nobody is watching yet on these screens, so the reminder waits.
const NOT_READY = new Set([
  "profileSelection",
  "authQrSignIn",
  "authSignIn",
  "experienceModeSelection"
]);

let open = false;

function show({ channel, title }) {
  open = true;
  const card = document.createElement("div");
  card.className = "mosaic-reminder";
  const line = (className, text) => {
    const node = document.createElement("div");
    node.className = className;
    node.textContent = text;
    card.appendChild(node);
    return node;
  };
  line("mosaic-reminder-now", "Starting now");
  line("mosaic-reminder-title", title);
  line("mosaic-reminder-channel", liveDisplayName(channel.name));
  const buttons = line("mosaic-reminder-buttons", "");
  ["Switch now  (OK)", "Stay here  (Back)"].forEach((text) => {
    const button = document.createElement("div");
    button.textContent = text;
    buttons.appendChild(button);
  });
  const countdown = line("mosaic-reminder-count", "");
  let left = SECONDS;
  let pressed = "";
  const keyOf = (event) =>
    Number(event.keyCode) === 13 ? "ok" : Platform.isBackEvent(event) ? "back" : "";
  // Both keys act when let go, so the screen below never sees half a press.
  const onKey = (event) => {
    const key = keyOf(event);
    if (!key) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "keydown") {
      if (!event.repeat) pressed = key;
    } else if (pressed === key) {
      close(key === "ok");
    }
  };
  const close = (switchOver) => {
    clearInterval(timer);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKey, true);
    card.remove();
    open = false;
    if (!switchOver) return;
    // Whatever was playing is replaced, so two pictures never run at once.
    const live = Router.getCurrent() === "live" ? Router.getCurrentScreen() : null;
    if (live) live.playNow(channel);
    else
      Router.navigate(
        "live",
        { play: channel },
        { replaceHistory: Router.getCurrent() === "player" }
      );
  };
  const count = () => {
    countdown.textContent = `Switching by itself in ${left} s`;
  };
  count();
  const timer = setInterval(() => {
    left -= 1;
    if (left <= 0) close(true);
    else count();
  }, 1000);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
  document.body.appendChild(card);
}

export function startLiveReminders() {
  setInterval(() => {
    if (open || NOT_READY.has(Router.getCurrent())) return;
    const due = LiveGuide.takeDue();
    if (due) show(due);
  }, CHECK_MS);
}
