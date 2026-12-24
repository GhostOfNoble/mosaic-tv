// Mosaic's Calendar: the next episode of every show followed, as a list or by month, laid out like the Android app's
// (ui/screens/calendar/CalendarScreen.kt). What's in focus is told in full on the left.
import { firstDayOfWeekForLocale } from "../../core/calendar/calendarDays.js";
import { ShowFacts } from "../../core/calendar/showFacts.js";
import { addLocalDays, localDateKey } from "../../core/util/episodeReleaseDate.js";
import { CalendarReminders } from "../../data/local/calendarRemindersStore.js";
import { CalendarRepository } from "../../data/repository/calendarRepository.js";
import { Router } from "../navigation/routerState.js";
import {
  LINE,
  MONTHS_AHEAD,
  MONTHS_BACK,
  calendarEntries,
  calendarLines,
  code,
  dayLabel,
  episodesCount,
  isBigDay,
  monthDays,
  monthName,
  relativeDays,
  rowText,
  shortMonth,
  shortWeekday,
  supportText,
  weekday
} from "./mosaicCalendarModel.js";
import { showCalendarNews } from "./mosaicCalendarReminders.js";
import { createDialog } from "./mosaicDialog.js";
import { mosaicPage } from "./mosaicPage.js";
import { element, icon, image } from "./mosaicPosters.js";
import { scrollTo } from "./mosaicSearchModel.js";

const VIEW = 940;
const REDRAW_MS = 400;
const VIEWS = ["list", "month"];
const DAY_SHOWS = 5;
const EMPTY =
  "Nothing here yet. Shows in your library and shows you're watching appear with their next episode.";
const LOADING = "Checking the shows you follow…";

export const MosaicCalendarScreen = {
  ...mosaicPage({ route: "calendar", action: "gotoCalendar" }),

  async mount(params = {}, { isBackNavigation = false } = {}) {
    if (!isBackNavigation || !this.state) {
      const month = 0;
      this.state = {
        zone: "content",
        view: "list",
        pill: 0,
        id: "",
        at: 0,
        month,
        day: "",
        arrow: 0
      };
    }
    const token = this.openPage("mosaic-calendar");
    this.today = addLocalDays(new Date(), 0);
    this.followed = null;
    this.entries = [];
    this.loading = true;
    this.draw();
    this.rebuild();
    CalendarReminders.markSeen();
    showCalendarNews(false);

    const current = () => token === this.mountToken;
    const targets = await CalendarRepository.getTargets().catch(() => []);
    if (!current()) return;
    this.followed = new Set(targets.map(({ contentId }) => contentId));
    this.rebuild();
    await CalendarRepository.refresh({
      targets,
      onSnapshot: () => current() && this.rebuildSoon()
    });
    if (!current()) return;
    this.rebuild();
    ShowFacts.keep(this.followed);
    const dated = new Map(this.entries.map(({ id, days }) => [id, days]));
    const shows = targets
      .map(({ contentId, contentType }) => ({ id: contentId, type: contentType }))
      .sort((a, b) => (dated.get(a.id) ?? Infinity) - (dated.get(b.id) ?? Infinity) || 0);
    await ShowFacts.refresh(shows, { current, onFacts: () => this.rebuildSoon() });
    if (!current()) return;
    this.loading = false;
    this.rebuild();
  },

  // ---- What there is ----

  rebuildSoon() {
    if (this.waiting === this.mountToken) return;
    this.waiting = this.mountToken;
    this.after("rebuild", REDRAW_MS, () => this.rebuild());
  },

  rebuild() {
    this.waiting = 0;
    clearTimeout(this.timers.rebuild);
    const { series } = CalendarRepository.getCachedSnapshot();
    const followed = this.followed
      ? series.filter(({ contentId }) => this.followed.has(contentId))
      : series;
    this.entries = calendarEntries({
      series: followed,
      facts: ShowFacts.all(),
      hasReminder: CalendarReminders.has
    });
    this.byDay = new Map();
    this.entries.forEach((entry) => {
      if (entry.key) this.byDay.set(entry.key, [...(this.byDay.get(entry.key) || []), entry]);
    });
    const { id, at } = this.state;
    const same = this.entries.findIndex((entry) => entry.id === id);
    this.state.at = same < 0 ? Math.min(at, Math.max(0, this.entries.length - 1)) : same;
    const dated = this.entries.filter(({ date }) => date).length;
    this.summary.textContent = this.followed
      ? `${dated} with a date · ${this.followed.size} followed`
      : LOADING;
    this.drawContent();
  },

  daysShows(day) {
    return this.byDay.get(localDateKey(day)) || [];
  },

  // ---- The page ----

  draw() {
    const head = element("mosaic-page-title", this.page);
    element("mosaic-star", head);
    element("", head, "Calendar");
    this.summary = element("mosaic-page-count", head);
    const views = element("mosaic-views", this.page);
    this.pills = ["List", "Month"].map((label) => element("mosaic-search-pill", views, label));
    this.feature = element("mosaic-feature", this.page);
    this.content = element("mosaic-calendar-content", this.page);
  },

  drawContent() {
    this.content.innerHTML = "";
    this.rows = new Map();
    this.cells = [];
    if (this.state.view === "month") this.drawMonth();
    else this.drawList();
    this.told = "";
    this.update();
  },

  drawList() {
    this.track = element("mosaic-calendar-track", this.content);
    const { lines, total } = calendarLines(this.entries);
    this.lines = lines;
    this.total = total;
    if (!lines.length)
      element("mosaic-calendar-empty", this.content, this.loading ? LOADING : EMPTY);
    lines.forEach(({ heading, count, top }) => {
      if (!heading) return;
      const node = element("mosaic-calendar-heading", this.track);
      node.style.top = `${top}px`;
      element("mosaic-section-label", node, heading);
      element("mosaic-calendar-count", node, String(count));
      element("mosaic-calendar-rule", node);
    });
  },

  createRow({ entry, top }) {
    const node = element("mosaic-calendar-row", this.track);
    node.style.top = `${top}px`;
    const tile = element("mosaic-calendar-tile", node);
    element("mosaic-calendar-tile-week", tile, entry.date ? shortWeekday(entry.date) : "");
    element("mosaic-calendar-tile-day", tile, entry.date ? String(entry.date.getDate()) : "–");
    this.drawThumb(node, entry);
    const words = element("mosaic-calendar-words", node);
    element("mosaic-calendar-title", words, entry.title);
    element("mosaic-calendar-line", words, rowText(entry));
    if (entry.marker) element("mosaic-marker", words, entry.marker);
    const side = element("mosaic-calendar-side", node);
    this.drawWhen(side, entry);
    if (entry.reminder) icon("notifications_active", side, "mosaic-calendar-bell");
    return node;
  },

  drawWhen(parent, { days }) {
    const today = days <= 0 ? " is-today" : "";
    const text = days === undefined ? "No date yet" : relativeDays(days);
    return element(`mosaic-when${today}`, parent, text);
  },

  drawThumb(parent, { background, poster }) {
    const node = element("mosaic-calendar-thumb", parent);
    if (background || poster) image(background || poster, node);
  },

  month() {
    return new Date(this.today.getFullYear(), this.today.getMonth() + this.state.month, 1);
  },

  drawMonth() {
    const month = this.month();
    const first = firstDayOfWeekForLocale(navigator.language);
    this.days = monthDays(month, first);
    const head = element("mosaic-month-head", this.content);
    element("mosaic-month-name", head, monthName(month));
    element("mosaic-month-year", head, String(month.getFullYear()));
    this.arrows = ["chevron_left", "chevron_right"].map((name) =>
      icon(name, head, "mosaic-month-arrow")
    );
    const week = element("mosaic-month-week", this.content);
    this.days
      .slice(0, 7)
      .forEach((day) => element("mosaic-month-weekday", week, shortWeekday(day)));
    const grid = element("mosaic-month-grid", this.content);
    this.cells = this.days.map((day) => this.createDay(grid, day, month));
  },

  createDay(grid, day, month) {
    const node = element("mosaic-day", grid);
    const shows = this.daysShows(day);
    const art = shows.map(({ background, poster }) => background || poster).find(Boolean);
    if (art) {
      image(art, node);
      node.classList.add("has-art");
    }
    node.classList.toggle("is-outside", day.getMonth() !== month.getMonth());
    node.classList.toggle("is-today", day.getTime() === this.today.getTime());
    element("mosaic-day-number", node, String(day.getDate()));
    if (shows.some(isBigDay)) element("mosaic-star", node);
    const foot = element("mosaic-day-foot", node);
    if (shows.some(({ reminder }) => reminder)) element("mosaic-day-reminder", foot);
    if (shows.length > 1) element("mosaic-day-count", foot, String(shows.length));
    return node;
  },

  /** The day in focus: the one last looked at if it's on this page, else today, else the 1st. */
  dayAt() {
    const at = this.days.findIndex((day) => localDateKey(day) === this.state.day);
    if (at >= 0) return at;
    const month = this.month();
    const target = this.state.month ? month : this.today;
    return this.days.findIndex((day) => day.getTime() === target.getTime());
  },

  // ---- Focus and what it tells ----

  update() {
    const { zone, view, pill, at, arrow } = this.state;
    this.pills.forEach((node, index) => {
      node.classList.toggle("is-focused", zone === "pills" && index === pill);
      node.classList.toggle("is-selected", VIEWS[index] === view);
    });
    if (view === "month") {
      const focused = this.dayAt();
      this.cells.forEach((node, index) => {
        node.classList.toggle("is-focused", zone === "content" && index === focused);
        node.classList.toggle("is-selected", localDateKey(this.days[index]) === this.state.day);
      });
      this.arrows.forEach((node, index) => {
        node.classList.toggle("is-focused", zone === "arrows" && index === arrow);
        node.classList.toggle("is-off", !this.canTurn(index ? 1 : -1));
      });
      this.tellDay(this.days[focused]);
      return;
    }
    const line = this.lines.find((entry) => entry.at === at);
    const top = !line || at === 0 ? 0 : scrollTo(line.top, VIEW, this.total);
    this.track.style.transform = `translate3d(0, ${-top}px, 0)`;
    this.content.classList.toggle("has-above", top > 0);
    this.lines.forEach((entry) => {
      if (entry.heading) return;
      const near = entry.top > top - 2 * LINE && entry.top < top + VIEW + LINE;
      const node = this.rows.get(entry.at);
      if (near && !node) this.rows.set(entry.at, this.createRow(entry));
      else if (!near && node) {
        node.remove();
        this.rows.delete(entry.at);
      }
      const focused = zone === "content" && entry.at === at;
      this.rows.get(entry.at)?.classList.toggle("is-focused", focused);
    });
    this.tellShow(this.entries[at]);
  },

  /** Only redrawn when it's about something else. */
  tell(about, draw) {
    if (this.told === about) return;
    this.told = about;
    this.feature.innerHTML = "";
    draw();
  },

  drawDate(card, day) {
    const date = element("mosaic-feature-date", card);
    element("mosaic-feature-day", date, String(day.getDate()));
    element("mosaic-feature-month", date, shortMonth(day));
  },

  tellShow(entry) {
    this.tell(`show ${entry?.id}`, () => {
      this.colourPage(entry);
      if (!entry) return;
      const { date, episode } = entry;
      const card = element("mosaic-feature-card", this.feature);
      if (entry.background || entry.poster) image(entry.background || entry.poster, card);
      element("mosaic-feature-shade", card);
      if (entry.marker) element("mosaic-marker is-large", card, entry.marker);
      if (date) {
        this.drawDate(card, date);
        this.drawWhen(card, entry);
      }
      element("mosaic-feature-label", this.feature, date ? weekday(date) : "No date announced");
      element("mosaic-feature-title", this.feature, entry.title);
      const about = date
        ? [code(episode), episode.name].filter(Boolean).join("  ·  ")
        : rowText(entry);
      if (about) element("mosaic-feature-episode", this.feature, about);
      const support = supportText(entry);
      if (support) element("mosaic-feature-support", this.feature, support);
      if (date && episode.overview)
        element("mosaic-feature-overview", this.feature, episode.overview);
      if (!entry.reminder) return;
      const badge = element("mosaic-feature-reminder", this.feature);
      icon("notifications_active", badge, "mosaic-calendar-bell");
      element("", badge, "Reminder on");
    });
  },

  tellDay(day) {
    this.tell(`day ${localDateKey(day)}`, () => {
      const shows = this.daysShows(day);
      const pictured = shows.find(({ background, poster }) => background || poster);
      this.colourPage(pictured);
      const card = element("mosaic-feature-card", this.feature);
      if (pictured) {
        image(pictured.background || pictured.poster, card);
        element("mosaic-feature-shade", card);
      } else card.classList.add("is-plain");
      this.drawDate(card, day);
      const days = Math.round((day - this.today) / 86_400_000);
      const label = [weekday(day), days >= 0 && relativeDays(days)].filter(Boolean).join(" · ");
      element("mosaic-feature-label", this.feature, label);
      const count = shows.length ? episodesCount(shows.length) : "Nothing airs this day";
      element("mosaic-feature-title", this.feature, count);
      shows.slice(0, DAY_SHOWS).forEach((entry) => {
        const row = element("mosaic-feature-show", this.feature);
        this.drawThumb(row, entry);
        const words = element("mosaic-calendar-words", row);
        element("mosaic-feature-show-title", words, entry.title);
        element("mosaic-calendar-line", words, code(entry.episode));
        if (entry.reminder) icon("notifications_active", row, "mosaic-calendar-bell");
      });
      const more = shows.length - DAY_SHOWS;
      if (more > 0) element("mosaic-feature-support", this.feature, `+${more}`);
    });
  },

  // ---- Moving about ----

  enter() {
    const empty = this.state.view === "list" && !this.entries.length;
    this.setZone(empty ? "pills" : "content");
  },

  move(direction, repeat) {
    const { zone, view, pill } = this.state;
    if (zone === "pills") {
      if (direction === "right" && !pill) this.focusPill(1);
      else if (direction === "left" && pill) this.focusPill(0);
      else if (direction === "left" && !repeat) this.setZone("menu");
      else if (direction === "down" && view === "month") this.setZone("arrows");
      else if (direction === "down" && this.entries.length) this.setZone("content");
    } else if (zone === "arrows") this.moveArrows(direction, repeat);
    else if (view === "month") this.moveDay(direction, repeat);
    else this.moveRow(direction, repeat);
  },

  focusPill(pill) {
    this.state.pill = pill;
    this.setZone("pills");
  },

  moveRow(direction, repeat) {
    if (direction === "left" && !repeat) this.setZone("menu");
    if (direction !== "up" && direction !== "down") return;
    const next = this.state.at + (direction === "down" ? 1 : -1);
    if (next < 0 && !repeat) this.focusPill(0);
    if (!this.entries[next]) return;
    this.state.at = next;
    this.state.id = this.entries[next].id;
    this.update();
  },

  moveArrows(direction, repeat) {
    const { arrow } = this.state;
    if (direction === "up") this.focusPill(1);
    else if (direction === "down") {
      this.state.day = localDateKey(this.days[5 + arrow]);
      this.setZone("content");
    } else if (direction === "right" || arrow) {
      this.state.arrow = direction === "right" ? 1 : 0;
      this.update();
    } else if (!repeat) this.setZone("menu");
  },

  moveDay(direction, repeat) {
    const at = this.dayAt();
    const column = at % 7;
    if (direction === "left" && !column) {
      if (!repeat) this.setZone("menu");
      return;
    }
    if (direction === "up" && at < 7) {
      if (!repeat) this.setZone("arrows");
      return;
    }
    if (direction === "right" && column === 6) return;
    const day = this.days[at + { left: -1, right: 1, up: -7, down: 7 }[direction]];
    if (!day) return;
    this.state.day = localDateKey(day);
    this.update();
  },

  canTurn(step) {
    const next = this.state.month + step;
    return next >= -MONTHS_BACK && next <= MONTHS_AHEAD;
  },

  okPressed() {
    const { zone, view, pill, arrow, at } = this.state;
    if (zone === "pills") {
      if (VIEWS[pill] === view) return;
      this.state.view = VIEWS[pill];
      if (this.entries.length || pill) this.state.zone = "content";
      this.drawContent();
    } else if (zone === "arrows") {
      const step = arrow ? 1 : -1;
      if (!this.canTurn(step)) return;
      this.state.month += step;
      this.drawContent();
    } else if (view === "list") this.openActions(this.entries[at]);
    else {
      const day = this.days[this.dayAt()];
      const shows = this.daysShows(day);
      if (shows.length > 1) this.openDay(day, shows);
      else this.openActions(shows[0]);
    }
  },

  // ---- What can be done with a show ----

  openMenu(options) {
    this.closeMenu();
    this.menu = createDialog(this.shell, options);
  },

  openDay(day, shows) {
    this.openMenu({
      title: `${weekday(day)} ${day.getDate()} ${monthName(day)}`,
      subtitle: episodesCount(shows.length),
      items: shows.map((entry) => ({
        icon: entry.reminder ? "notifications_active" : "",
        on: true,
        label: entry.title,
        text: [code(entry.episode), entry.episode.name].filter(Boolean).join(" · "),
        run: () => this.openActions(entry)
      }))
    });
  },

  openActions(entry) {
    if (!entry) return;
    const { id, title, date, days, episode, reminder } = entry;
    const items = [
      { icon: "open_in_new", label: "Open the show", run: () => this.openShow(entry) }
    ];
    // A reminder needs a day to fire on; one that's on can always be turned off.
    if (reminder || date) {
      items.push({
        icon: reminder ? "notifications_active" : "notifications_none",
        on: reminder,
        label: reminder ? "Turn off reminder" : "Remind me",
        text: reminder ? "" : "You'll see it on Home the day it comes out.",
        run: () => {
          this.closeMenu();
          CalendarReminders.toggle(id, title);
          this.rebuild();
        }
      });
    }
    const about = date && [code(episode), dayLabel(date), relativeDays(days)].join(" · ");
    this.openMenu({ title, subtitle: about || "No date yet", items });
  },

  openShow({ id, type, title, poster, background, episode }) {
    this.state.id = id;
    Router.navigate("detail", {
      itemId: id,
      itemType: type,
      fallbackTitle: title,
      fallbackPoster: poster,
      fallbackBackground: background,
      returnFocusSeason: episode?.season,
      returnFocusEpisode: episode?.episode
    });
  }
};
