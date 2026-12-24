// On Home: which reminded shows have an episode out, and the gold dot on the Calendar's menu icon when something airs
// today (Android: ui/screens/calendar/CalendarReminderHost.kt). Both read what the Calendar already knows.
import { CalendarReminders } from "../../data/local/calendarRemindersStore.js";
import { CalendarRepository } from "../../data/repository/calendarRepository.js";

export const showCalendarNews = (on) =>
  document.documentElement.classList.toggle("has-calendar-news", on);

/** The shows to say something about, each once. */
export function checkCalendar() {
  const { series } = CalendarRepository.getCachedSnapshot();
  showCalendarNews(CalendarReminders.hasNews(series));
  return CalendarReminders.takeDue(series);
}
