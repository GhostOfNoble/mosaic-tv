import assert from "node:assert/strict";
import test from "node:test";

const saved = new Map();
globalThis.localStorage = {
  getItem: (key) => (saved.has(key) ? saved.get(key) : null),
  setItem: (key, value) => saved.set(key, String(value)),
  removeItem: (key) => saved.delete(key),
  clear: () => saved.clear()
};

const { buildCategories, joinSections, liveRows, splitRowName } =
  await import("./liveCategories.js");
const { LiveChannels, liveDisplayName } = await import("./liveChannels.js");
const { LiveGuide, nowSeconds, parseGuide } = await import("./liveGuide.js");

const row = (id, name) => ({
  addon: { baseUrl: "https://iptv.example.test" },
  catalog: { id, name }
});
const channel = (id) => ({ id, type: "tv", name: id, addonBaseUrl: "https://iptv.example.test" });

test("rows named Category › Group become categories with parts, in the add-on's order", () => {
  assert.deepEqual(splitRowName("Sports › Sky"), { category: "Sports", group: "Sky" });
  assert.deepEqual(splitRowName("4K Sports"), { category: "4K Sports", group: null });
  const groups = buildCategories([
    row("ppv", "Events & PPV"),
    row("sky", "Sports › Sky"),
    row("fb_today", "Today"),
    row("fb", "Football"),
    row("tnt", "Sports › TNT"),
    row("kids", "Kids")
  ]);
  assert.deepEqual(
    groups.map(({ name, key }) => [name, key]),
    [
      ["Sports", "category|Sports"],
      ["Kids", "https://iptv.example.test|kids"],
      ["Events & PPV", "https://iptv.example.test|ppv"]
    ]
  );
  assert.deepEqual(
    groups[0].sections.map(({ title }) => title),
    ["Sky", "TNT"]
  );
});

test("only the IPTV add-ons' channel rows are used", () => {
  const catalog = (id, apiType, extra = []) => ({ id, apiType, extra });
  const rows = liveRows([
    {
      id: "com.nabil.iptv",
      catalogs: [
        catalog("a", "tv", [{ name: "skip" }]),
        catalog("b", "movie"),
        catalog("c", "tv", [{ name: "search", isRequired: true }])
      ]
    },
    { id: "org.other", catalogs: [catalog("d", "tv")] }
  ]);
  assert.deepEqual(
    rows.map((item) => item.catalog.id),
    ["a"]
  );
});

test("a category lists each channel once, with headings only when it has several parts", () => {
  const parts = [
    { title: "A", channels: [channel("1"), channel("2")] },
    { title: "Empty", channels: [] },
    { title: "B", channels: [channel("2"), channel("3")] }
  ];
  const joined = joinSections(parts);
  assert.deepEqual(
    joined.channels.map(({ id }) => id),
    ["1", "2", "3"]
  );
  assert.deepEqual(joined.headings, [
    { index: 0, title: "A" },
    { index: 2, title: "B" }
  ]);
  assert.deepEqual(joinSections(parts.slice(0, 2)).headings, []);
});

test("channels remember the last ten played, the one before, and favourites", () => {
  for (let index = 1; index <= 12; index += 1) LiveChannels.onStarted(channel(`c${index}`));
  LiveChannels.onStarted(channel("c5"));
  assert.equal(LiveChannels.last().id, "c5");
  assert.equal(LiveChannels.previous().id, "c12");
  assert.equal(LiveChannels.recent().length, 10);
  assert.equal(LiveChannels.toggleFavourite(channel("c1")), true);
  assert.equal(LiveChannels.isFavourite("c1"), true);
  assert.equal(LiveChannels.toggleFavourite(channel("c1")), false);
  LiveChannels.countWatched(channel("c2"));
  assert.deepEqual(LiveChannels.mostWatched(), []);
  LiveChannels.countWatched(channel("c2"));
  assert.equal(LiveChannels.mostWatched()[0].id, "c2");
});

test("the add-on's lead-in is left off a channel's name", () => {
  assert.equal(liveDisplayName("🔴 LIVE · Sky Sports"), "Sky Sports");
  assert.equal(liveDisplayName("On now · LIVE · BBC One"), "BBC One");
  assert.equal(liveDisplayName("Liverpool TV"), "Liverpool TV");
});

test("both guide formats are read, and broken programmes left out", () => {
  const guide = parseGuide({
    archiveDays: 3,
    programmes: [
      { title: "Later", ts: "200", te: "300" },
      { title: "Now", start: 100, end: 200 },
      { title: "", ts: "1", te: "2" },
      { title: "Backwards", ts: "9", te: "3" }
    ]
  });
  assert.equal(guide.archiveDays, 3);
  assert.deepEqual(
    guide.programmes.map(({ title }) => title),
    ["Now", "Later"]
  );
  assert.equal(parseGuide([{ title: "A", ts: 1, te: 2 }]).programmes.length, 1);
  assert.equal(parseGuide({ error: "no" }), null);
});

test("a recorded programme can start from its beginning, through the add-on", async () => {
  const now = nowSeconds();
  globalThis.fetch = async (url) => ({
    ok: String(url).endsWith("/guide/42.json"),
    json: async () => ({
      archiveDays: 2,
      programmes: [{ title: "On", ts: now - 600, te: now + 1230 }]
    })
  });
  const item = channel("xtl:a:42");
  await new Promise((resolve) => {
    LiveGuide.onChange(resolve);
    LiveGuide.load([item]);
  });
  const programme = LiveGuide.restartable(item.id);
  assert.equal(programme.title, "On");
  assert.equal(
    LiveGuide.restartUrl(item, programme),
    `https://iptv.example.test/restart/42/${now - 600}/31.ts`
  );
});

test("a reminder comes due once, and one missed by ten minutes is dropped", () => {
  const programme = (start) => ({ title: "Match", start, end: start + 60 });
  assert.equal(LiveGuide.toggleReminder(channel("a"), programme(1000)), true);
  assert.equal(LiveGuide.toggleReminder(channel("b"), programme(5000)), true);
  assert.equal(LiveGuide.takeDue(900), null);
  assert.equal(LiveGuide.takeDue(990).channel.id, "a");
  assert.equal(LiveGuide.takeDue(990), null);
  assert.equal(LiveGuide.takeDue(9000), null);
  assert.deepEqual(LiveGuide.reminders(), []);
});
