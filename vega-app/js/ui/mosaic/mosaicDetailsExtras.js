// The details page's bins, reviews and hold-OK menus.
import { loadTitleExtras, mergeReviews } from "../../core/details/titleExtras.js";
import { binsRepository } from "../../data/repository/binsRepository.js";
import { upcomingDate, ReleaseReminders } from "../../data/local/releaseRemindersStore.js";
import { TitleRatings } from "../../data/local/titleRatingsStore.js";
import { createBinName, createBinPicker } from "./mosaicBins.js";
import { ratingIcon } from "./mosaicDetailsIcons.js";
import { RATE_BUTTONS, episodeTag, seasonName } from "./mosaicDetailsModel.js";
import { createReader } from "./mosaicDetailsPanels.js";
import { createHoldMenu } from "./mosaicHoldMenu.js";

const PLAY_PLACE = { left: "536px" };
const SEASON_PLACE = { left: "600px", top: "440px", width: "520px" };

const fromTrakt = ({ authorDisplayName, comment, rating, createdAt, spoiler, ...more }) => ({
  name: authorDisplayName,
  comment,
  rating: rating || null,
  createdAt: createdAt || "",
  spoiler: Boolean(spoiler || more.containsInlineSpoilers)
});

export function createMosaicDetailsExtras(nuvio) {
  return {
    // ---- Cast, crew and reviews from TMDB ----

    async loadExtras() {
      const token = this.detailLoadToken;
      if (this.extrasFor === token) return;
      this.extrasFor = token;
      this.extras = null;
      this.episodeReviews = new Map();
      const ids = [this.params?.itemId, this.meta.id, this.meta.imdbId];
      const extras = await loadTitleExtras({ ids, isSeries: this.isSeries() });
      if (token !== this.detailLoadToken) return;
      this.extras = extras;
      this.updateRenderedDetailSections(this.meta);
    },

    reviews(episode = null) {
      if (episode) return this.episodeReviews?.get(episode.id) || { items: [], loading: true };
      const items = mergeReviews(
        (this.commentsItems || []).map(fromTrakt),
        this.extras?.reviews || []
      );
      return { items, loading: !this.extras || Boolean(this.commentsLoading) };
    },

    async openEpisodeReviews(episode) {
      const returnTo = { name: "episodes", was: this.panel.where() };
      this.closeOverlay();
      this.openPanel("reviews", { episode });
      this.panel.returnTo = returnTo;
      if (this.episodeReviews.has(episode.id)) return;
      const token = this.detailLoadToken;
      // Nuvio's request for one episode's comments goes by these two.
      const target = nuvio.resolveTraktCommentsTarget.call(
        Object.assign(Object.create(this), {
          commentsMode: "episode",
          commentsEpisodeTarget: episode
        }),
        this.meta
      );
      const found = await this.fetchTraktCommentsPage(1, { target }).catch(() => ({ items: [] }));
      if (token !== this.detailLoadToken) return;
      const items = mergeReviews(found.items.map(fromTrakt), []);
      this.episodeReviews.set(episode.id, { items, loading: false });
      this.panel?.refresh();
    },

    // ---- Bins ----

    async loadBins() {
      const token = this.detailLoadToken;
      const state = await binsRepository.around(this.getCurrentLibraryItem()).catch((error) => {
        console.warn("Bins didn't load", error);
        return null;
      });
      if (!state || token !== this.detailLoadToken || !this.shell?.isConnected) return;
      this.binState = state;
      this.updatePage(this.meta);
    },

    underBinButton() {
      const button = this.parts.rate.children[RATE_BUTTONS.indexOf("bin")];
      const { left, bottom } = button.getBoundingClientRect();
      return { left: `${left}px`, top: `${bottom + 16}px` };
    },

    /** Into the starred bin, or out of the only one it's in; with more to choose from, the list. */
    async pressBin() {
      const { bins, holding } = this.binState;
      const starred = bins.find((bin) => bin.starred);
      if (holding.length === 1) await this.setBin(holding[0]);
      else if (!holding.length && starred) await this.setBin(starred);
      else await this.openBins();
    },
    async setBin(bin) {
      const added = await binsRepository.toggle(bin, this.getCurrentLibraryItem());
      this.isSavedInLibrary = added || this.binState.holding.length > 1;
      this.showDetailMessage(added ? `Added to ${bin.name}` : `Removed from ${bin.name}`);
      await this.loadBins();
    },
    async openBins(style = this.underBinButton()) {
      const token = this.detailLoadToken;
      const close = () => this.closeOverlay();
      const menu = await createBinPicker(this.shell, {
        item: this.getCurrentLibraryItem(),
        style,
        onClose: close,
        onPick: async (bin) => {
          close();
          await this.setBin(bin);
        },
        onNew: () => {
          const onDone = async (bin) => {
            close();
            await this.setBin(bin);
          };
          this.setOverlay(createBinName(this.shell, { onDone, onClose: close }));
        }
      });
      if (token === this.detailLoadToken) this.setOverlay(menu);
      else menu.close();
    },

    // ---- Menus over the page ----

    setOverlay(overlay) {
      this.overlay?.close();
      this.overlay = overlay;
      this.shell.classList.add("has-overlay");
      this.checkTrailer();
    },
    closeOverlay() {
      if (!this.overlay) return;
      this.overlay.close();
      this.overlay = null;
      this.shell?.classList.remove("has-overlay");
      if (this.shell?.isConnected) this.checkTrailer();
    },
    openMenu(options) {
      const items = options.items.filter(Boolean).map((item) => ({
        ...item,
        run: () => {
          this.closeOverlay();
          return item.run();
        }
      }));
      const onClose = () => this.closeOverlay();
      this.setOverlay(createHoldMenu(this.shell, { ...options, items, onClose }));
    },
    openReader(items, at) {
      const onClose = () => this.closeOverlay();
      this.setOverlay(createReader(this.shell, { items, at, onClose }));
    },

    openPlayMenu() {
      const { top } = this.parts.menu.getBoundingClientRect();
      this.openMenu({
        title: this.playText().label,
        style: { ...PLAY_PLACE, top: `${top - 68}px` },
        items: [
          {
            icon: "list",
            label: "Play manually",
            run: () => this.playDefaultFromHero({ manualSelection: true })
          },
          this.getActiveResumeProgress() && {
            icon: "replay",
            label: "Start from beginning",
            run: () => this.playDefaultFromHero({ startOver: true })
          }
        ]
      });
    },

    openSeasonMenu(season) {
      const watched = this.isSeasonFullyWatched(season);
      this.openMenu({
        title: seasonName(season),
        style: SEASON_PLACE,
        items: [
          {
            icon: "check",
            label: `Mark season as ${watched ? "unwatched" : "watched"}`,
            run: () => this.setSeasonWatchedState(season, !watched)
          }
        ]
      });
    },

    openEpisodeMenu(episode, style) {
      const about = this.about();
      const upcoming = upcomingDate(episode.released);
      const reminder = upcoming && ReleaseReminders.has({ ...about, ...episode });
      const current = TitleRatings.episode(about.id, episode);
      const rate = (rating, label) => ({
        svg: ratingIcon(rating, current === rating),
        label,
        checked: current === rating,
        run: () => {
          TitleRatings.toggleEpisode(about, episode, rating);
          this.panel.refresh();
        }
      });
      const upToHere = this.episodes.filter(
        ({ season, episode: number }) =>
          season > 0 &&
          (season < episode.season || (season === episode.season && number <= episode.episode))
      );
      this.openMenu({
        title: `${episodeTag(episode.episode)} · ${episode.title}`,
        style,
        items: [
          upcoming
            ? {
                icon: reminder ? "notifications_active" : "notifications_none",
                label: reminder ? "Reminder on" : "Remind me",
                checked: reminder,
                run: () => this.pressEpisode(episode)
              }
            : { icon: "play_arrow", label: "Play", run: () => this.pressEpisode(episode) },
          rate("like", "Liked"),
          rate("love", "Loved"),
          rate("dislike", "Not for me"),
          !upcoming && {
            icon: "check",
            label: "Mark watched up to here",
            run: () =>
              this.setEpisodesWatchedState(upToHere, true).then(() => this.panel?.refresh())
          },
          { icon: "list", label: "Add to bin", run: () => this.openBins(style) },
          {
            icon: "chat_bubble_outline",
            label: "Reviews",
            run: () => this.openEpisodeReviews(episode)
          }
        ]
      });
    }
  };
}
