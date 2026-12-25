// The TV guide, start-from-the-beginning and reminders, with the Android app's rules (core/live/LiveGuide.kt).
//
// Programmes come from the IPTV add-on: /guide/<stream>.json, or its older /debug/epg/<stream>/12. They're kept in
// memory for ten minutes. Reminders are kept per profile on this TV.
import { LocalStore } from "../storage/localStore.js";
import { ProfileManager } from "../profile/profileManager.js";
import { LiveContent } from "./liveContent.js";

const CACHE_MS = 10 * 60_000;
const REQUEST_MS = 8_000;
const AT_ONCE = 4;
const RESTART_MIN_SEC = 3 * 60;
const REMINDER_LATE_SEC = 600;
const REMINDER_EARLY_SEC = 15;

const cache = new Map();
const loading = new Set();
const queue = [];
const listeners = new Set();
let running = 0;

export const nowSeconds = () => Math.floor(Date.now() / 1000);
export const isOnAt = (programme, at) => programme.start <= at && programme.end > at;
const changed = () => listeners.forEach((listener) => listener());
const remindersKey = () => `mosaicLiveReminders_p${ProfileManager.getActiveProfileId() || "1"}`;
const streamId = (channelId) => /^xtl:(?:.*:)?(\d+)$/.exec(String(channelId))?.[1] || "";

function bases(channel) {
  const urls = [channel.addonBaseUrl, ...LiveContent.addonBaseUrls()]
    .map((url) =>
      String(url || "")
        .trim()
        .replace(/\/manifest\.json$/, "")
        .replace(/\/+$/, "")
    )
    .filter((url) => /^https?:/i.test(url));
  return [...new Set(urls)];
}

export function parseGuide(body) {
  const list = Array.isArray(body) ? body : body?.programmes;
  if (!Array.isArray(list)) return null;
  const programmes = list
    .map((item) => ({
      title: String(item?.title || "").trim(),
      description: String(item?.desc || "").trim(),
      start: Number(item?.ts) || Number(item?.start) || 0,
      end: Number(item?.te) || Number(item?.end) || 0
    }))
    .filter(({ title, start, end }) => title && start > 0 && end > start)
    .sort((a, b) => a.start - b.start);
  return { programmes, archiveDays: Number(body.archiveDays) || 0 };
}

async function request(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response.ok ? parseGuide(await response.json()) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGuide(channel) {
  const id = streamId(channel.id);
  if (!id) return { programmes: [], archiveDays: 0 };
  for (const base of bases(channel)) {
    const guide =
      (await request(`${base}/guide/${id}.json`)) || (await request(`${base}/debug/epg/${id}/12`));
    if (guide) return guide;
  }
  return null;
}

function runQueue() {
  while (running < AT_ONCE && queue.length) {
    const channel = queue.shift();
    running += 1;
    fetchGuide(channel)
      .then((guide) => {
        if (!guide) return;
        cache.set(channel.id, { ...guide, at: Date.now() });
        changed();
      })
      .finally(() => {
        running -= 1;
        loading.delete(channel.id);
        runQueue();
      });
  }
}

export const LiveGuide = {
  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Loads the guide for the channels on screen. Ones still waiting from an earlier screen are dropped. */
  load(channels) {
    queue.splice(0).forEach(({ id }) => loading.delete(id));
    channels.forEach((channel) => {
      const known = cache.get(channel.id);
      if (loading.has(channel.id) || (known && Date.now() - known.at < CACHE_MS)) return;
      loading.add(channel.id);
      queue.push(channel);
    });
    runQueue();
  },

  upcoming(channelId, now = nowSeconds()) {
    return (cache.get(channelId)?.programmes || []).filter(({ end }) => end > now);
  },

  nowAndNext(channelId, now = nowSeconds()) {
    const list = this.upcoming(channelId, now);
    return {
      now: list.find((programme) => isOnAt(programme, now)) || null,
      next: list.find(({ start }) => start > now) || null
    };
  },

  /** What's on now, if the provider records this channel and it began a few minutes ago or more. */
  restartable(channelId, now = nowSeconds()) {
    if (!(cache.get(channelId)?.archiveDays > 0)) return null;
    const current = this.nowAndNext(channelId, now).now;
    return current && now - current.start >= RESTART_MIN_SEC ? current : null;
  },

  /** The add-on turns this into the provider's recording link, so the login stays with the add-on. */
  restartUrl(channel, programme) {
    const id = streamId(channel.id);
    const [base] = bases(channel);
    if (!id || !base) return "";
    const minutes = Math.max(1, Math.ceil((programme.end - programme.start) / 60));
    return `${base}/restart/${id}/${programme.start}/${minutes}.ts`;
  },

  reminders() {
    const list = LocalStore.get(remindersKey(), null);
    return Array.isArray(list) ? list : [];
  },

  hasReminder(channelId, programme) {
    return this.reminders().some(
      ({ channel, start }) => channel.id === channelId && start === programme.start
    );
  },

  /** Sets or clears a reminder; true when one is set now. */
  toggleReminder(channel, programme) {
    const exists = this.hasReminder(channel.id, programme);
    const list = this.reminders();
    LocalStore.set(
      remindersKey(),
      exists
        ? list.filter((item) => item.channel.id !== channel.id || item.start !== programme.start)
        : [...list, { channel, title: programme.title, start: programme.start }]
    );
    changed();
    return !exists;
  },

  /** Takes the reminder whose programme has just started, and drops ones that are too old. */
  takeDue(now = nowSeconds()) {
    const list = this.reminders();
    const current = list.filter(({ start }) => start > now - REMINDER_LATE_SEC);
    const due = current.find(({ start }) => start <= now + REMINDER_EARLY_SEC) || null;
    const keep = current.filter((item) => item !== due);
    if (keep.length !== list.length) LocalStore.set(remindersKey(), keep);
    return due;
  }
};
