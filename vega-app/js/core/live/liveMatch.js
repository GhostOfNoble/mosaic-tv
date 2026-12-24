// A football match from the IPTV add-on, read from its catalog item (Android: ui/screens/collection/LiveMatch.kt):
//  - name: "Coventry City vs Ipswich Town · 20:00", with the score in front while it's on
//  - description: "Premier League · Coventry Building Society Arena"
//  - released: kick-off; status: "LIVE 63' · 1–0", "FT · 2–1", or nothing before kick-off
import { LiveContent } from "./liveContent.js";

const UK = "Europe/London";
const VERSUS = /\s(vs?\.?|v)\s/i;
const OLD_KICKOFF = /kick-off\s+(\d{1,2}):(\d{2})/i;
const MATCH_LENGTH = 2 * 3600;

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK,
  hour: "2-digit",
  minute: "2-digit"
});
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK,
  weekday: "short",
  day: "numeric",
  month: "short"
});

const SHORT_NAMES = {
  "manchester united": "Man United",
  "manchester city": "Man City",
  "newcastle united": "Newcastle",
  "tottenham hotspur": "Spurs",
  tottenham: "Spurs",
  "wolverhampton wanderers": "Wolves",
  "brighton & hove albion": "Brighton",
  "brighton and hove albion": "Brighton",
  "brighton hove albion": "Brighton",
  "west ham united": "West Ham",
  "nottingham forest": "Nott'm Forest",
  "sheffield wednesday": "Sheff Wed",
  "sheffield united": "Sheff Utd",
  "west bromwich albion": "West Brom",
  "queens park rangers": "QPR",
  "leeds united": "Leeds",
  "leicester city": "Leicester",
  "afc bournemouth": "Bournemouth",
  "paris saint-germain": "PSG",
  "paris saint germain": "PSG",
  "bayern munich": "Bayern",
  "fc bayern münchen": "Bayern",
  "borussia dortmund": "Dortmund",
  "bayer leverkusen": "Leverkusen",
  "atlético madrid": "Atlético",
  "atletico madrid": "Atlético",
  internazionale: "Inter",
  "inter milan": "Inter",
  "ac milan": "Milan",
  "real sociedad": "Sociedad",
  "athletic club": "Athletic",
  "wycombe wanderers": "Wycombe",
  "huddersfield town": "Huddersfield",
  "milton keynes dons": "MK Dons",
  "coventry city": "Coventry",
  "ipswich town": "Ipswich",
  "norwich city": "Norwich",
  "stoke city": "Stoke",
  "hull city": "Hull",
  "swansea city": "Swansea",
  "cardiff city": "Cardiff",
  "luton town": "Luton",
  "derby county": "Derby",
  "blackburn rovers": "Blackburn",
  "preston north end": "Preston"
};

/** Each competition's own colours; anything not listed gets a night-pitch green. */
const COLOURS = [
  [/champions league/i, "#0a1a4f", "#c9d3e6"],
  [/europa conference|conference league/i, "#0b3d1e", "#00be14"],
  [/europa league/i, "#2a1400", "#ff6900"],
  [/premier league|^epl$|english premier/i, "#37003c", "#00ff85"],
  [/fa cup/i, "#0b1f4b", "#e4002b"],
  [/carabao|league cup|efl cup/i, "#00281a", "#00a651"],
  [/championship|league one|league two|efl/i, "#15204a", "#00b2a9"],
  [/la ?liga/i, "#2b0b10", "#ff4b44"],
  [/serie a/i, "#06204a", "#1e8fff"],
  [/bundesliga/i, "#2a0306", "#d20515"],
  [/ligue 1/i, "#091c3e", "#dae025"],
  [/world cup|nations league|euro(pean)? championship|qualif|friendl/i, "#101b33", "#d4af37"]
];

/** Seconds since 1970 for a UK clock time today, summer time included. */
function ukToday(hours, minutes, now) {
  const guess = new Date(now);
  guess.setUTCHours(hours, minutes, 0, 0);
  const [shownHours, shownMinutes] = timeFormat.format(guess).split(":").map(Number);
  const ahead = (shownHours * 60 + shownMinutes - hours * 60 - minutes + 1440) % 1440;
  return Math.floor(guess.getTime() / 1000) - ahead * 60;
}

function crests(poster) {
  if (!String(poster).includes("poster.svg?")) return [];
  try {
    const query = new URL(poster).searchParams;
    return ["h", "a"].map((key) => {
      const url = query.get(key) || "";
      return url.startsWith("https://") ? url : "";
    });
  } catch (_) {
    return [];
  }
}

export const LiveMatch = {
  /** The match an item is, or null for a channel or anything else. */
  of(item, now = Date.now()) {
    if (!item || !LiveContent.isLive(item.id, item.type, item.addonBaseUrl)) return null;
    const name = String(item.name || "");
    if (!String(item.poster || "").includes("poster.svg?") && !VERSUS.test(name)) return null;
    const parts = String(item.description || "")
      .split(" · ")
      .map((part) => part.trim())
      .filter(Boolean);
    const old = parts.map((part) => OLD_KICKOFF.exec(part)).find(Boolean);
    const released = Date.parse(item.released || "");
    let kickoff = null;
    if (Number.isFinite(released)) kickoff = Math.floor(released / 1000);
    else if (old) kickoff = ukToday(Number(old[1]), Number(old[2]), now);
    const status = String(item.status || "").trim();
    const live = /^live/i.test(status) || /^(live|\ud83d\udd34)/i.test(name);
    const [first = "", score = ""] = status.split("·").map((part) => part.trim());
    const teamsPart = name
      .split(" · ")
      .map((part) => part.trim())
      .find((part) => VERSUS.test(part));
    const title = teamsPart || name.replace(/^LIVE · /, "").replace(/\s*·\s*\d{1,2}:\d{2}\s*$/, "");
    const [homeCrest = "", awayCrest = ""] = crests(item.poster);
    return {
      title: title.trim(),
      teams: title
        .split(/\s+(?:vs?\.?|v)\s+/i)
        .map((team) => this.shortName(team.trim()))
        .slice(0, 2),
      competition: parts[0] || "",
      venue: old ? "" : parts[1] || "",
      kickoff,
      live,
      score,
      minute: live ? first.replace(/^live/i, "").trim() : "",
      finished: /^ft/i.test(status),
      competitionLogo: String(item.logo || "").trim(),
      homeCrest,
      awayCrest
    };
  },

  /** What a reminder holds: kick-off, for two hours. */
  programme({ title, kickoff }) {
    return kickoff ? { title, start: kickoff, end: kickoff + MATCH_LENGTH } : null;
  },

  /** The short name a club goes by on TV, or the name as given. */
  shortName(team) {
    const clean = team.replace(/\s+(FC|AFC|CF)$/i, "").trim();
    return SHORT_NAMES[clean.toLowerCase()] || clean;
  },

  colours(competition) {
    const found = COLOURS.find(([pattern]) => pattern.test(competition));
    return found ? { base: found[1], accent: found[2] } : { base: "#123b2a", accent: "#3ddc84" };
  },

  dayLabel(seconds, now = Date.now()) {
    const day = dayFormat.format(seconds * 1000);
    if (day === dayFormat.format(now)) return "Today";
    if (day === dayFormat.format(now + 86_400_000)) return "Tomorrow";
    return day.replace(",", "");
  },

  timeLabel: (seconds) => timeFormat.format(seconds * 1000)
};
