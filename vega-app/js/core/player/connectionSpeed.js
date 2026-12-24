// Which sources this TV's connection can keep up with. The stick's film reader measures the real speed while it
// downloads; it is kept for a few hours so that the next film starts with a source that fits.
const KEY = "mosaicConnectionSpeed";
const KEPT_FOR_MS = 6 * 60 * 60 * 1000;
const MEASURED_AFTER_BYTES = 8 * 1024 * 1024;
// Films are uneven: busy scenes need well over their average.
const SAFE_SHARE = 0.7;
const UNITS = { tb: 1024 ** 4, gb: 1024 ** 3, mb: 1024 ** 2 };

export function connectionSpeed(now = Date.now()) {
  try {
    const { speed, at } = JSON.parse(globalThis.localStorage?.getItem(KEY) || "{}");
    return speed > 0 && now - at < KEPT_FOR_MS ? speed : 0;
  } catch {
    return 0;
  }
}

/** Keeps a measurement once enough has been downloaded to trust it. Returns whether it counts. */
export function rememberSpeed(network, now = Date.now()) {
  if (!(network?.speed > 0) || !(network.loaded >= MEASURED_AFTER_BYTES)) return false;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ speed: network.speed, at: now }));
  } catch {
    // Without storage every film is measured afresh.
  }
  return true;
}

export function sourceBytes(stream = {}) {
  const known = Number(
    stream.behaviorHints?.videoSize || stream.raw?.behaviorHints?.videoSize || 0
  );
  if (known > 0) return known;
  const text = [stream.name, stream.title, stream.description]
    .map((part) => String(part || ""))
    .join(" ");
  const match = /(\d+(?:[.,]\d+)?)\s*([TGM])i?B\b/i.exec(text);
  return match ? Number(match[1].replace(",", ".")) * UNITS[`${match[2].toLowerCase()}b`] : 0;
}

/**
 * Leaves out sources that need more than the connection gives, in their original order. When every source is too big,
 * only the smallest one stays. Sources of unknown size are kept, and so is everything while the speed is unknown.
 */
export function sourcesThatFit(streams = [], seconds = 0, speed = connectionSpeed()) {
  const list = Array.isArray(streams) ? streams : [];
  if (!speed || !(seconds > 0)) return list;
  const fits = (stream) => (sourceBytes(stream) * 8) / seconds <= speed * SAFE_SHARE;
  const fitting = list.filter(fits);
  if (fitting.length || !list.length) return fitting;
  return [
    list.reduce((smallest, stream) =>
      sourceBytes(stream) < sourceBytes(smallest) ? stream : smallest
    )
  ];
}

/** The film is being read more slowly than it plays, and little is left in hand. */
export function isTooSlow(network, secondsAhead) {
  return (
    network?.need > 0 &&
    network.loaded >= MEASURED_AFTER_BYTES &&
    network.speed < network.need * 0.95 &&
    secondsAhead < 6
  );
}

/** Minutes a title lasts, or a usual length when the add-on didn't say. */
export function usualSeconds(params = {}) {
  const minutes = parseInt(params.runtime, 10);
  if (minutes > 0) return minutes * 60;
  return (params.season == null ? 100 : 40) * 60;
}
