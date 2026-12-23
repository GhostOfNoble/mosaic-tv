import { WatchProgressStore } from "../../data/local/watchProgressStore.js";
import { ProfileManager } from "../../core/profile/profileManager.js";
import { LiveContent } from "../../core/live/liveContent.js";
import { PlayerController } from "../../core/player/playerController.js";

// The Night Portal plays once the picture is ready, between the loading screen and the film, and only when a film or
// episode starts for the first time: not on live TV, a resume, a rewatch or a trailer (Android: PlaybackIntroState).
export function isFirstPlay(params = {}, progressItems = []) {
  const id = String(params.itemId || "").trim();
  if (!id || params.isTrailer || params.startFromBeginning) return false;
  if (!["movie", "series", "anime"].includes(String(params.itemType || "").toLowerCase()))
    return false;
  if (LiveContent.isLive(id, params.itemType, params.addonBaseUrl)) return false;
  if (Number(params.resumePositionMs || 0) > 0) return false;
  return !progressItems.some(
    (item) =>
      item.contentId === id &&
      (params.season == null ||
        (Number(item.season) === Number(params.season) &&
          Number(item.episode) === Number(params.episode)))
  );
}

export function createFilmIntro(base) {
  return {
    async mount(params = {}, context = {}) {
      this.filmIntroArmed = false;
      try {
        this.filmIntroArmed = isFirstPlay(
          params,
          WatchProgressStore.listForProfile(ProfileManager.getActiveProfileId())
        );
      } catch (error) {
        console.warn("Film intro skipped", error);
      }
      return base.mount.call(this, params, context);
    },

    presentStartedPlayback() {
      if (this.filmIntroPlaying) return;
      const armed = this.filmIntroArmed;
      this.filmIntroArmed = false;
      const token = this.playerMountToken;
      if (!armed || this.paused || !globalThis.MosaicIntro) {
        base.presentStartedPlayback.call(this);
        return;
      }
      const finish = () => {
        this.filmIntroPlaying = false;
        if (!this.playerRouteActive || this.playerMountToken !== token) return;
        PlayerController.video?.play?.()?.catch?.(() => {});
        base.presentStartedPlayback.call(this);
      };
      this.filmIntroPlaying = true;
      if (globalThis.MosaicIntro.playNight(finish)) PlayerController.video?.pause?.();
      else finish();
    },

    cleanup(...args) {
      this.filmIntroArmed = false;
      if (this.filmIntroPlaying) globalThis.MosaicIntro?.stop();
      return base.cleanup.apply(this, args);
    }
  };
}
