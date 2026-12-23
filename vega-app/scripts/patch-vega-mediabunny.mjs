// Opening a Matroska film reads its seek index ("Cues"). mediabunny builds several objects for every entry and
// does it all in one go. Films with many subtitle tracks have tens of thousands of entries, which holds up the
// Fire TV Stick's interface for long enough that Vega closes the app. This puts a small reader in its place that
// keeps only the entries seeking needs and lets the interface run in between.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const vega = join(dirname(fileURLToPath(import.meta.url)), "..", "vega");
const reader = readFileSync(join(vega, "compat", "matroskaCues.js"), "utf8").replace(
  /^export /gm,
  ""
);
const MARK = "/* Mosaic: quick Matroska index */";
const CUES = 0x1c53bb6b;

export function patchDemuxer(source) {
  if (source.includes(MARK)) return source;
  const start = source.indexOf("async readSegment(");
  const end = source.indexOf("async readCluster(", start);
  if (start < 0 || end < 0)
    throw new Error("mediabunny changed: its Matroska reader was not found");
  let calls = 0;
  const segment = source
    .slice(start, end)
    .replace(/this\.readContiguousElements\((\w+)\);/g, (_, slice) => {
      calls += 1;
      if (calls !== 1 && calls !== 4) return `this.readContiguousElements(${slice});`;
      return `if (id === ${CUES}) await readMatroskaCues(this.currentSegment, ${slice}); else this.readContiguousElements(${slice});`;
    });
  // In order: metadata found on the way, tags and attachments, nested seek heads, metadata found by seek head.
  // Only the first and last can be the index.
  if (calls !== 4) throw new Error(`mediabunny changed: expected 4 index reads, found ${calls}`);
  // Fonts, covers and tags are never used here, and can be tens of megabytes to download and decode.
  const extras = /else if \(id === [^|)]*\|\| id === [^)]*\) \{/g;
  if (segment.match(extras)?.length !== 1)
    throw new Error("mediabunny changed: its tags and attachments step was not found");
  const trimmed = segment.replace(extras, "else if (false) {");
  return `${source.slice(0, start)}${trimmed}${source.slice(end)}\n${MARK}\n${reader}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const file of ["bundles/mediabunny.cjs", "modules/src/matroska/matroska-demuxer.js"]) {
    const path = join(vega, "node_modules/mediabunny/dist", file);
    writeFileSync(path, patchDemuxer(readFileSync(path, "utf8")));
  }
  console.log("mediabunny: quick Matroska index in place");
}
