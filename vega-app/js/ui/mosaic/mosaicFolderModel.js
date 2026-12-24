// Sizes and moves for a collection's page, from the Android app (ui/screens/collection/FolderDetailScreen.kt).
// 1 dp there is 2 px here.
export const FOLDER = Object.freeze({
  start: 96,
  end: 80,
  top: 44,
  title: 96,
  heroHeight: 580,
  heroSpace: 52,
  focusedRowTop: 428,
  gap: 20,
  poster: 264,
  channel: 208,
  panel: 460,
  panelGap: 48
});

/** Tabs and the space under them. */
export const tabsHeight = 96;

/** Channels are smaller and have the whole width; posters share it with the panel. */
export function gridLayout(channels) {
  const { start, end, gap, panel, panelGap, poster, channel } = FOLDER;
  const room = 1920 - start - end - (channels ? 0 : panel + panelGap);
  const columns = Math.floor((room + gap) / ((channels ? channel : poster) + gap));
  const width = Math.floor((room - gap * (columns - 1)) / columns);
  const height = Math.round(width * 1.5);
  return {
    columns,
    width,
    height,
    stepX: width + gap,
    stepY: height + gap + 8,
    bottom: 1080 - FOLDER.top
  };
}

/** The first and last card to keep: the rows on screen, and one either side. */
export function gridWindow({ columns, stepY }, scroll, view, count) {
  const first = Math.max(0, Math.floor(scroll / stepY) - 1);
  const last = Math.ceil((scroll + view) / stepY) + 1;
  return [first * columns, Math.min(count, last * columns) - 1];
}

/** The card a move lands on, or null past the edge. Down onto a short last row takes its last card. */
export function gridMove(at, count, columns, direction) {
  const column = at % columns;
  if (direction === "left") return column ? at - 1 : null;
  if (direction === "right") return column < columns - 1 && at + 1 < count ? at + 1 : null;
  if (direction === "up") return at >= columns ? at - columns : null;
  const lastRow = Math.floor((count - 1) / columns);
  return Math.floor(at / columns) < lastRow ? Math.min(at + columns, count - 1) : null;
}

/** Keeps the tab in focus in the middle, without a gap at either end. */
export const tabScroll = (left, width, view, total) =>
  Math.round(Math.max(0, Math.min(left - (view - width) / 2, total - view)));

/** Up to six titles with a picture, taken in turn from each row so that every one has a say. */
export function heroItems(rows, most = 6) {
  const lists = rows.map(({ items }) =>
    items.filter(({ background, poster }) => background && background !== poster)
  );
  const picked = [];
  const longest = Math.max(0, ...lists.map(({ length }) => length));
  for (let index = 0; index < longest && picked.length < most; index += 1) {
    lists.forEach((list) => {
      const item = list[index];
      if (item && picked.length < most && !picked.some(({ id }) => id === item.id))
        picked.push(item);
    });
  }
  return picked;
}
