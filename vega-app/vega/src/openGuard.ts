import { NuvioEngine } from "nuvio-engine-vega";

// Opening a film happens on the interface thread, and the system closes an app
// whose interface stops answering. Each step is logged and kept on disk before
// it starts: a step still there at the next start is where the app froze.
let checked = false;
let froze = "";
let since = 0;
let step = "";
let decoded = false;

// The step the last run froze at, or "" when it opened its files normally.
// It holds for the whole run, so that one bad file cannot close the app twice.
export function frozenStep() {
  if (checked) return froze;
  checked = true;
  froze = NuvioEngine.openStep("") || "";
  if (froze) console.warn("Mosaic froze last time at", froze);
  return froze;
}

export async function openStep(name: string) {
  frozenStep();
  step = name;
  const now = Date.now();
  if (!since) since = now;
  console.warn("Mosaic open", step, `${now - since}ms`);
  NuvioEngine.openStep(step);
  // Let the interface answer between two steps.
  await new Promise((resolve) => setTimeout(resolve, 0));
}

// The native decoder's first run gets a step of its own.
export function decodeOnce<T>(decode: () => T): T {
  if (decoded || !since) return decode();
  decoded = true;
  NuvioEngine.openStep("decode");
  const start = Date.now();
  const result = decode();
  console.warn("Mosaic open decode", `${Date.now() - start}ms`);
  NuvioEngine.openStep(step);
  return result;
}

export function openEnded(result: string) {
  if (!since) return;
  console.warn("Mosaic open", result, `${Date.now() - since}ms`);
  since = 0;
  NuvioEngine.openStep("");
}
