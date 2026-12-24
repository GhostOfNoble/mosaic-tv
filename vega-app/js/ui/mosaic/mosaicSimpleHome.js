// Home in Mum mode (Android: ui/newlook/home/NobleSimpleHome.kt): only what comes from the IPTV add-on, with her
// Favourites and Most watched channels on top. No big picture, and no other add-on's rows.
import { cardSize } from "./mosaicHomeModel.js";

const BIGGER = 1.4;

/** Posters and channel tiles are bigger; the wide cards already are. */
export function biggerCards(row) {
  const [width, height] = cardSize("poster");
  if (row.cardWidth !== width || row.cardHeight !== height) return row;
  return {
    ...row,
    cardWidth: Math.round(width * BIGGER),
    cardHeight: Math.round(height * BIGGER)
  };
}

export function simpleRows(rows, { favourites, mostWatched, isIptv }) {
  const [cardWidth, cardHeight] = cardSize("poster");
  const channelRow = (key, title, channels) => ({
    key,
    title,
    kind: "poster",
    live: true,
    cardWidth,
    cardHeight,
    items: channels.map((channel) => ({ ...channel, poster: channel.poster || channel.logo }))
  });
  const own = [
    channelRow("mosaic_favourites", "Favourites", favourites),
    channelRow("mosaic_most_watched", "Most watched", mostWatched)
  ].filter(({ items }) => items.length);
  const kept = rows.flatMap((row) => {
    if (row.kind === "collection" || (row.kind === "poster" && row.iptv)) return [row];
    if (row.kind !== "cw") return [];
    const items = row.items.filter(isIptv);
    return items.length ? [{ ...row, items }] : [];
  });
  return [...own, ...kept].map(biggerCards);
}
