// Pieces the Mosaic pages share: small building helpers, a poster, and the panel that says what the poster in focus is.
import { isTitleItemWatched } from "../components/watchedTitleBadge.js";
import { COLUMNS, ROW, comingOn } from "./mosaicSearchModel.js";

export function element(className, parent = null, text = "") {
  const node = document.createElement("div");
  node.className = className;
  if (text) node.textContent = text;
  parent?.appendChild(node);
  return node;
}

export function icon(name, parent, className = "mosaic-search-icon") {
  const node = element(`${className} material-icons`, parent, name);
  node.setAttribute("aria-hidden", "true");
  return node;
}

export function image(src, parent, className = "") {
  const node = document.createElement("img");
  node.className = className;
  node.alt = "";
  node.decoding = "async";
  node.addEventListener("error", () => node.remove());
  node.src = src;
  parent.appendChild(node);
  return node;
}

/** A tiny copy of a TMDB picture: its colours are all that's wanted. */
export const small = (url) =>
  String(url || "").replace(/(image\.tmdb\.org\/t\/p\/)\w+\//, "$1w92/");

/** The poster at a place in the grid; without a title, the space it will take. */
export function createPoster(track, at, item, watched) {
  const node = element("mosaic-search-poster", track);
  node.style.left = `${8 + (at % COLUMNS) * 242}px`;
  node.style.top = `${12 + Math.floor(at / COLUMNS) * ROW}px`;
  if (!item) {
    node.classList.add("is-coming");
    return node;
  }
  if (item.poster) image(item.poster, node);
  else element("mosaic-search-poster-name", node, item.name);
  if (watched && isTitleItemWatched(item, watched)) icon("check", node);
  const date = comingOn(item.released);
  if (date) element("mosaic-search-poster-date", node, date);
  return node;
}

export function drawTitlePanel(panel, item, details) {
  panel.innerHTML = "";
  const name = element("mosaic-search-panel-name", panel);
  if (details.logo) {
    const logo = image(details.logo, name);
    logo.addEventListener("error", () => {
      name.textContent = details.title;
    });
  } else name.textContent = details.title;
  const body = element("mosaic-search-panel-body", panel);
  if (item.poster) image(small(item.poster), element("mosaic-search-panel-colours", body));
  const text = element("mosaic-search-panel-text", body);
  const line = (values, between = "  ·  ") => values.filter(Boolean).join(between);
  const facts = line([details.year, details.runtime, details.ageRating]);
  if (facts) element("mosaic-search-panel-facts", text, facts);
  if (details.rating) {
    const rating = element("mosaic-search-panel-rating", text);
    element(`mosaic-search-source is-${details.source.toLowerCase()}`, rating, details.source);
    element("mosaic-search-score", rating, Number(details.rating).toFixed(1));
  }
  if (details.genres.length) element("mosaic-search-panel-genres", text, line(details.genres));
  element("mosaic-search-panel-divider", text);
  if (details.overview) element("mosaic-search-panel-overview", text, details.overview);
  if (!details.cast.length) return;
  element("mosaic-search-panel-divider", text);
  element("mosaic-search-panel-cast", text, line(details.cast, ", "));
}
