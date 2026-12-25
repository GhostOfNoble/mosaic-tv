// The details page's full-screen panels: Episodes, Cast & Crew, Similar titles and Reviews, and the review reader
// (Android: ui/screens/detail/NewDetailsPanels.kt). Each has the same few entries: move, press, hold, back, refresh,
// and where it was, so it can open there again.
import { BrowseDetails } from "../../core/browse/browseDetails.js";
import { shortDate } from "../../data/local/releaseRemindersStore.js";
import { ratingIcon } from "./mosaicDetailsIcons.js";
import {
  TRAILERS,
  averageOf,
  countText,
  episodeTag,
  episodesOf,
  peopleRows,
  seasonName,
  seasonsLine,
  seasonsOf
} from "./mosaicDetailsModel.js";
import { createPoster, drawTitlePanel, element, icon, image } from "./mosaicPosters.js";
import { COLUMNS, ROW, movePoster, scrollTo, shownPosters } from "./mosaicSearchModel.js";

const EPISODE_ROW = 260;
const LIST_VIEW = 952;
const SEASON_ROW = 84;
const SEASON_VIEW = 790;
const GRID_VIEW = 900;
const DETAILS_MS = 120;
const DETAILS_LOAD_MS = 300;

const shift = (node, top) => {
  node.style.transform = `translate3d(0, ${-top}px, 0)`;
};

const dateText = (value) => {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/** The title's logo and a few lines on the left, a heading and a list on the right. */
function createFrame(page, className, lines) {
  const root = element(`mosaic-panel ${className}`, page.shell);
  const side = element("mosaic-panel-side", root);
  const logo = element("mosaic-panel-logo", side);
  page.drawLogo(logo);
  const notes = lines.map(() => element("mosaic-panel-note", side));
  const main = element("mosaic-panel-main", root);
  const head = element("mosaic-panel-head", main);
  const view = element("mosaic-panel-view", main);
  const track = element("mosaic-panel-track", view);
  const say = (texts) =>
    texts.forEach((text, at) => {
      notes[at].textContent = text;
    });
  say(lines);
  return { root, side, head, view, track, say };
}

const star = (parent, value) => {
  element("mosaic-star-score", parent, "★");
  element("mosaic-score", parent, value.toFixed(1));
};

// ---- Episodes ----

export function createEpisodesPanel(page, was = {}) {
  const frame = createFrame(page, "is-episodes", [""]);
  const seasonsView = element("mosaic-panel-seasons", frame.side);
  const seasonsTrack = element("mosaic-panel-track", seasonsView);
  let seasons = [];
  let season = was.season;
  let zone = was.zone || "list";
  let at = was.at || 0;
  let rows = new Map();
  let entries = [];

  const rowsOf = (which) =>
    which === TRAILERS ? page.trailers() : episodesOf(page.episodes, which);

  const drawEpisode = (node, episode) => {
    const picture = element("mosaic-episode-picture", node);
    if (episode.thumbnail) image(episode.thumbnail, picture);
    element("mosaic-episode-tag", picture, episodeTag(episode.episode));
    const { upcoming, reminder, watched, progress, rating, thumb } = page.aboutEpisode(episode);
    if (upcoming)
      icon(
        reminder ? "notifications_active" : "notifications_none",
        picture,
        `mosaic-episode-mark${reminder ? " is-on" : ""}`
      );
    else if (watched) icon("check", picture, "mosaic-episode-mark is-on");
    else if (progress > 0)
      element("", element("mosaic-episode-progress", picture)).style.width = `${progress * 100}%`;
    const text = element("mosaic-episode-text", node);
    const title = element("mosaic-episode-title", text);
    element("", title, episode.title || episodeTag(episode.episode));
    if (thumb) element("mosaic-episode-thumb", title).innerHTML = ratingIcon(thumb, true);
    const facts = element("mosaic-episode-facts", text);
    const day = upcoming ? `Coming ${shortDate(upcoming)}` : dateText(episode.released);
    const length = episode.runtimeMinutes ? `${episode.runtimeMinutes} min` : "";
    element("", facts, [length, day, reminder && "Reminder on"].filter(Boolean).join(" · ") || " ");
    if (rating) star(facts, rating);
    if (episode.overview) element("mosaic-episode-overview", text, episode.overview);
  };

  const drawTrailer = (node, trailer) => {
    const picture = element("mosaic-episode-picture", node);
    const still = trailer.ytId && `https://img.youtube.com/vi/${trailer.ytId}/mqdefault.jpg`;
    if (still || trailer.thumbnail) image(still || trailer.thumbnail, picture);
    icon("play_arrow", picture, "mosaic-trailer-play");
    const text = element("mosaic-episode-text is-trailer", node);
    element("mosaic-episode-title", text, trailer.name || `Trailer: ${page.meta.name}`);
    if (trailer.type) element("mosaic-episode-facts", text, trailer.type);
  };

  const update = () => {
    const top = scrollTo(at * EPISODE_ROW, LIST_VIEW, entries.length * EPISODE_ROW + 28);
    shift(frame.track, top);
    const first = Math.max(0, Math.floor(top / EPISODE_ROW) - 1);
    const last = Math.min(entries.length - 1, Math.ceil((top + LIST_VIEW) / EPISODE_ROW) + 1);
    rows.forEach((node, index) => {
      if (index >= first && index <= last) return;
      node.remove();
      rows.delete(index);
    });
    for (let index = first; index <= last; index += 1) {
      if (!rows.has(index)) {
        const node = element("mosaic-episode", frame.track);
        node.style.top = `${4 + index * EPISODE_ROW}px`;
        (season === TRAILERS ? drawTrailer : drawEpisode)(node, entries[index]);
        rows.set(index, node);
      }
      rows.get(index).classList.toggle("is-focused", zone === "list" && index === at);
    }
    const place = seasons.indexOf(season);
    [...seasonsTrack.children].forEach((node, index) => {
      node.classList.toggle("is-focused", zone === "seasons" && index === place);
      node.classList.toggle("is-selected", index === place);
    });
    shift(seasonsTrack, scrollTo(place * SEASON_ROW, SEASON_VIEW, seasons.length * SEASON_ROW));
  };

  const drawList = () => {
    entries = rowsOf(season);
    at = Math.max(0, Math.min(at, entries.length - 1));
    rows.forEach((node) => node.remove());
    rows = new Map();
    frame.head.innerHTML = "";
    element("mosaic-panel-title", frame.head, seasonName(season));
    if (season !== TRAILERS) {
      element("mosaic-panel-hint", frame.head, "Hold OK on an episode for more");
      const average = averageOf(entries.map((episode) => page.aboutEpisode(episode).rating));
      if (average) star(frame.head, average);
    }
    update();
  };

  const drawSeasons = () => {
    seasons = [...seasonsOf(page.episodes), ...(page.trailers().length ? [TRAILERS] : [])];
    seasonsTrack.innerHTML = "";
    seasons.forEach((which) => {
      const node = element("mosaic-season", seasonsTrack);
      element("", node, seasonName(which));
      element("mosaic-season-count", node, countText(rowsOf(which).length, which));
    });
    frame.say([seasonsLine(page.episodes)]);
  };

  const show = (which, place = 0) => {
    season = which;
    at = place;
    drawList();
  };

  /** Past the last episode the next season starts, and before the first the last one ends. */
  const stepSeason = (step) => {
    const next = seasons[seasons.indexOf(season) + step];
    if (next === undefined) return;
    show(next, step > 0 ? 0 : rowsOf(next).length - 1);
  };

  drawSeasons();
  if (!seasons.includes(season)) {
    const next = page.nextEpisodeToWatch;
    season = seasons.includes(next?.season) ? next.season : seasons[0];
    at = Math.max(
      0,
      rowsOf(season).findIndex(({ id }) => id === next?.id)
    );
  }
  drawList();

  return {
    name: "episodes",
    where: () => ({ season, zone, at }),
    move(direction, repeat) {
      const step = direction === "down" ? 1 : direction === "up" ? -1 : 0;
      if (zone === "seasons") {
        if (direction === "right" && entries.length) zone = "list";
        const next = seasons[seasons.indexOf(season) + step];
        if (step && next !== undefined) show(next);
        else update();
      } else if (direction === "left") {
        zone = "seasons";
        update();
      } else if (entries[at + step] && step) {
        at += step;
        update();
      } else if (step && !repeat) stepSeason(step);
    },
    press() {
      if (zone === "seasons") {
        zone = "list";
        update();
      } else if (season === TRAILERS) page.playSharedTrailer(entries[at]);
      else if (entries[at]) page.pressEpisode(entries[at]);
    },
    hold() {
      if (season === TRAILERS) return;
      if (zone === "seasons") page.openSeasonMenu(season);
      else if (entries[at]) {
        const { top } = rows.get(at).getBoundingClientRect();
        page.openEpisodeMenu(entries[at], { left: "1036px", top: `${Math.max(32, top - 8)}px` });
      }
    },
    back: () => page.closePanel(),
    refresh() {
      drawSeasons();
      if (!seasons.includes(season)) [season] = seasons;
      drawList();
    },
    close: () => frame.root.remove()
  };
}

// ---- Cast & Crew ----

const initials = (name) =>
  name
    .split(" ")
    .map((word) => word.slice(0, 1).toUpperCase())
    .slice(0, 2)
    .join("");

export function createCastPanel(page, was = {}) {
  const frame = createFrame(page, "is-cast", ["Cast & Crew", ""]);
  const title = element("mosaic-panel-title", frame.head);
  const tabs = element("mosaic-tabs", frame.head);
  const tabNodes = ["Cast", "Crew"].map((label) => element("mosaic-tab", tabs, label));
  let tab = was.tab ?? (page.credits().cast.length ? 0 : 1);
  let zone = was.zone || "list";
  let row = was.row || 0;
  let column = was.column || 0;
  let rows = [];
  let nodes = [];

  const drawPerson = (parent, person) => {
    const node = element("mosaic-person", parent);
    const picture = element("mosaic-person-picture", node, initials(person.name));
    if (person.photo) image(person.photo, picture);
    const text = element("mosaic-person-text", node);
    element("mosaic-person-name", text, person.name);
    if (person.character) element("mosaic-person-role", text, person.character);
    return node;
  };
  const drawCompany = (parent, company) => {
    const node = element("mosaic-company", parent);
    if (company.logo)
      image(company.logo, node).addEventListener("error", () => {
        node.textContent = company.name;
      });
    else node.textContent = company.name;
    return node;
  };

  const update = () => {
    tabNodes.forEach((node, index) => {
      node.classList.toggle("is-focused", zone === "tabs" && index === tab);
      node.classList.toggle("is-selected", index === tab);
    });
    nodes.forEach((group, y) =>
      group.cells.forEach((node, x) =>
        node.classList.toggle("is-focused", zone === "list" && y === row && x === column)
      )
    );
    const line = nodes[row]?.line;
    shift(
      frame.track,
      line ? scrollTo(line.offsetTop, LIST_VIEW, frame.track.scrollHeight + 48) : 0
    );
  };

  const draw = () => {
    const { cast, crew } = page.credits();
    const { networks = [], productionCompanies = [] } = page.meta;
    title.textContent = tab ? "Crew" : "Cast";
    frame.say(["Cast & Crew", `${cast.length} cast · ${crew.length} crew`]);
    rows = tab ? peopleRows(crew, networks || [], productionCompanies || []) : peopleRows(cast);
    frame.track.innerHTML = "";
    if (!(tab ? crew : cast).length) element("mosaic-panel-empty", frame.track, "No cast listed.");
    nodes = rows.map(({ group, first, entries }) => {
      if (group && first)
        element("mosaic-panel-group", frame.track, group === 1 ? "NETWORK" : "PRODUCTION");
      const line = element("mosaic-people", frame.track);
      return { line, cells: entries.map((one) => (group ? drawCompany : drawPerson)(line, one)) };
    });
    row = Math.max(0, Math.min(row, rows.length - 1));
    column = Math.max(0, Math.min(column, (rows[row]?.entries.length || 1) - 1));
    if (!rows.length) zone = "tabs";
    update();
  };
  draw();

  const setTab = (next) => {
    if (next === tab || next < 0 || next > 1) return;
    tab = next;
    row = 0;
    column = 0;
    draw();
  };

  return {
    name: "cast",
    where: () => ({ tab, zone, row, column }),
    move(direction) {
      const step = direction === "right" || direction === "down" ? 1 : -1;
      const vertical = direction === "up" || direction === "down";
      if (zone === "tabs") {
        if (!vertical) setTab(tab + step);
        else if (step > 0 && rows.length) zone = "list";
      } else if (!vertical) {
        if (rows[row].entries[column + step]) column += step;
      } else if (rows[row + step]) {
        row += step;
        column = Math.min(column, rows[row].entries.length - 1);
      } else if (step < 0) zone = "tabs";
      update();
    },
    press() {
      if (zone === "tabs") {
        if (rows.length) zone = "list";
        update();
        return;
      }
      const { group, entries } = rows[row];
      if (group) page.openCompany(entries[column], group === 1 ? "network" : "company");
      else page.openPerson(entries[column], tab === 1);
    },
    hold() {},
    back: () => page.closePanel(),
    refresh: draw,
    close: () => frame.root.remove()
  };
}

// ---- Similar titles ----

export function createSimilarPanel(page, was = {}) {
  const root = element("mosaic-panel is-similar", page.shell);
  const about = element("mosaic-search-panel", root);
  const main = element("mosaic-similar-main", root);
  element("mosaic-search-heading", main, "Similar titles");
  const by = { tmdb: "Powered by TMDB", trakt: "Powered by Trakt" }[page.moreLikeThisSource];
  const note = [`Like ${page.meta.name}`, by].filter(Boolean).join(" · ");
  element("mosaic-similar-note", main, note);
  const view = element("mosaic-similar-view", main);
  const track = element("mosaic-panel-track", view);
  const cards = new Map();
  let at = was.at || 0;
  let timer = null;
  let closed = false;
  const items = () => page.moreLikeThisItems || [];

  const showDetails = () => {
    clearTimeout(timer);
    const item = items()[at];
    if (!item) return;
    timer = setTimeout(() => {
      drawTitlePanel(about, item, BrowseDetails.preview(item));
      if (BrowseDetails.has(item)) return;
      timer = setTimeout(async () => {
        const details = await BrowseDetails.load(item);
        if (!closed && items()[at]?.id === item.id) drawTitlePanel(about, item, details);
      }, DETAILS_LOAD_MS - DETAILS_MS);
    }, DETAILS_MS);
  };
  const update = () => {
    const count = items().length;
    at = Math.max(0, Math.min(at, count - 1));
    const total = Math.ceil(count / COLUMNS) * ROW + 60;
    const top = scrollTo(Math.floor(at / COLUMNS) * ROW, GRID_VIEW, total);
    shift(track, top);
    const [first, last] = shownPosters(top, GRID_VIEW, count);
    for (let index = first; index <= last; index += 1) {
      if (!cards.has(index)) cards.set(index, createPoster(track, index, items()[index]));
    }
    cards.forEach((node, index) => node.classList.toggle("is-focused", index === at));
  };
  update();
  showDetails();
  return {
    name: "similar",
    where: () => ({ at }),
    move(direction) {
      const next = movePoster(at, items().length, direction);
      if (next === null) return;
      at = next;
      update();
      showDetails();
    },
    press: () => page.openTitle(items()[at]),
    hold() {},
    back: () => page.closePanel(),
    refresh() {
      cards.forEach((node) => node.remove());
      cards.clear();
      update();
    },
    close() {
      closed = true;
      clearTimeout(timer);
      root.remove();
    }
  };
}

// ---- Reviews ----

const HIDDEN = "Spoiler review. Press OK to reveal.";

function drawReview(parent, review) {
  const node = element("mosaic-review", parent);
  const head = element("mosaic-review-head", node);
  element("mosaic-review-face", head, review.name.trim().slice(0, 1).toUpperCase());
  const who = element("mosaic-review-who", head);
  element("mosaic-review-name", who, review.name);
  const day = dateText(review.createdAt);
  if (day) element("mosaic-review-date", who, day);
  if (review.rating) {
    element("mosaic-star-score", head, "★");
    element("mosaic-score", head, `${review.rating}/10`);
  }
  element("mosaic-review-text", node, review.spoiler ? HIDDEN : review.comment);
  return node;
}

/** A title's reviews, or one episode's. `load` gives `{ items, loading }`. */
export function createReviewsPanel(page, was = {}) {
  const { episode = null } = was;
  const frame = createFrame(page, "is-reviews", ["Reviews", ""]);
  const heading = episode ? `Reviews · ${episodeTag(episode.episode)} ${episode.title}` : "Reviews";
  element("mosaic-panel-title", frame.head, heading);
  const hint = element("mosaic-panel-hint is-right", frame.head);
  let at = was.at || 0;
  let nodes = [];
  let items = [];

  const update = () => {
    nodes.forEach((node, index) => node.classList.toggle("is-focused", index === at));
    const top = nodes[at]?.offsetTop || 0;
    shift(frame.track, nodes.length ? scrollTo(top, LIST_VIEW, frame.track.scrollHeight + 48) : 0);
  };
  const draw = () => {
    const reviews = page.reviews(episode);
    ({ items } = reviews);
    frame.track.innerHTML = "";
    const count = `${items.length} review${items.length === 1 ? "" : "s"}`;
    frame.say(["Reviews", items.length ? count : ""]);
    hint.textContent = items.length ? "OK opens the full review" : "";
    nodes = items.map((review) => drawReview(frame.track, review));
    if (!items.length) {
      const none = episode
        ? "No reviews for this episode yet. Episode reviews come from Trakt, so they show when you're signed in to Trakt."
        : "No reviews yet.";
      element("mosaic-panel-empty", frame.track, reviews.loading ? "Loading reviews…" : none);
    }
    at = Math.max(0, Math.min(at, items.length - 1));
    update();
  };
  draw();
  return {
    name: "reviews",
    where: () => ({ at, episode }),
    move(direction) {
      const next = at + (direction === "down" ? 1 : direction === "up" ? -1 : 0);
      if (!items[next]) return;
      at = next;
      update();
    },
    press() {
      if (items[at]) page.openReader(items, at);
    },
    hold() {},
    back: () => page.closePanel(),
    refresh: draw,
    close: () => frame.root.remove()
  };
}

/** One review in full. Left and Right go to the others, Up and Down scroll. */
export function createReader(parent, { items, at: start, onClose }) {
  const root = element("mosaic-reader", parent);
  let at = start;
  let top = 0;
  let shown = false;
  let body = null;
  let track = null;
  const draw = () => {
    root.innerHTML = "";
    top = 0;
    const review = items[at];
    const hidden = review.spoiler && !shown;
    const sheet = element("mosaic-reader-sheet", root);
    const node = drawReview(sheet, { ...review, spoiler: hidden });
    body = node.querySelector(".mosaic-review-text");
    track = element("mosaic-reader-text", null, body.textContent);
    body.textContent = "";
    body.appendChild(track);
    const place = items.length > 1 ? `${at + 1} of ${items.length} · Left and Right for more` : "";
    element("mosaic-reader-foot", sheet, place);
  };
  draw();
  return {
    move(direction) {
      if (direction === "left" || direction === "right") {
        const next = at + (direction === "right" ? 1 : -1);
        if (!items[next]) return;
        at = next;
        shown = false;
        draw();
        return;
      }
      const most = Math.max(0, track.offsetHeight - body.clientHeight);
      top = Math.max(0, Math.min(most, top + (direction === "down" ? 240 : -240)));
      shift(track, top);
    },
    press() {
      if (!items[at].spoiler || shown) return;
      shown = true;
      draw();
    },
    hold() {},
    back: onClose,
    close: () => root.remove()
  };
}
