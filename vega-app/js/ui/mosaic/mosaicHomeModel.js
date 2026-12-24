// The sizes, row order and scroll rules of Mosaic's Home, taken from the Android app
// (ui/newlook/home/NewLookDimens.kt, NewLookScroll.kt and NewLookHome.kt). 1 dp there is 2 px here.

export const CONTINUE_WATCHING_KEY = "continue_watching";
export const UPCOMING_KEY = "upcoming_section";

export const HOME = Object.freeze({
  screenHeight: 1080,
  contentStart: 212,
  rowsTop: 924,
  // Mum mode has no big picture above the rows.
  simpleRowsTop: 144,
  rowHead: 66,
  cardTop: 6,
  gap: 20,
  rowSpace: 52,
  meta: 48,
  rest: 20,
  underRow: 12,
  cw: [634, 356],
  poster: [264, 396],
  highlight: [792, 468],
  // Behind each card of a Top 20 there's room for its number.
  rankPad: 290,
  highlightMeta: 168,
  openWidth: 704,
  square: [316, 316],
  landscape: [634, 356]
});

const COLLECTION_SIZES = { square: HOME.square, landscape: HOME.landscape, wide: HOME.landscape };

/** Card width and height for a row's kind and shape. */
export function cardSize(kind, shape = "") {
  if (kind === "cw") return HOME.cw;
  if (kind === "collection") {
    return COLLECTION_SIZES[String(shape || "").toLowerCase()] || HOME.poster;
  }
  if (kind === "highlight") return HOME.highlight;
  return HOME.poster;
}

/** Everything a row needs to be placed: how tall it is with and without the space under it. */
export function rowMetrics(row) {
  const under = { poster: HOME.meta, highlight: HOME.highlightMeta }[row.kind] || 0;
  const visible = HOME.rowHead + HOME.cardTop + row.cardHeight + under;
  return { visible, height: visible + HOME.rowSpace };
}

/** Top of each row on the page. */
export function rowTops(rows, firstTop = HOME.rowsTop) {
  let top = firstTop;
  return rows.map((row) => {
    const at = top;
    top += rowMetrics(row).height;
    return at;
  });
}

/** The page scrolls just enough for the focused row to rest a little above the bottom of the screen. */
export function pageScroll(rows, tops, index) {
  const row = rows[index];
  if (!row) return 0;
  const bottom = tops[index] + rowMetrics(row).visible + HOME.underRow;
  return Math.max(0, bottom + HOME.rest - HOME.screenHeight);
}

/** Which cards to keep in the page: those on screen, one passed card, and a few ahead. */
export function cardWindow(focused, count, cardWidth) {
  const onScreen = Math.ceil((1920 - HOME.contentStart) / (cardWidth + HOME.gap));
  return [Math.max(0, focused - 1), Math.min(count, focused + onScreen + 2)];
}

/** Rows close enough to the screen to be worth drawing. */
export function rowWindow(rows, tops, scroll) {
  const from = scroll - 500;
  const to = scroll + HOME.screenHeight + 700;
  const near = new Set();
  rows.forEach((row, index) => {
    if (tops[index] + rowMetrics(row).height > from && tops[index] < to) near.add(row.key);
  });
  return near;
}

/** IPTV rows come first, in their own order, whenever a row is live TV. */
export function liveRowsFirst(rows, isLiveRow) {
  const live = rows.filter(isLiveRow);
  return live.length ? [...live, ...rows.filter((row) => !isLiveRow(row))] : rows;
}

/** Keeps focus on the same row when rows arrive or go; otherwise the row now in its place. */
export function keepFocus(previousKeys, nextKeys, focusedKey) {
  if (!nextKeys.length) return "";
  if (nextKeys.includes(focusedKey)) return focusedKey;
  const at = Math.max(0, previousKeys.indexOf(focusedKey));
  return nextKeys[Math.min(at, nextKeys.length - 1)];
}

/** Add-ons write a running time as 108, "108 min" or "1h 48min". */
function minutesOf(runtime) {
  const text = String(runtime || "");
  const [, hours = 0] = /(\d+)\s*h/i.exec(text) || [];
  const [, rest = 0] = /(\d+)\s*(?:m|$)/i.exec(text) || [];
  return Number(hours) * 60 + Number(rest);
}

/** "Drama • Comedy • 2003 • 1h 37m", the parts the item has. */
export function detailParts(item) {
  const minutes = minutesOf(item?.runtimeMinutes || item?.runtime);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const runtime =
    minutes <= 0
      ? ""
      : [hours ? `${hours}h` : "", rest || !hours ? `${rest}m` : ""].filter(Boolean).join(" ");
  const year = /\d{4}/.exec(String(item?.releaseInfo || ""))?.[0] || "";
  return [...(item?.genres || []).slice(0, 2), year, runtime].filter(Boolean);
}
