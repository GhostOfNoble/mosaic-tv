import assert from "node:assert/strict";
import test from "node:test";

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { createFilmIntro, isFirstPlay } = await import("./mosaicFilmIntro.js");

const film = { itemId: "tt1", itemType: "movie" };
const episode = { itemId: "tt2", itemType: "series", season: 1, episode: 2 };

test("the film intro is for a first play only", () => {
  assert.equal(isFirstPlay(film, []), true);
  assert.equal(isFirstPlay(film, [{ contentId: "tt1", positionMs: 5000 }]), false);
  assert.equal(isFirstPlay({ ...film, resumePositionMs: 9000 }, []), false);
  assert.equal(isFirstPlay({ ...film, startFromBeginning: true }, []), false);
  assert.equal(isFirstPlay(episode, [{ contentId: "tt2", season: 1, episode: 1 }]), true);
  assert.equal(isFirstPlay(episode, [{ contentId: "tt2", season: 1, episode: 2 }]), false);
});

test("live TV never gets it", () => {
  assert.equal(isFirstPlay({ itemId: "xtl:7", itemType: "tv" }, []), false);
  assert.equal(isFirstPlay({ itemId: "xtl:7", itemType: "movie" }, []), false);
  assert.equal(isFirstPlay({ itemId: "", itemType: "movie" }, []), false);
});

function player() {
  const presented = [];
  const screen = {
    presentStartedPlayback() {
      presented.push("film");
    },
    cleanup() {
      this.playerRouteActive = false;
    }
  };
  return {
    presented,
    screen: { ...screen, ...createFilmIntro(screen), playerRouteActive: true, playerMountToken: 1 }
  };
}

test("the film appears once, after the intro", () => {
  const { screen, presented } = player();
  let end;
  globalThis.MosaicIntro = { playNight: (done) => Boolean((end = done)), stop: () => end() };
  screen.filmIntroArmed = true;
  screen.presentStartedPlayback();
  screen.presentStartedPlayback();
  assert.deepEqual(presented, []);
  end();
  assert.deepEqual(presented, ["film"]);
  screen.presentStartedPlayback();
  assert.deepEqual(presented, ["film", "film"]);
});

test("an intro that cannot play leaves the film alone", () => {
  const { screen, presented } = player();
  globalThis.MosaicIntro = { playNight: () => false };
  screen.filmIntroArmed = true;
  screen.presentStartedPlayback();
  assert.deepEqual(presented, ["film"]);
});

test("leaving the player ends the intro without starting the film", () => {
  const { screen, presented } = player();
  let end;
  globalThis.MosaicIntro = { playNight: (done) => Boolean((end = done)), stop: () => end() };
  screen.filmIntroArmed = true;
  screen.presentStartedPlayback();
  screen.playerMountToken = 2;
  screen.cleanup();
  assert.deepEqual(presented, []);
});
