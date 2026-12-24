// The thumbs and star of the details page, as drawn for Android (ui/screens/detail/NewDetailsGlass.kt).
const THUMB =
  "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z";
const CUFF = "M7 10v12";
const DOWN =
  "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z";
const DOWN_CUFF = "M17 14V2";
const STAR =
  "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z";

const paths = (list, attributes = "") => list.map((d) => `<path ${attributes} d="${d}"/>`).join("");
const shapes = {
  like: paths([THUMB, CUFF]),
  dislike: paths([DOWN, DOWN_CUFF]),
  bin: paths([STAR]),
  // The back thumb is cut away around the front one, so their outlines never cross.
  love: `<defs><mask id="mosaicThumb" maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32"><rect x="-4" y="-4" width="32" height="32" fill="#fff"/><path transform="translate(3.1 1.6) scale(.96)" fill="#000" stroke="none" d="${THUMB}"/></mask></defs><g mask="url(#mosaicThumb)"><g transform="translate(-2 -1.5) scale(.8)" stroke-width="2.5">${paths([THUMB, CUFF])}</g></g><g transform="translate(5 3.5) scale(.8)" stroke-width="2.5">${paths([THUMB, CUFF])}</g>`
};

export const ratingIcon = (name, filled) =>
  `<svg viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
