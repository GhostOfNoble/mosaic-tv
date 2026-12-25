// Mosaic's details page, laid out and behaving like the Android app's (ui/screens/detail/NewDetailsContent.kt).
// Nuvio's screen underneath still loads the title, keeps what's been watched and starts playback; this draws the page
// and moves about it.
import { createMosaicDetailsExtras } from "./mosaicDetailsExtras.js";
import { ratingIcon } from "./mosaicDetailsIcons.js";
import {
  RATE_BUTTONS,
  castAndLeads,
  creditLines,
  factsOf,
  metaLine,
  moveOnPage,
  scoresOf,
  seasonsOf,
  watchable
} from "./mosaicDetailsModel.js";
import {
  createCastPanel,
  createEpisodesPanel,
  createReviewsPanel,
  createSimilarPanel
} from "./mosaicDetailsPanels.js";
import { element, icon, image } from "./mosaicPosters.js";
import { mergeCredits } from "../../core/details/titleExtras.js";
import {
  shortDate,
  upcomingDate,
  ReleaseReminders
} from "../../data/local/releaseRemindersStore.js";
import { TitleRatings } from "../../data/local/titleRatingsStore.js";
import { getWatchProgressFraction } from "../../domain/model/watchProgress.js";
import { Platform } from "../../platform/index.js";
import { focusWithoutScroll } from "../navigation/focusWithoutScroll.js";
import { Router } from "../navigation/routerState.js";
import {
  isSeriesDetailMeta,
  resolveDetailBackdropUrl,
  resolveEpisodeImdbRating,
  resolveTrailerItems
} from "../screens/detail/metaDetailsScreenContext.js";

const HOLD_MS = 500;
const FADE_MS = 4_000;
const PLAY_HEIGHT = 72;
const ITEM_HEIGHT = 60;
const ITEM_GAP = 4;
const COLLECTION_STEP = 464;
const COLLECTION_VIEW = 1728;
const DIRECTIONS = { 37: "left", 38: "up", 39: "right", 40: "down" };
const PANELS = {
  episodes: createEpisodesPanel,
  cast: createCastPanel,
  similar: createSimilarPanel,
  reviews: createReviewsPanel
};

const RATE_LABELS = {
  like: ["I like this", "I like this ✓"],
  love: ["I love this!", "I love this! ✓"],
  dislike: ["Not for me", "Not for me ✓"],
  watched: ["Mark watched", "Watched"]
};

export function createMosaicDetails(nuvio) {
  return {
    ...createMosaicDetailsExtras(nuvio),

    async mount(params = {}, context = {}) {
      this.closeOverlay();
      this.shell = null;
      this.panel = null;
      this.spot = { zone: "play", at: 0 };
      this.menuKey = "";
      this.opening = null;
      this.ok = null;
      this.extras = null;
      this.binState = { bins: [], holding: [] };
      this.binsAsked = null;
      await nuvio.mount.call(this, params, context);
      if (this.shell || !this.isLoadingDetail) return;
      // The title's name and picture are known already; the rest fills in.
      this.drawPage({
        id: params.itemId,
        type: params.itemType,
        name: params.fallbackTitle || "",
        poster: params.fallbackPoster,
        background: params.fallbackBackground
      });
      this.shell.classList.add("is-loading");
    },

    // ---- What Nuvio's screen asks for when something changed ----

    render(meta) {
      this.pendingFocusRestore = null;
      if (this.shell?.isConnected) this.updatePage(meta);
      else this.drawPage(meta);
      this.shell.classList.remove("is-loading");
      if (this.opening) {
        const { name, was } = this.opening;
        this.opening = null;
        this.openPanel(name, was);
      }
      this.loadExtras();
      this.loadBins();
      if (this.spot.zone === "play") this.restartTrailerAutoplayTimer();
    },

    updateRenderedDetailSections(meta) {
      if (this.redraw) return;
      this.redraw = requestAnimationFrame(() => {
        this.redraw = null;
        if (!this.shell?.isConnected || !this.meta) return;
        this.updatePage(this.meta || meta);
        this.panel?.refresh();
      });
    },

    syncEpisodePlaybackDom() {
      this.updateRenderedDetailSections(this.meta);
    },
    syncDetailActionButtons() {
      this.loadBins();
      this.updateRenderedDetailSections(this.meta);
    },
    syncRatingButton() {},
    applyPreferredEpisodeFocus: () => false,
    captureDetailFocus: () => null,
    focusDetailDescriptor() {
      if (this.shell) focusWithoutScroll(this.shell);
      return true;
    },

    captureRouteState() {
      return {
        ...nuvio.captureRouteState.call(this),
        mosaic: {
          spot: this.spot,
          menuKey: this.menuKey,
          panel: this.panel && { name: this.panel.name, was: this.panel.where() }
        }
      };
    },
    hydrateFromRouteState(state, params) {
      const known = nuvio.hydrateFromRouteState.call(this, state, params);
      if (known && state.mosaic) {
        this.spot = state.mosaic.spot;
        this.menuKey = state.mosaic.menuKey;
        this.opening = state.mosaic.panel;
      }
      return known;
    },

    cleanup() {
      cancelAnimationFrame(this.redraw);
      this.redraw = null;
      clearTimeout(this.fadeTimer);
      clearTimeout(this.ok?.timer);
      this.ok = null;
      this.closeOverlay();
      this.panel?.close();
      this.panel = null;
      nuvio.cleanup.call(this);
    },

    // ---- The title ----

    isSeries() {
      return isSeriesDetailMeta(this.meta || {}, this.episodes || []);
    },
    trailers() {
      return resolveTrailerItems(this.meta || {});
    },
    /** The title in the few words ratings and reminders keep. */
    about() {
      return {
        id: String(this.params?.itemId || this.meta.id),
        type: this.params?.itemType || this.meta.type,
        name: this.meta.name,
        title: this.meta.name
      };
    },
    /** What Play would start, when that isn't out yet: a film, or a show's next episode. */
    comingOut() {
      if (!this.isSeries()) {
        const date = upcomingDate(this.meta.released, this.meta.releaseInfo);
        return date && { date, about: this.about() };
      }
      const episode = this.nextEpisodeToWatch || this.episodes[0];
      const date = upcomingDate(episode?.released);
      return date && { date, about: { ...this.about(), ...episodeOf(episode) } };
    },
    people() {
      const { cast, leads } = castAndLeads(this.meta, this.castItems || []);
      const directors = this.meta.credits?.crew?.filter(({ job }) => job === "Director") || [];
      const named = directors.map(({ name }) => ({ name, character: "Director", photo: "" }));
      return { cast, leads: leads.length ? leads : named };
    },
    credits() {
      const { cast, leads } = this.people();
      return mergeCredits(cast, leads, this.extras?.credits || { cast: [], crew: [] });
    },
    aboutEpisode(episode) {
      const watched = this.isEpisodeMarkedWatched(episode);
      const upcoming = upcomingDate(episode.released);
      return {
        watched,
        upcoming,
        reminder:
          Boolean(upcoming) && ReleaseReminders.has({ ...this.about(), ...episodeOf(episode) }),
        progress: watched
          ? 0
          : getWatchProgressFraction(this.getEpisodeMenuProgress(episode) || {}),
        rating: resolveEpisodeImdbRating(episode, this.seriesRatingsBySeason),
        thumb: TitleRatings.episode(this.about().id, episode)
      };
    },

    // ---- Drawing ----

    drawPage(meta) {
      this.container.innerHTML = "";
      const shell = element("series-detail-shell mosaic-details", this.container);
      shell.tabIndex = -1;
      this.shell = shell;
      this.drawn = {};
      this.backdrop = element("mosaic-details-backdrop", shell);
      element("detail-trailer-layer", shell);
      element("mosaic-details-shade", shell);
      this.corner = element("mosaic-details-corner", shell);
      this.page = element("mosaic-details-page", shell);
      this.hero = element("mosaic-details-hero", this.page);
      const part = (name) => element(`mosaic-details-${name}`, this.hero);
      this.parts = {
        logo: part("logo"),
        facts: part("facts"),
        synopsis: part("synopsis"),
        credits: part("credits"),
        rate: part("rate"),
        menu: part("menu")
      };
      this.parts.collection = element("mosaic-details-collection", this.page);
      this.updatePage(meta);
      focusWithoutScroll(shell);
    },

    /** Draws a part again only if what it shows has changed. */
    part(name, shows, draw) {
      const key = JSON.stringify(shows);
      if (this.drawn[name] === key) return;
      this.drawn[name] = key;
      const node = this.parts[name];
      node.innerHTML = "";
      draw(node);
    },

    drawLogo(parent, meta = this.meta) {
      const say = () => {
        parent.innerHTML = "";
        element("mosaic-details-name", parent, meta.name);
      };
      if (meta.logo) image(meta.logo, parent).addEventListener("error", say);
      else say();
    },

    updatePage(meta) {
      const known = this.meta === meta;
      const episodes = this.episodes || [];
      const isSeries = isSeriesDetailMeta(meta, episodes);
      this.part("logo", [meta.logo, meta.name], (node) => {
        this.drawLogo(node, meta);
        this.corner.innerHTML = "";
        this.drawLogo(this.corner, meta);
      });
      this.drawBackdrop(meta);
      if (!known) return;

      const people = this.people();
      const line = metaLine(meta, episodes, isSeries);
      const scores = scoresOf(meta);
      this.part("facts", [line, scores], (node) => drawFacts(node, line, scores));
      const facts = factsOf(meta, episodes, people, isSeries);
      const synopsis = String(meta.description || "").trim();
      this.part("synopsis", [synopsis, facts], (node) => drawSynopsis(node, synopsis, facts));
      const credits = creditLines(people, isSeries);
      this.part("credits", credits, (node) =>
        credits.forEach(([label, names]) => {
          const row = element("mosaic-details-credit", node);
          element("", row, label);
          element("", row, names);
        })
      );
      this.drawRating();
      this.drawMenu(isSeries);
      this.drawCollection();
      this.updateFocus();
    },

    drawBackdrop(meta) {
      const url = resolveDetailBackdropUrl(meta);
      if (!url || this.drawn.backdrop === url) return;
      this.drawn.backdrop = url;
      const old = [...this.backdrop.children];
      const picture = image(url, this.backdrop);
      picture.addEventListener("load", () => {
        picture.classList.add("is-shown");
        setTimeout(() => old.forEach((node) => node.remove()), 450);
      });
    },

    ratingOf(button) {
      if (button === "bin") return this.binState.holding.length > 0;
      if (button === "watched") return Boolean(this.isMarkedWatched);
      return TitleRatings.title(this.about().id) === button;
    },
    rateLabel(button) {
      if (button !== "bin") return RATE_LABELS[button][this.ratingOf(button) ? 1 : 0];
      const { holding } = this.binState;
      if (!holding.length) return "Add to bin";
      return holding.length === 1 ? `In ${holding[0].name}` : `In ${holding.length} bins`;
    },
    drawRating() {
      const on = RATE_BUTTONS.map((button) => this.ratingOf(button));
      const labels = RATE_BUTTONS.map((button) => this.rateLabel(button));
      this.part("rate", [on, labels], (node) => {
        RATE_BUTTONS.forEach((button, at) => {
          const circle = element("mosaic-rate", node);
          if (button === "watched")
            icon(on[at] ? "visibility" : "remove_red_eye", circle, on[at] ? "is-on" : "is-off");
          else circle.innerHTML = ratingIcon(button, on[at]);
        });
        element("mosaic-rate-label", node);
      });
    },

    /** Play's words, and what stands in for it before a film is out. */
    playText() {
      const coming = this.comingOut();
      if (coming) {
        const on = ReleaseReminders.has(coming.about);
        return {
          icon: on ? "notifications_active" : "notifications_none",
          label: on ? "Reminder on" : "Remind me",
          aside: shortDate(coming.date)
        };
      }
      const label = this.isSeries() ? this.getSeriesHeroPlayLabel() : this.getMovieHeroPlayLabel();
      return { icon: "play_arrow", label, aside: "" };
    },

    drawMenu(isSeries) {
      const seasons = seasonsOf(this.episodes || []).filter((season) => season > 0).length;
      const similar = (this.moreLikeThisItems || []).length;
      const reviews = this.reviews().items.length;
      const items = [
        !this.comingOut() && { key: "sources", icon: "layers", label: "Sources" },
        isSeries && {
          key: "episodes",
          icon: "tv",
          label: "Episodes",
          aside: `${seasons} season${seasons === 1 ? "" : "s"}`
        },
        { key: "cast", icon: "people_outline", label: "Cast & Crew" },
        similar && { key: "similar", icon: "grid_view", label: "Similar titles" },
        {
          key: "reviews",
          icon: "chat_bubble_outline",
          label: "Reviews",
          aside: reviews ? String(reviews) : ""
        },
        !isSeries && this.trailerSource && { key: "trailer", icon: "movie", label: "Play trailer" },
        isSeries &&
          watchable(this.episodes || []).length && {
            key: "random",
            icon: "shuffle",
            label: "Random episode"
          }
      ].filter(Boolean);
      this.menuItems = items;
      const play = this.playText();
      this.part("menu", [play, items], (node) => {
        element("mosaic-details-lens", node);
        [{ ...play, className: "is-play" }, ...items].forEach((item) => {
          const row = element(`mosaic-details-item ${item.className || ""}`, node);
          icon(item.icon, row, "mosaic-details-icon");
          element("mosaic-details-label", row, item.label);
          if (item.aside) element("mosaic-details-aside", row, item.aside);
        });
      });
      // Items arrive while focus is on one: it stays on the same item, not the same place.
      if (this.spot.zone === "menu") {
        const at = items.findIndex(({ key }) => key === this.menuKey);
        this.spot = at < 0 ? { zone: "play", at: 0 } : { zone: "menu", at };
      }
    },

    drawCollection() {
      const items = this.collectionItems || [];
      this.part("collection", [this.collectionName, items.map(({ id }) => id)], (node) => {
        if (!items.length) return;
        element("mosaic-details-heading", node, this.collectionName || "Collection");
        const track = element("mosaic-details-track", node);
        items.forEach((item) => {
          const card = element("mosaic-details-card", track);
          const picture = element("mosaic-details-picture", card);
          const url = item.landscapePoster || item.background || item.poster;
          if (url) image(url, picture);
          element("mosaic-details-card-name", card, item.name);
          if (item.releaseInfo) element("mosaic-details-card-year", card, item.releaseInfo);
        });
      });
    },

    updateFocus() {
      if (!this.drawn.menu) return;
      const { zone, at } = this.spot;
      const { synopsis, rate, menu, collection } = this.parts;
      const mark = (nodes, on) =>
        [...nodes].forEach((node, index) => node.classList.toggle("is-focused", on === index));
      this.shell.classList.toggle("is-reading", zone === "synopsis");
      synopsis.classList.toggle("is-focused", zone === "synopsis");
      const circles = rate.querySelectorAll(".mosaic-rate");
      mark(circles, zone === "rate" ? at : -1);
      rate.lastChild.textContent = zone === "rate" ? this.rateLabel(RATE_BUTTONS[at]) : "";
      const place = zone === "play" ? 0 : zone === "menu" ? at + 1 : -1;
      const rows = menu.querySelectorAll(".mosaic-details-item");
      mark(rows, place);
      const lens = menu.firstChild;
      lens.classList.toggle("is-shown", place >= 0);
      if (place >= 0) {
        const top = place ? PLAY_HEIGHT + ITEM_GAP + (place - 1) * (ITEM_HEIGHT + ITEM_GAP) : 0;
        lens.style.height = `${place ? ITEM_HEIGHT : PLAY_HEIGHT}px`;
        lens.style.transform = `translate3d(0, ${top}px, 0)`;
      }
      mark(collection.querySelectorAll(".mosaic-details-card"), zone === "collection" ? at : -1);
      const track = collection.querySelector(".mosaic-details-track");
      if (track) {
        const total = this.collectionItems.length * COLLECTION_STEP;
        const left = Math.max(0, Math.min((at - 1) * COLLECTION_STEP, total - COLLECTION_VIEW));
        track.style.transform = `translate3d(${zone === "collection" ? -left : 0}px, 0, 0)`;
      }
      this.scrollPage(place > 0 ? rows[place] : null);
    },

    /** Only as far as it takes to show what has focus. */
    scrollPage(row) {
      let top = 0;
      if (this.spot.zone === "collection") top = this.page.scrollHeight - 1080;
      else if (row) {
        const { offsetTop } = this.parts.menu;
        top = offsetTop + row.offsetTop + ITEM_HEIGHT + 32 - 1080;
      }
      top = Math.max(0, top);
      this.page.style.transform = `translate3d(0, ${-top}px, 0)`;
      this.shell.classList.toggle("is-scrolled", this.spot.zone === "collection");
    },

    // ---- The trailer behind the page ----

    shouldSuppressTrailerAutoplay() {
      return Boolean(
        this.trailerHasAutoplayed || this.panel || this.overlay || this.spot.zone !== "play"
      );
    },
    markTrailerVisualReady() {
      nuvio.markTrailerVisualReady.call(this);
      this.waitToFade();
    },
    isTrailerBehind() {
      return this.isTrailerPlaying && this.trailerPlaybackMode !== "manual";
    },
    /** After a few seconds without a key, only the logo stays over the trailer. */
    waitToFade() {
      clearTimeout(this.fadeTimer);
      this.shell?.classList.remove("is-faded");
      if (!this.isTrailerBehind() || !this.trailerVisualReady) return;
      this.fadeTimer = setTimeout(() => {
        if (this.isTrailerBehind() && this.spot.zone === "play" && !this.panel && !this.overlay)
          this.shell?.classList.add("is-faded");
      }, FADE_MS);
    },
    /** It plays only while Play has focus and nothing is open over the page. */
    checkTrailer() {
      if (!this.isTrailerBehind()) {
        this.restartTrailerAutoplayTimer();
        return;
      }
      const wait = this.spot.zone !== "play" || Boolean(this.panel || this.overlay);
      this.shell.classList.toggle("is-trailer-waiting", wait);
      if (wait === this.trailerWaits) return;
      this.trailerWaits = wait;
      const video = this.trailerUiRefs?.video;
      if (this.trailerSource?.kind !== "video")
        this.postTrailerProxyCommand(wait ? "pause" : "play");
      else if (wait) video?.pause();
      else video?.play()?.catch(() => {});
    },
    stopTrailerPlayback(options) {
      clearTimeout(this.fadeTimer);
      this.trailerWaits = false;
      this.shell?.classList.remove("is-faded", "is-trailer-waiting");
      nuvio.stopTrailerPlayback.call(this, options);
    },

    // ---- The remote ----

    /** What the keys act on: a menu over everything, an open panel, or the page. */
    front() {
      return this.overlay || this.panel;
    },

    async onKeyDown(event) {
      if (!this.shell) {
        await nuvio.onKeyDown.call(this, event);
        return;
      }
      const code = Number(event.keyCode || 0);
      const isBack = Platform.isBackEvent(event);
      if (!isBack && this.isTrailerPlaying && this.trailerPlaybackMode === "manual") {
        await nuvio.onKeyDown.call(this, event);
        return;
      }
      if (this.shell.classList.contains("is-faded")) {
        event.preventDefault?.();
        this.waitToFade();
        return;
      }
      this.waitToFade();
      if (isBack) {
        event.preventDefault?.();
        if (!event.repeat && !this.consumeBackRequest()) Router.back();
        return;
      }
      if (code === 13) {
        event.preventDefault?.();
        this.okDown(event);
      } else if (DIRECTIONS[code]) {
        event.preventDefault?.();
        this.move(DIRECTIONS[code], Boolean(event.repeat));
      }
    },

    okDown({ repeat }) {
      if (repeat || this.ok) return;
      const press = { held: false };
      this.ok = press;
      press.timer = setTimeout(() => {
        if (this.ok !== press) return;
        press.held = true;
        this.hold();
      }, HOLD_MS);
    },

    async onKeyUp(event) {
      if (Number(event.keyCode || 0) !== 13 || !this.ok) return;
      const { held, timer } = this.ok;
      clearTimeout(timer);
      this.ok = null;
      if (!held) await this.press();
    },

    move(direction, repeat) {
      const front = this.front();
      if (front) {
        front.move(direction, repeat);
        return;
      }
      if (!this.drawn.menu) return;
      const next = moveOnPage(this.spot, direction, {
        synopsis: Boolean(String(this.meta.description || "").trim()),
        menu: this.menuItems.length,
        collection: (this.collectionItems || []).length
      });
      if (!next) return;
      this.spot = next;
      this.menuKey = next.zone === "menu" ? this.menuItems[next.at].key : "";
      this.updateFocus();
      this.checkTrailer();
    },

    async press() {
      const front = this.front();
      if (front) {
        await front.press();
        return;
      }
      if (!this.drawn.menu) return;
      const { zone, at } = this.spot;
      if (zone === "rate") await this.rate(RATE_BUTTONS[at]);
      else if (zone === "play") await this.play();
      else if (zone === "menu") await this.openItem(this.menuItems[at].key);
      else if (zone === "collection") this.openTitle(this.collectionItems[at]);
    },

    hold() {
      const front = this.front();
      if (front) {
        front.hold();
        return;
      }
      const { zone, at } = this.spot;
      if (zone === "play" && this.drawn.menu && !this.comingOut()) this.openPlayMenu();
      else if (zone === "rate" && RATE_BUTTONS[at] === "bin") this.openBins();
    },

    consumeBackRequest() {
      if (this.isTrailerPlaying && this.trailerPlaybackMode === "manual") {
        this.stopTrailerPlayback();
        return true;
      }
      const front = this.front();
      if (front) {
        front.back();
        return true;
      }
      this.stopTrailerPlaybackForNavigation();
      return nuvio.consumeBackRequest.call(this);
    },

    // ---- What the buttons do ----

    async play(options) {
      const coming = this.comingOut();
      if (!coming) {
        await this.playDefaultFromHero(options);
        return;
      }
      ReleaseReminders.toggle(coming.about, coming.date);
      this.updatePage(this.meta);
    },

    async openItem(key) {
      if (key === "sources") await this.play({ manualSelection: true });
      else if (key === "trailer")
        await this.playTrailer({ muted: false, restart: true, initiatedByUser: true });
      else if (key === "random") {
        const episodes = watchable(this.episodes);
        const { id } = episodes[Math.floor(Math.random() * episodes.length)];
        await this.openEpisodeStreamChooser(id);
      } else this.openPanel(key);
    },

    async rate(button) {
      if (button === "bin") await this.pressBin();
      else if (button === "watched") await this.toggleWatched();
      else {
        TitleRatings.toggleTitle(this.about(), button);
        this.updatePage(this.meta);
      }
    },

    /** Nuvio's own Watched button, pressed for it. */
    async toggleWatched() {
      if (this.watchedPending) return;
      this.watchedPending = true;
      const target = element("");
      target.dataset.action = "toggleWatched";
      try {
        const press = { keyCode: 13, pointerActivation: true, target };
        await nuvio.onKeyDown.call(this, press);
      } finally {
        this.watchedPending = false;
      }
      if (this.shell?.isConnected) this.updateRenderedDetailSections(this.meta);
    },

    openTitle(item) {
      if (!item) return;
      this.stopTrailerPlaybackForNavigation();
      Router.navigate("detail", {
        itemId: item.id,
        itemType: item.type || "movie",
        fallbackTitle: item.name,
        fallbackPoster: item.poster || "",
        fallbackBackground: item.background || ""
      });
    },
    openPerson(person, isCrew) {
      if (!person.tmdbId) return;
      this.stopTrailerPlaybackForNavigation();
      Router.navigate("castDetail", {
        castId: person.tmdbId,
        castName: person.name,
        castRole: isCrew ? person.character || "Crew" : person.character || "",
        castPhoto: person.photo || ""
      });
    },
    openCompany(company, kind) {
      const node = element("");
      node.dataset.tmdbId = company.tmdbId || company.id || "";
      node.dataset.entityKind = kind;
      node.dataset.companyName = company.name;
      this.openTmdbEntityFromNode(node);
    },
    playSharedTrailer(trailer) {
      const node = element("");
      node.dataset.trailerYtId = trailer.ytId || "";
      node.dataset.trailerUrl = trailer.url || "";
      node.dataset.trailerTitle = trailer.name || "";
      this.playSharedTrailerFromNode(node);
    },

    pressEpisode(episode) {
      const date = upcomingDate(episode.released);
      if (!date) {
        this.openEpisodeStreamChooser(episode.id);
        return;
      }
      ReleaseReminders.toggle({ ...this.about(), ...episodeOf(episode) }, date);
      this.panel?.refresh();
    },

    // ---- Panels ----

    openPanel(name, was) {
      this.panel?.close();
      this.panel = PANELS[name](this, was);
      this.shell.classList.add("has-panel");
      this.checkTrailer();
    },
    closePanel() {
      const { name, returnTo } = this.panel;
      if (name === "reviews" && returnTo) {
        this.openPanel(returnTo.name, returnTo.was);
        return;
      }
      this.panel.close();
      this.panel = null;
      this.shell.classList.remove("has-panel");
      this.updatePage(this.meta);
      this.checkTrailer();
    }
  };
}

export const episodeOf = ({ season, episode, title }) => ({
  season,
  episode,
  episodeTitle: title
});

function drawFacts(node, line, { age, imdb, tmdb }) {
  const first = element("mosaic-details-line", node);
  line.forEach((text) => element("", first, text));
  if (!age && !imdb && !tmdb) return;
  const second = element("mosaic-details-line is-scores", node);
  if (age) element("mosaic-details-age", second, age);
  if (imdb) {
    element("mosaic-search-source is-imdb", second, "IMDb");
    element("", second, imdb.toFixed(1));
  }
  if (tmdb) {
    element("mosaic-search-source is-tmdb", second, "TMDB");
    element("", second, String(Math.floor(tmdb * 10)));
  }
}

function drawSynopsis(node, text, facts) {
  if (!text) return;
  element("mosaic-synopsis", node, text);
  const sheet = element("mosaic-synopsis-sheet", node);
  element("mosaic-synopsis-full", sheet, text);
  const half = Math.ceil(facts.length / 2);
  [facts.slice(0, half), facts.slice(half)].forEach((group) => {
    const column = element("mosaic-synopsis-facts", sheet);
    group.forEach(([label, value]) => {
      element("mosaic-synopsis-label", column, label);
      element("mosaic-synopsis-value", column, value);
    });
  });
}
