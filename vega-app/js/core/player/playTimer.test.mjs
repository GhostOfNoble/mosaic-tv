import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { PlayTimer } from "./playTimer.js";

mock.timers.enable({ apis: ["Date"], now: 1000 });

test("A film's time is split into sources, link and picture", () => {
  PlayTimer.playPressed();
  mock.timers.tick(2000);
  PlayTimer.sourceChosen();
  mock.timers.tick(500);
  PlayTimer.playerOpening();
  mock.timers.tick(1500);
  assert.equal(
    PlayTimer.firstPicture(),
    "Play took 4.0 s: sources 2.0 s, link 0.5 s, picture 1.5 s"
  );
  assert.equal(PlayTimer.firstPicture(), "");
});

test("Leaving the sources without playing one forgets the press, and a channel starts at the player", () => {
  PlayTimer.playPressed();
  PlayTimer.sourcesClosed();
  mock.timers.tick(9000);
  PlayTimer.playerOpening();
  mock.timers.tick(1000);
  assert.match(PlayTimer.firstPicture(), /took 1\.0 s/);
});
