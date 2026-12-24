// With "Show play timer" on, each Play says how long it took to the first picture, split into finding the source,
// opening its link and the player's own start (Android: core/noble/PlayTimer.kt). Nothing is sent anywhere.
import { LocalStore } from "../storage/localStore.js";
import { showUpdateToast } from "../../ui/components/updateBanner.js";

const KEY = "mosaicPlayTimer";
let started = 0;
let chosen = 0;
let opened = 0;

const seconds = (ms) => (ms / 1000).toFixed(1);

export const PlayTimer = {
  isOn: () => LocalStore.get(KEY, false) === true,
  set: (on) => LocalStore.set(KEY, Boolean(on)),

  playPressed() {
    started = Date.now();
    chosen = 0;
    opened = 0;
  },
  sourceChosen() {
    if (started && !chosen) chosen = Date.now();
  },
  /** Left the list of sources without playing one. */
  sourcesClosed() {
    if (!chosen) started = 0;
  },
  /** Live channels start here: they have no list of sources. */
  playerOpening() {
    if (!started) this.playPressed();
    if (!opened) opened = Date.now();
  },
  firstPicture() {
    if (!started) return "";
    const now = Date.now();
    const source = chosen || started;
    const player = opened || source;
    const text = `Play took ${seconds(now - started)} s: sources ${seconds(source - started)} s, link ${seconds(player - source)} s, picture ${seconds(now - player)} s`;
    started = 0;
    if (this.isOn()) showUpdateToast(text);
    return text;
  }
};
