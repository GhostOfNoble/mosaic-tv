// Says once, on Home, that something with a "Remind me" is out now (Android: ReleaseReminderHost.kt).
import { ProfileManager } from "../../core/profile/profileManager.js";
import { ReleaseReminders } from "../../data/local/releaseRemindersStore.js";
import { Router } from "../navigation/router.js";
import { checkCalendar } from "./mosaicCalendarReminders.js";
import { element } from "./mosaicPosters.js";

const CHECK_MS = 3_000;
const SHOWN_MS = 7_000;

export function reminderText({ title, season, episode }) {
  const name = episode ? `${title} · S${season} E${episode}` : title;
  return `${name} is out. You asked to be reminded.`;
}

function showNext(waiting) {
  if (!waiting.length) return;
  const card = element("mosaic-notice", document.body);
  element("mosaic-reminder-now", card, "Now available");
  element("mosaic-notice-text", card, reminderText(waiting[0]));
  setTimeout(() => {
    card.remove();
    showNext(waiting.slice(1));
  }, SHOWN_MS);
}

export function startReleaseReminders() {
  let checked = "";
  setInterval(() => {
    const profile = String(ProfileManager.getActiveProfileId() || "");
    if (Router.getCurrent() !== "home" || checked === profile) return;
    checked = profile;
    showNext([...ReleaseReminders.takeDue(), ...checkCalendar()]);
  }, CHECK_MS);
}
