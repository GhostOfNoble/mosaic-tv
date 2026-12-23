import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { patchDemuxer } from "../../scripts/patch-vega-mediabunny.mjs";
import { readMatroskaCues } from "../compat/matroskaCues.js";

const el = (id, data) => [...id, 0x40 | (data.length >> 8), data.length & 255, ...data];
const u = (value) => [(value >> 16) & 255, (value >> 8) & 255, value & 255];
const point = (time, ...tracks) =>
  el(
    [0xbb],
    [
      ...el([0xb3], u(time)),
      ...tracks.flatMap(([track, at]) =>
        el([0xb7], [...el([0xf7], [track]), ...el([0xf1], u(at)), ...el([0xf0], [1])])
      )
    ]
  );
const slice = (body, before = 7) => {
  const bytes = new Uint8Array([...Array(before).fill(0xff), ...body, 0xbb, 0xff]);
  return { bytes, offset: 1000, bufferPos: before, end: 1000 + before + body.length };
};
const segment = (tracks) => ({ tracks, cuePoints: [], dataStartPos: 50 });
const video = { id: 1, info: { type: "video" } };
const subtitle = { id: 3, info: { type: "subtitle" } };

test("keeps the entries seeking needs and leaves out subtitles and dropped tracks", async () => {
  const target = segment([video, subtitle]);
  await readMatroskaCues(
    target,
    slice([
      ...point(0, [1, 10], [3, 12]),
      ...el([0xec], [0]),
      ...point(2000, [9, 5]),
      ...point(4000, [1, 90000])
    ])
  );
  assert.deepEqual(target.cuePoints, [
    { time: 0, trackId: 1, clusterPosition: 60 },
    { time: 4000, trackId: 1, clusterPosition: 90050 }
  ]);
});

test("keeps everything when the index comes before the track list", async () => {
  const target = segment([]);
  await readMatroskaCues(target, slice(point(5, [3, 7])));
  assert.equal(target.cuePoints.length, 1);
});

test("a cut-off index ends quietly with what was read", async () => {
  const target = segment([video]);
  const body = [...point(1, [1, 1]), ...point(2, [1, 2])];
  await readMatroskaCues(target, slice(body.slice(0, -4)));
  assert.equal(target.cuePoints.length, 1);
});

test("a long index lets the interface run while it is read", async () => {
  const target = segment([video]);
  let turns = 0;
  const timer = setInterval(() => (turns += 1), 0);
  await readMatroskaCues(
    target,
    slice(Array.from({ length: 9000 }, (_, i) => point(i, [1, i])).flat())
  );
  clearInterval(timer);
  assert.equal(target.cuePoints.length, 9000);
  assert.ok(turns > 5);
});

test("the patch fits the installed mediabunny, and only its index reads", () => {
  for (const file of ["bundles/mediabunny.cjs", "modules/src/matroska/matroska-demuxer.js"]) {
    const path = new URL(`../node_modules/mediabunny/dist/${file}`, import.meta.url);
    const patched = patchDemuxer(readFileSync(path, "utf8"));
    assert.equal(patched.split("await readMatroskaCues(").length - 1, 2);
    assert.equal(patchDemuxer(patched), patched);
  }
  assert.throws(() => patchDemuxer("class Other {}"), /mediabunny changed/);
});
