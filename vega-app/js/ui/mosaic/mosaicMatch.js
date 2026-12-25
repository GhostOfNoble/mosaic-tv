// A match as Mosaic draws it: its tile, and the panel beside the tiles (Android: ui/screens/collection/LiveMatch.kt).
import { LiveMatch } from "../../core/live/liveMatch.js";
import { element, icon, image } from "./mosaicPosters.js";

const isLong = (teams) => teams.some((team) => team.length > 15);

function badgeText(match) {
  const score = match.score ? `  ${match.score}` : "";
  if (match.live) return `LIVE${score}`;
  if (match.finished) return `FT${score}`;
  if (!match.kickoff) return "";
  return `${LiveMatch.dayLabel(match.kickoff)} · ${LiveMatch.timeLabel(match.kickoff)}`;
}

/** When it is, the competition, and the two clubs. */
export function drawMatchTile(node, match) {
  const { base, accent } = LiveMatch.colours(match.competition);
  const tile = element("mosaic-match", node);
  tile.style.background = `linear-gradient(${base}, #05060a)`;
  const text = badgeText(match);
  if (text) element(`mosaic-match-when${match.live ? " is-live" : ""}`, tile, text);
  const badge = element("mosaic-match-badge", tile);
  if (match.competitionLogo) image(match.competitionLogo, element("mosaic-match-logo", badge));
  else element("mosaic-match-line", badge).style.background = accent;
  match.teams.forEach((team, index) => {
    if (index) element("mosaic-match-versus", tile, "v");
    element(`mosaic-match-team${isLong(match.teams) ? " is-long" : ""}`, tile, team);
  });
}

function drawTeam(parent, name, crest, long) {
  const side = element("mosaic-match-side", parent);
  const badge = element("mosaic-match-crest", side);
  const initials = name
    .split(" ")
    .map((word) => word[0])
    .slice(0, 2)
    .join("");
  if (crest) image(crest, badge).addEventListener("error", () => badge.append(initials));
  else badge.textContent = initials;
  element(`mosaic-match-team${long ? " is-long" : ""}`, side, name);
}

function drawState(panel, match) {
  if (match.live) {
    element("mosaic-match-on", panel, ["LIVE", match.minute].filter(Boolean).join("  "));
    if (match.score) element("mosaic-match-score", panel, match.score);
  } else if (match.finished) {
    element("mosaic-match-note", panel, "Full time");
    if (match.score) element("mosaic-match-score", panel, match.score);
  } else if (match.kickoff) {
    element("mosaic-match-note", panel, LiveMatch.dayLabel(match.kickoff));
    element("mosaic-match-score", panel, LiveMatch.timeLabel(match.kickoff));
    element("mosaic-match-small", panel, "Kick-off, UK time");
  }
}

/** Competition, clubs, the score or kick-off, the stadium, and what OK does. */
export function drawMatchPanel(parent, match, reminderSet) {
  parent.innerHTML = "";
  const { base, accent } = LiveMatch.colours(match.competition);
  const panel = element("mosaic-match-panel", parent);
  panel.style.backgroundImage = `linear-gradient(${base}eb, rgba(0, 0, 0, 0.3))`;
  if (match.competitionLogo) image(match.competitionLogo, element("mosaic-match-logo", panel));
  if (match.competition) {
    element("mosaic-match-competition", panel, match.competition).style.color = accent;
  }
  const teams = element("mosaic-match-teams", panel);
  const long = isLong(match.teams);
  match.teams.forEach((team, index) => {
    if (index) element("mosaic-match-versus", teams, "v");
    drawTeam(teams, team, index ? match.awayCrest : match.homeCrest, long);
  });
  drawState(panel, match);
  if (match.venue) {
    const venue = element("mosaic-match-venue", panel);
    icon("stadium", venue, "mosaic-match-icon");
    element("", venue, match.venue);
  }
  if (match.finished) return;
  const hint = element("mosaic-match-hint", panel);
  hint.classList.toggle("is-live", match.live);
  hint.classList.toggle("is-set", !match.live && reminderSet);
  const [symbol, text] = match.live
    ? ["play_arrow", "OK  Watch now"]
    : reminderSet
      ? ["notifications_active", "Reminder set"]
      : ["notifications_none", "OK  Remind me"];
  icon(symbol, hint, "mosaic-match-icon");
  element("", hint, text);
}
