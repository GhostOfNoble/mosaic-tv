package com.nuvio.tv.core.live

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/** Noble fork: one programme in the TV guide. Times are epoch seconds. */
data class Programme(val title: String, val description: String, val start: Long, val end: Long) {
    fun isOnAt(nowSec: Long) = start <= nowSec && end > nowSec
}

/** Noble fork: a programme the user asked to be switched to when it starts. */
data class LiveReminder(val channel: LiveChannel, val title: String, val start: Long) {
    fun toJson(): String = JSONObject().put("ch", channel.toJson()).put("title", title).put("start", start).toString()

    companion object {
        fun fromJson(json: String): LiveReminder? = runCatching {
            val o = JSONObject(json)
            LiveReminder(LiveChannel.fromJson(o.getString("ch")) ?: return null, o.optString("title"), o.getLong("start"))
        }.getOrNull()
    }
}

/**
 * Noble fork: the TV guide. Programmes come from Nabil's IPTV addon, which already reads the provider's guide:
 * `<addon>/guide/<streamId>.json` once the addon has that route, otherwise its private `<addon>/debug/epg/<streamId>/12`.
 * Kept in memory for ten minutes; nothing is sent anywhere else.
 *
 * Reminders: OK on a programme that hasn't started yet sets one; when it starts the app switches to that channel.
 * Kept per profile on this TV.
 */
object LiveGuide {
    private const val CACHE_MS = 10 * 60_000L
    /** Start from the beginning is offered once a programme has been on this long. */
    private const val RESTART_MIN_SEC = 3 * 60L
    private const val PREFS = "noble_live_guide"
    private const val KEY_REMINDERS = "reminders"

    private val cache = ConcurrentHashMap<String, Pair<Long, List<Programme>>>()
    /** Noble fork: days the provider keeps a recording of each channel (catch-up). 0 or missing: none. */
    private val restartDays = ConcurrentHashMap<String, Int>()
    private val inFlight = ConcurrentHashMap.newKeySet<String>()
    /** Noble fork: at most four guide requests at once, so a slow box (the Fire Stick) isn't swamped. */
    private val gate = kotlinx.coroutines.sync.Semaphore(4)
    private val _updates = MutableStateFlow(0)
    /** Bumps when programmes or reminders change, so the overlays redraw. */
    val updates: StateFlow<Int> = _updates

    @Volatile private var prefs: android.content.SharedPreferences? = null

    fun init(context: Context) {
        prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    }

    fun nowSec(): Long = System.currentTimeMillis() / 1000

    /** What's known for [channelId], from now on (the one on now first). */
    fun upcoming(channelId: String): List<Programme> {
        val now = nowSec()
        return cache[channelId]?.second.orEmpty().filter { it.end > now }
    }

    fun nowAndNext(channelId: String): Pair<Programme?, Programme?> {
        val list = upcoming(channelId)
        val now = nowSec()
        val cur = list.firstOrNull { it.isOnAt(now) }
        val next = list.firstOrNull { it.start > now }
        return cur to next
    }

    /** For the layout previews (tests): programmes for a channel, as if just loaded. */
    fun seedForPreview(channelId: String, programmes: List<Programme>) {
        cache[channelId] = System.currentTimeMillis() to programmes
        _updates.value++
    }

    /**
     * Noble fork: start from the beginning. The programme on now, if the provider keeps a recording of [channelId]
     * (the addon's guide says how many days) and it started a few minutes ago or more; otherwise null.
     */
    fun restartable(channelId: String): Programme? {
        if ((restartDays[channelId] ?: 0) <= 0) return null
        val now = nowSec()
        val cur = cache[channelId]?.second.orEmpty().firstOrNull { it.isOnAt(now) } ?: return null
        return cur.takeIf { now - it.start >= RESTART_MIN_SEC }
    }

    /** Noble fork (25 Dec rewind): whether the provider keeps recordings of [channelId] (the addon's guide says). */
    fun keepsRecordings(channelId: String): Boolean = (restartDays[channelId] ?: 0) > 0

    /**
     * The addon's link to the recording of [programme] on [channel], from its start: `<addon>/restart/<streamId>/
     * <start epoch s>/<minutes>.ts`. The addon turns it into the provider's catch-up link, so the login stays there.
     */
    fun restartUrl(channel: LiveChannel, programme: Programme): String? {
        val sid = streamIdOf(channel.id) ?: return null
        val base = (listOfNotNull(channel.addonBaseUrl) + LiveContent.liveAddonBaseUrls)
            .map { it.trim().removeSuffix("/manifest.json").trimEnd('/') }
            .firstOrNull { it.startsWith("http") } ?: return null
        val minutes = ((programme.end - programme.start + 59) / 60).coerceAtLeast(1)
        return "$base/restart/$sid/${programme.start}/$minutes.ts"
    }

    /** As [restartUrl], from [fromSec] (epoch seconds) part way through, to [toSec]. */
    fun restartUrlAt(channel: LiveChannel, fromSec: Long, toSec: Long): String? {
        val sid = streamIdOf(channel.id) ?: return null
        val base = (listOfNotNull(channel.addonBaseUrl) + LiveContent.liveAddonBaseUrls)
            .map { it.trim().removeSuffix("/manifest.json").trimEnd('/') }
            .firstOrNull { it.startsWith("http") } ?: return null
        val minutes = ((toSec - fromSec + 59) / 60).coerceAtLeast(1)
        return "$base/restart/$sid/$fromSec/$minutes.ts"
    }

    /** For the layout previews (tests): mark a channel as kept by the provider for [days]. */
    fun seedRestartForPreview(channelId: String, days: Int) {
        restartDays[channelId] = days
        _updates.value++
    }

    /** Loads [channel]'s programmes unless fresh ones are already in memory. */
    suspend fun load(channel: LiveChannel) {
        val id = channel.id
        val cached = cache[id]
        if (cached != null && System.currentTimeMillis() - cached.first < CACHE_MS) return
        if (!inFlight.add(id)) return
        try {
            val loaded = gate.withPermit { withContext(Dispatchers.IO) { fetch(channel) } }
            if (loaded != null) {
                val (list, days) = loaded
                if (days > 0) restartDays[id] = days else restartDays.remove(id)
                cache[id] = System.currentTimeMillis() to list
                _updates.value++
            }
        } finally {
            inFlight.remove(id)
        }
    }

    private fun streamIdOf(channelId: String): String? =
        channelId.takeIf { it.startsWith("xtl:") }?.substringAfterLast(':')?.takeIf { it.all(Char::isDigit) }

    private fun fetch(channel: LiveChannel): Pair<List<Programme>, Int>? {
        val sid = streamIdOf(channel.id) ?: return emptyList<Programme>() to 0
        val bases = (listOfNotNull(channel.addonBaseUrl) + LiveContent.liveAddonBaseUrls)
            .map { it.trim().removeSuffix("/manifest.json").trimEnd('/') }
            .filter { it.startsWith("http") }
            .distinct()
        for (base in bases) {
            get("$base/guide/$sid.json")?.let { body -> parse(body)?.let { return it } }
            get("$base/debug/epg/$sid/12")?.let { body -> parse(body)?.let { return it } }
        }
        return null
    }

    private fun get(url: String): String? = runCatching {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 6_000
        conn.readTimeout = 8_000
        try {
            if (conn.responseCode != 200) null else conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    /** The programmes, and the days the provider keeps a recording (the guide route's `archiveDays`, 0 if none). */
    private fun parse(body: String): Pair<List<Programme>, Int>? = runCatching {
        val trimmed = body.trim()
        var days = 0
        val arr = when {
            trimmed.startsWith("[") -> JSONArray(trimmed)
            trimmed.startsWith("{") -> JSONObject(trimmed).let { o ->
                days = o.optInt("archiveDays", 0)
                o.optJSONArray("programmes") ?: return null
            }
            else -> return null
        }
        (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val title = o.optString("title").trim()
            val start = o.optString("ts").toLongOrNull() ?: o.optLong("start", 0L)
            val end = o.optString("te").toLongOrNull() ?: o.optLong("end", 0L)
            if (title.isBlank() || start <= 0L || end <= start) null
            else Programme(title, o.optString("desc").trim(), start, end)
        }.sortedBy { it.start } to days
    }.getOrNull()

    // ── Reminders ────────────────────────────────────────────────────────────────────────────

    private fun key(): String = "${KEY_REMINDERS}_p${com.nuvio.tv.core.mum.SimpleMode.activeProfileId}"

    fun reminders(): List<LiveReminder> {
        val raw = prefs?.getString(key(), null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { LiveReminder.fromJson(arr.getString(it)) }
        }.getOrDefault(emptyList())
    }

    private fun save(list: List<LiveReminder>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        prefs?.edit()?.putString(key(), arr.toString())?.apply()
        _updates.value++
    }

    fun hasReminder(channelId: String, programme: Programme): Boolean =
        reminders().any { it.channel.id == channelId && it.start == programme.start }

    /** Sets or clears a reminder; true when one is now set. */
    fun toggleReminder(channel: LiveChannel, programme: Programme): Boolean {
        val list = reminders()
        val exists = list.any { it.channel.id == channel.id && it.start == programme.start }
        save(if (exists) list.filterNot { it.channel.id == channel.id && it.start == programme.start } else list + LiveReminder(channel, programme.title, programme.start))
        return !exists
    }

    /** Takes the reminder whose programme has just started (within the last ten minutes), and drops stale ones. */
    fun takeDue(): LiveReminder? {
        val list = reminders()
        if (list.isEmpty()) return null
        val now = nowSec()
        val due = list.firstOrNull { it.start <= now + 15 && it.start > now - 600 }
        val keep = list.filter { it !== due && it.start > now - 600 }
        if (keep.size != list.size) save(keep)
        return due
    }
}
