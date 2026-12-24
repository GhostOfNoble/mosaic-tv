import { NuvioEngine } from "nuvio-engine-vega";

// Opening a film happens on the interface thread, and the system closes an app
// whose interface stops answering. Each step is logged and kept on disk before
// it starts: a step still there at the next start is where the app froze.
let checked = false;
let froze = "";
let since = 0;
let step = "";
let decoded = false;
let film = "";

// A short mark for a film's address: the address itself can hold a private token.
function mark(url: string) {
  let hash = 5381;
  const path = url.split(/[?#]/)[0];
  for (let i = 0; i < path.length; i += 1) hash = ((hash * 33) ^ path.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

export function openStarted(url: string) {
  film = mark(url);
}

// The step the last run froze at, or "" when it opened its files normally.
// Only the film that froze is treated differently, for the whole run.
let frozenFilm = "";
export function frozenStep(url = "") {
  if (checked) return froze && url && mark(url) === frozenFilm ? froze : "";
  checked = true;
  [froze, frozenFilm = ""] = (NuvioEngine.openStep("") || "").split(":");
  if (froze) console.warn("Mosaic froze last time at", froze);
  return froze && url && mark(url) === frozenFilm ? froze : "";
}

export async function openStep(name: string) {
  frozenStep();
  step = name;
  const now = Date.now();
  if (!since) since = now;
  console.warn("Mosaic open", step, `${now - since}ms`);
  NuvioEngine.openStep(`${step}:${film}`);
  // Let the interface answer between two steps.
  await new Promise((resolve) => setTimeout(resolve, 0));
}

// The native decoder's first run gets a step of its own.
export function decodeOnce<T>(decode: () => T): T {
  if (decoded || !since) return decode();
  decoded = true;
  NuvioEngine.openStep(`decode:${film}`);
  const start = Date.now();
  const result = decode();
  console.warn("Mosaic open decode", `${Date.now() - start}ms`);
  NuvioEngine.openStep(`${step}:${film}`);
  return result;
}

export function openEnded(result: string) {
  if (!since) return;
  console.warn("Mosaic open", result, `${Date.now() - since}ms`);
  since = 0;
  NuvioEngine.openStep("");
}
