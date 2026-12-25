package com.nuvio.tv.ui.screens.live

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nuvio.tv.core.live.LiveChannel
import com.nuvio.tv.core.live.LiveChannels
import com.nuvio.tv.core.live.LiveContent
import com.nuvio.tv.core.live.LiveGuide
import com.nuvio.tv.core.network.NetworkResult
import com.nuvio.tv.domain.model.Addon
import com.nuvio.tv.domain.model.CatalogDescriptor
import com.nuvio.tv.domain.model.nextCatalogSkip
import com.nuvio.tv.domain.model.skipStep
import com.nuvio.tv.domain.model.supportsExtra
import com.nuvio.tv.domain.repository.AddonRepository
import com.nuvio.tv.domain.repository.CatalogRepository
import com.nuvio.tv.domain.repository.StreamRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** Noble fork: one titled part of a category (a heading in the guide), filled from one or more addon rows. */
data class LiveSection(val name: String, val sources: List<Pair<Addon, CatalogDescriptor>>)

/** Noble fork: one entry in the Live screen's category list (left). */
data class LiveGroup(
    val key: String,
    val name: String,
    val kind: Kind,
    val sections: List<LiveSection> = emptyList()
) {
    enum class Kind { FAVOURITES, RECENT, CATALOG }

    /** The addon rows (base URL | catalog id) this category shows. */
    val sourceKeys: Set<String> get() = sections.flatMap { s -> s.sources.map { (a, c) -> "${a.baseUrl}|${c.id}" } }.toSet()
}

/** What the preview window is doing. */
sealed interface LivePreview {
    data object Idle : LivePreview
    data class Tuning(val channel: LiveChannel) : LivePreview
    data class Playing(
        val channel: LiveChannel,
        val url: String,
        val headers: Map<String, String>,
        /** Noble fork (backup feeds): the channel's other links, tried in turn when this one fails. */
        val backups: List<Pair<String, Map<String, String>>> = emptyList(),
        /** Noble fork: a programme started from the beginning (the provider's recording), played in the same player. */
        val recording: com.nuvio.tv.core.live.Programme? = null,
        /** For a recording: how far into the programme this link starts, in seconds (it reopens part way). */
        val recordingOffsetSec: Long = 0,
        /**
         * Noble fork (25 Dec rewind): the provider's recordings start on whole minutes; once this link plays, it moves
         * on this much more (where the player can), so it lands on the second asked for.
         */
        val recordingSkipMs: Long = 0,
        /** Changes each time a recording is (re)opened, so the same link can open again. */
        val openId: Long = 0
    ) : LivePreview
    /** [stopped]: it had been playing (the channel dropped), rather than never starting. */
    data class Failed(val channel: LiveChannel, val stopped: Boolean = false) : LivePreview
}

data class LiveUiState(
    val groupsLoaded: Boolean = false,
    val groups: List<LiveGroup> = emptyList(),
    val selectedGroup: Int = 0,
    val channels: List<LiveChannel> = emptyList(),
    /** Headings in the guide: the index in [channels] each one comes before, and its name. */
    val headings: List<Pair<Int, String>> = emptyList(),
    val channelsLoading: Boolean = false,
    /** The channel in focus (its now/next shows at the top). */
    val focused: LiveChannel? = null,
    val preview: LivePreview = LivePreview.Idle,
    /** Noble fork (Customise): hidden groups show (frosted) while customising, and the group being moved. */
    val customising: Boolean = false,
    val movingGroup: String? = null,
    val hiddenGroups: Set<String> = emptySet(),
    /** Noble fork (Customise): the channel being moved, and the hidden channels in this group (shown while customising). */
    val movingChannel: String? = null,
    val hiddenChannels: Set<String> = emptySet()
)

/**
 * Noble fork: the Live TV screen. Groups are the live rows of the IPTV addons (plus Favourites and Recent), the
 * channel list is the chosen group, and the preview plays the channel in focus (with sound) a moment after focus
 * rests on it. It opens on the last channel watched, already playing.
 */
@HiltViewModel
class LiveViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val addonRepository: AddonRepository,
    private val catalogRepository: CatalogRepository,
    private val streamRepository: StreamRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(LiveUiState())
    val uiState: StateFlow<LiveUiState> = _uiState.asStateFlow()

    private val prefs = context.getSharedPreferences("noble_live_screen", Context.MODE_PRIVATE)
    private val channelCache = HashMap<String, List<Pair<String, List<LiveChannel>>>>()
    private var channelsJob: Job? = null
    private var previewJob: Job? = null
    private var guideJob: Job? = null
    private var focusGuideJob: Job? = null

    /** Set when a channel goes full screen; coming back puts focus on the channel that was playing. */
    var returningFromFullScreen: Boolean = false

    // Noble fork (Customise everywhere): declared before init, which can load the groups straight away (a field
    // declared after it would be reset to empty once that load had filled it).
    private var allGroups: List<LiveGroup> = emptyList()
    private var rawSections: List<Pair<String, List<LiveChannel>>> = emptyList()
    private var rawHeadings = true
    private var rawLoading = false

    init {
        viewModelScope.launch { loadGroups() }
    }

    private fun groupPrefKey() = "group_p${com.nuvio.tv.core.mum.SimpleMode.activeProfileId}"

    private suspend fun loadGroups() {
        val addons = runCatching { addonRepository.getInstalledAddons().first() }.getOrDefault(emptyList())
        val stored = addons.filter { it.isActive && LiveContent.isLiveAddonId(it.id) }
        // Noble fork: the app keeps a copy of each addon's row list and only refreshes it in the background, so a change to
        // the addon's rows (new categories) could take a long time to show. Ask the live addon for its list now (a few
        // seconds at most), and use the stored copy if it doesn't answer.
        val live = stored.map { addon ->
            val fresh = withTimeoutOrNull(4_000) { runCatching { addonRepository.refreshAddon(addon.baseUrl) }.getOrNull() }
            (fresh as? NetworkResult.Success)?.data?.takeIf { it.catalogs.isNotEmpty() }
                ?.copy(enabled = addon.enabled) ?: addon
        }
        val rows = live.flatMap { addon ->
            addon.catalogs
                .filter { it.apiType == "tv" && it.extraRequired.none { name -> name != "skip" } }
                .map { addon to it }
        }
        val catalogGroups = LiveCategories.build(rows)
        val groups = buildList {
            add(LiveGroup("favourites", context.getString(com.nuvio.tv.R.string.noble_live_group_favourites), LiveGroup.Kind.FAVOURITES))
            add(LiveGroup("recent", context.getString(com.nuvio.tv.R.string.noble_live_group_recent), LiveGroup.Kind.RECENT))
            addAll(catalogGroups)
        }
        // Opens on the group the last channel was watched from, so that channel is right there in the list.
        val lastGroup = LiveChannels.lastGroup()
        val saved = prefs.getString(groupPrefKey(), null)
        val start = groups.indexOfFirst { it.key == lastGroup || (lastGroup != null && lastGroup in it.sourceKeys) }
            .takeIf { it >= 0 }
            ?: groups.indexOfFirst { it.key == saved }.takeIf { it >= 0 }
            ?: groups.indexOfFirst { it.kind == LiveGroup.Kind.CATALOG }.takeIf { it >= 0 }
            ?: 0
        allGroups = groups
        val shown = customisedGroups(customising = false)
        val shownStart = shown.indexOfFirst { it.key == groups.getOrNull(start)?.key }.takeIf { it >= 0 } ?: 0
        _uiState.update { it.copy(groupsLoaded = true, groups = shown, selectedGroup = shownStart) }
        loadChannels(shownStart)
        // Opens on the last channel, already playing.
        LiveChannels.lastChannel()?.let { last ->
            _uiState.update { it.copy(focused = last) }
            startPreview(last, delayMs = 0)
            focusGuideJob = viewModelScope.launch { runCatching { LiveGuide.load(last) } }
        }
    }

    // ── Noble fork (Customise everywhere): hide and move groups, saved per profile ──

    private fun customisedGroups(customising: Boolean): List<LiveGroup> =
        com.nuvio.tv.core.noble.Customise.apply(LIVE_GROUPS_SCOPE, allGroups, keepHidden = customising) { it.key }

    /** Rebuilds the group list after a change, keeping the selected group selected. */
    private fun reapplyGroups(customising: Boolean = _uiState.value.customising, moving: String? = _uiState.value.movingGroup) {
        val state = _uiState.value
        val selectedKey = state.groups.getOrNull(state.selectedGroup)?.key
        val shown = customisedGroups(customising)
        val selected = shown.indexOfFirst { it.key == selectedKey }.takeIf { it >= 0 } ?: 0
        val hidden = allGroups.map { it.key }.filter { com.nuvio.tv.core.noble.Customise.isHidden(LIVE_GROUPS_SCOPE, it) }.toSet()
        _uiState.update {
            it.copy(groups = shown, selectedGroup = selected, customising = customising, movingGroup = moving, hiddenGroups = hidden)
        }
        if (shown.getOrNull(selected)?.key != selectedKey) loadChannels(selected) else renderChannels()
    }

    fun setCustomising(on: Boolean) {
        if (!on) _uiState.update { it.copy(movingChannel = null) }
        reapplyGroups(customising = on, moving = if (on) _uiState.value.movingGroup else null)
    }

    fun setGroupHidden(key: String, hidden: Boolean) {
        com.nuvio.tv.core.noble.Customise.setHidden(LIVE_GROUPS_SCOPE, key, hidden)
        reapplyGroups(customising = _uiState.value.customising || hidden)
    }

    fun startMovingGroup(key: String) = reapplyGroups(customising = true, moving = key)

    fun stopMovingGroup() = reapplyGroups(moving = null)

    /** Moves the group being moved one place up (-1) or down (1). Returns its new index. */
    fun moveGroup(delta: Int): Int? {
        val key = _uiState.value.movingGroup ?: return null
        val keys = _uiState.value.groups.map { it.key }
        if (!com.nuvio.tv.core.noble.Customise.move(LIVE_GROUPS_SCOPE, keys, key, delta)) return null
        reapplyGroups()
        return _uiState.value.groups.indexOfFirst { it.key == key }
    }

    fun selectGroup(index: Int) {
        val state = _uiState.value
        if (index == state.selectedGroup || index !in state.groups.indices) return
        _uiState.update { it.copy(selectedGroup = index) }
        prefs.edit().putString(groupPrefKey(), state.groups[index].key).apply()
        loadChannels(index)
    }

    private fun loadChannels(index: Int) {
        val group = _uiState.value.groups.getOrNull(index) ?: return
        channelsJob?.cancel()
        when (group.kind) {
            LiveGroup.Kind.FAVOURITES -> setChannels(LiveChannels.favourites(), loading = false)
            LiveGroup.Kind.RECENT -> setChannels(recentChannels(), loading = false)
            LiveGroup.Kind.CATALOG -> {
                // Noble fork: the list kept from last time shows at once (Live opens without waiting on the addon),
                // and the fresh one replaces it when it arrives.
                val cached = channelCache[group.key]
                val saved = if (cached == null) readSavedSections(group.key) else null
                setSections(cached ?: saved.orEmpty(), loading = cached == null && saved == null)
                if (cached != null) return
                channelsJob = viewModelScope.launch {
                    // Categories go past quickly while moving down the list: only load the one focus rests on.
                    delay(GROUP_SETTLE_MS)
                    // Off the main thread, so the preview keeps playing smoothly while a group loads.
                    val loaded = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) {
                        group.sections.map { section ->
                            async {
                                val lists = section.sources.map { (addon, catalog) -> async { fetchRow(addon, catalog) } }
                                    .map { it.await() }
                                section.name to lists.filterNotNull().flatten().distinctBy { it.id }
                            }
                        }.map { it.await() }
                    }.filter { it.second.isNotEmpty() }
                    if (loaded.isEmpty() && saved != null) {
                        // The addon didn't answer: keep showing last time's list.
                        _uiState.update { it.copy(channelsLoading = false) }
                        return@launch
                    }
                    channelCache[group.key] = loaded
                    saveSections(group.key, loaded)
                    val same = saved != null &&
                        saved.map { it.first to it.second.map(LiveChannel::id) } == loaded.map { it.first to it.second.map(LiveChannel::id) }
                    if (!same && _uiState.value.groups.getOrNull(_uiState.value.selectedGroup)?.key == group.key) {
                        setSections(loaded, loading = false)
                    }
                }
            }
        }
    }

    // Noble fork (Customise everywhere): the group's channels as loaded, before hiding and moving are applied.

    private fun channelScope(section: String): String {
        val group = _uiState.value.groups.getOrNull(_uiState.value.selectedGroup)?.key.orEmpty()
        return "live.ch:$group:$section"
    }

    private fun setSections(sections: List<Pair<String, List<LiveChannel>>>, loading: Boolean) {
        rawSections = sections
        rawHeadings = true
        rawLoading = loading
        renderChannels()
    }

    private fun setChannels(channels: List<LiveChannel>, loading: Boolean) {
        rawSections = listOf("" to channels)
        rawHeadings = false
        rawLoading = loading
        renderChannels()
    }

    private fun renderChannels() {
        val customising = _uiState.value.customising
        val headings = ArrayList<Pair<Int, String>>()
        val channels = ArrayList<LiveChannel>()
        val hidden = HashSet<String>()
        // Noble fork: a set, not a scan of the list for each channel (big rows made changing group stutter).
        val seen = HashSet<String>()
        rawSections.forEach { (name, list) ->
            val scope = channelScope(name)
            val shown = com.nuvio.tv.core.noble.Customise.apply(scope, list, keepHidden = customising) { it.id }
            // A category of one part needs no heading.
            if (rawHeadings && rawSections.size > 1 && shown.isNotEmpty()) headings += channels.size to name
            shown.forEach { c ->
                if (seen.add(c.id)) {
                    channels += c
                    if (customising && com.nuvio.tv.core.noble.Customise.isHidden(scope, c.id)) hidden += c.id
                }
            }
        }
        _uiState.update { it.copy(channels = channels, headings = headings, channelsLoading = rawLoading, hiddenChannels = hidden) }
    }

    private fun sectionOf(channelId: String): String? = rawSections.firstOrNull { (_, list) -> list.any { it.id == channelId } }?.first

    fun setChannelHidden(channelId: String, hidden: Boolean) {
        val section = sectionOf(channelId) ?: return
        com.nuvio.tv.core.noble.Customise.setHidden(channelScope(section), channelId, hidden)
        if (hidden && !_uiState.value.customising) _uiState.update { it.copy(customising = true) }
        reapplyGroups(customising = _uiState.value.customising)
    }

    fun startMovingChannel(channelId: String) {
        _uiState.update { it.copy(customising = true, movingChannel = channelId) }
        reapplyGroups(customising = true)
    }

    fun stopMovingChannel() = _uiState.update { it.copy(movingChannel = null) }

    /** Moves the channel being moved one place up (-1) or down (1) within its part of the group. New index, or null. */
    fun moveChannel(delta: Int): Int? {
        val id = _uiState.value.movingChannel ?: return null
        val section = sectionOf(id) ?: return null
        val sectionIds = rawSections.first { it.first == section }.second.map { it.id }.toSet()
        val keys = _uiState.value.channels.map { it.id }.filter { it in sectionIds }
        if (!com.nuvio.tv.core.noble.Customise.move(channelScope(section), keys, id, delta)) return null
        renderChannels()
        return _uiState.value.channels.indexOfFirst { it.id == id }
    }

    /** Noble fork (noble.22 test): the last 10 channels played, newest first (older installs start from last/previous). */
    private fun recentChannels(): List<LiveChannel> =
        LiveChannels.recent().ifEmpty { listOfNotNull(LiveChannels.lastChannel(), LiveChannels.previousChannel()) }

    /** All of one addon row's channels (a few pages at most); null if the first page failed. */
    private suspend fun fetchRow(addon: Addon, catalog: CatalogDescriptor): List<LiveChannel>? {
        val supportsSkip = catalog.supportsExtra("skip")
        val all = ArrayList<LiveChannel>()
        val seen = HashSet<String>()
        var skip = 0
        for (page in 0 until MAX_PAGES) {
            val result = catalogRepository.getCatalog(
                addonBaseUrl = addon.baseUrl,
                addonId = addon.id,
                addonName = addon.displayName,
                catalogId = catalog.id,
                catalogName = catalog.name,
                type = catalog.apiType,
                skip = skip,
                skipStep = catalog.skipStep(),
                supportsSkip = supportsSkip
            ).first { it !is NetworkResult.Loading }
            val row = (result as? NetworkResult.Success)?.data ?: return if (page == 0) null else all
            val before = all.size
            row.items.forEach { item ->
                if (seen.add(item.id)) {
                    all += LiveChannel(
                        id = item.id,
                        type = item.rawType,
                        name = item.name,
                        poster = item.poster,
                        logo = item.logo,
                        addonBaseUrl = addon.baseUrl
                    )
                }
            }
            if (!supportsSkip || !row.hasMore || all.size == before || row.items.isEmpty()) break
            skip = row.nextCatalogSkip()
        }
        return all
    }

    /** Focus moved onto [channel]: its now/next shows at once; the preview follows once focus rests. */
    fun onChannelFocused(channel: LiveChannel) {
        _uiState.update { it.copy(focused = channel) }
        // The rows on screen load through loadGuideFor; the channel in focus goes first, on its own.
        focusGuideJob?.cancel()
        focusGuideJob = viewModelScope.launch { runCatching { LiveGuide.load(channel) } }
        // Noble fork (TiviMate style): the preview stays on what's playing while you move about; OK previews.
    }

    /** OK on a channel that isn't in the preview: it plays there. */
    fun previewChannel(channel: LiveChannel) {
        _uiState.update { it.copy(focused = channel) }
        LiveChannels.addRecent(channel)
        startPreview(channel, delayMs = 0)
    }

    private fun startPreview(channel: LiveChannel, delayMs: Long) {
        previewJob?.cancel()
        previewJob = viewModelScope.launch {
            if (delayMs > 0) delay(delayMs)
            _uiState.update { it.copy(preview = LivePreview.Tuning(channel)) }
            val links = resolve(channel)
            _uiState.update {
                it.copy(
                    preview = if (links.isNotEmpty()) {
                        LivePreview.Playing(channel, links[0].first, links[0].second, backups = links.drop(1))
                    } else {
                        LivePreview.Failed(channel)
                    }
                )
            }
        }
    }

    /**
     * The player gave up on the link (an error, or the freeze watchdog's reconnects ran out). Noble fork (23 Dec,
     * "channel stops and won't restart"): the channel's backup links are tried in turn before it shows as failed.
     */
    fun onPreviewError(wasPlaying: Boolean = false) {
        val current = _uiState.value.preview as? LivePreview.Playing ?: return
        val next = current.backups.firstOrNull()
        if (next != null && current.recording == null) {
            android.util.Log.w("NobleLive", "Live link failed: trying backup feed (${current.backups.size} left)")
            _uiState.update {
                it.copy(preview = current.copy(url = next.first, headers = next.second, backups = current.backups.drop(1)))
            }
            return
        }
        _uiState.update { it.copy(preview = LivePreview.Failed(current.channel, stopped = wasPlaying)) }
    }

    /** Noble fork: hold OK > From the start: the provider's recording plays here, in the same player as live. */
    fun playRecording(channel: LiveChannel, programme: com.nuvio.tv.core.live.Programme, url: String) {
        previewJob?.cancel()
        LiveChannels.addRecent(channel)
        _uiState.update {
            it.copy(focused = channel, preview = LivePreview.Playing(channel, url, emptyMap(), recording = programme))
        }
    }

    /**
     * Noble fork (25 Dec rewind): [channel] from [atSec] seconds into [programme], from the provider's recording, in the
     * same player: a point picked on the timeline, or carrying on after a pause. The recording starts on the minute
     * and the player moves on the rest.
     */
    fun watchFrom(channel: LiveChannel, programme: com.nuvio.tv.core.live.Programme, atSec: Long) {
        val length = programme.end - programme.start
        val at = atSec.coerceIn(0L, (length - 60).coerceAtLeast(0L))
        val minute = (at / 60) * 60
        val url = com.nuvio.tv.core.live.LiveGuide.restartUrlAt(channel, programme.start + minute, programme.end) ?: return
        previewJob?.cancel()
        android.util.Log.i("NobleLive", "Watch from ${at / 60} min ${at % 60} s into the programme")
        _uiState.update {
            it.copy(
                focused = channel,
                preview = LivePreview.Playing(
                    channel, url, emptyMap(), recording = programme,
                    recordingOffsetSec = minute, recordingSkipMs = (at - minute) * 1000,
                    openId = System.nanoTime()
                )
            )
        }
    }

    /** Noble fork (25 Dec rewind): [channel]'s guide, whichever category it's in (the timeline needs what's on now). */
    fun loadGuideForChannel(channel: LiveChannel) {
        viewModelScope.launch { runCatching { com.nuvio.tv.core.live.LiveGuide.load(channel) } }
    }

    /**
     * Noble fork (25 Dec): the recording again, from [atSec] into the programme: after it froze, or to skip where the
     * provider's recording can't be skipped through (its catch-up starts on whole minutes).
     */
    fun reopenRecording(atSec: Long) {
        val current = _uiState.value.preview as? LivePreview.Playing ?: return
        val programme = current.recording ?: return
        val length = programme.end - programme.start
        val at = atSec.coerceIn(0L, (length - 60).coerceAtLeast(0L))
        // The provider's recordings start on whole minutes; the player moves on the rest.
        val minute = (at / 60) * 60
        val url = com.nuvio.tv.core.live.LiveGuide.restartUrlAt(current.channel, programme.start + minute, programme.end) ?: return
        android.util.Log.i("NobleLive", "Recording reopened ${at / 60} min in")
        _uiState.update {
            it.copy(preview = current.copy(
                url = url, recordingOffsetSec = minute, recordingSkipMs = (at - minute) * 1000, openId = System.nanoTime()
            ))
        }
    }

    /** Going full screen: the preview lets go of the picture so the player has the decoder to itself. */
    fun onWatch(channel: LiveChannel) {
        previewJob?.cancel()
        _uiState.value.groups.getOrNull(_uiState.value.selectedGroup)
            ?.takeIf { it.kind == LiveGroup.Kind.CATALOG }
            ?.let { LiveChannels.setLastGroup(it.key) }
        returningFromFullScreen = true
        _uiState.update { it.copy(preview = LivePreview.Idle, focused = channel) }
    }

    /** Back from full screen: the channel last watched (zapping may have moved on) plays in the preview again. */
    fun onReturn() {
        val last = LiveChannels.lastChannel() ?: _uiState.value.focused ?: return
        if (_uiState.value.groups.getOrNull(_uiState.value.selectedGroup)?.kind == LiveGroup.Kind.RECENT) {
            setChannels(recentChannels(), loading = false)
        }
        _uiState.update { it.copy(focused = last) }
        startPreview(last, delayMs = 0)
    }

    /** Leaving the screen: stop playing. */
    fun stopPreview() {
        previewJob?.cancel()
        _uiState.update { it.copy(preview = LivePreview.Idle) }
    }

    fun resumePreview() {
        if (_uiState.value.preview != LivePreview.Idle) return
        val channel = _uiState.value.focused ?: LiveChannels.lastChannel() ?: return
        startPreview(channel, delayMs = 0)
    }

    fun toggleFavourite(channel: LiveChannel): Boolean {
        val added = LiveChannels.toggleFavourite(channel)
        if (_uiState.value.groups.getOrNull(_uiState.value.selectedGroup)?.kind == LiveGroup.Kind.FAVOURITES) {
            setChannels(LiveChannels.favourites(), loading = false)
        }
        return added
    }

    /** The guide for the channels on screen now (by id); what scrolled away stops loading. */
    fun loadGuideFor(ids: List<String>) {
        if (ids.isEmpty()) return
        val byId = _uiState.value.channels.associateBy { it.id }
        val channels = ids.mapNotNull { byId[it] }
        if (channels.isNotEmpty()) loadGuide(channels)
    }

    private fun loadGuide(channels: List<LiveChannel>) {
        guideJob?.cancel()
        guideJob = viewModelScope.launch {
            // In parallel; the screen redraws once they've settled rather than once per channel.
            kotlinx.coroutines.coroutineScope {
                channels.forEach { channel -> launch { runCatching { LiveGuide.load(channel) } } }
            }
        }
    }

    private fun savedKey(groupKey: String) =
        "rows_p${com.nuvio.tv.core.mum.SimpleMode.activeProfileId}_${groupKey.hashCode()}"

    /** A category's channels as last loaded, kept on the box so Live opens straight onto them. */
    private fun readSavedSections(groupKey: String): List<Pair<String, List<LiveChannel>>>? = runCatching {
        val raw = prefs.getString(savedKey(groupKey), null) ?: return null
        val arr = org.json.JSONArray(raw)
        (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            val chans = o.getJSONArray("c")
            o.getString("n") to (0 until chans.length()).mapNotNull { LiveChannel.fromJson(chans.getString(it)) }
        }.filter { it.second.isNotEmpty() }.takeIf { it.isNotEmpty() }
    }.getOrNull()

    private fun saveSections(groupKey: String, sections: List<Pair<String, List<LiveChannel>>>) {
        if (sections.isEmpty()) return
        val arr = org.json.JSONArray()
        sections.forEach { (name, list) ->
            val chans = org.json.JSONArray()
            list.forEach { chans.put(it.toJson()) }
            arr.put(org.json.JSONObject().put("n", name).put("c", chans))
        }
        prefs.edit().putString(savedKey(groupKey), arr.toString()).apply()
    }

    /** The channel's playable links from its own addon, best first (the rest are its backup feeds). */
    private suspend fun resolve(channel: LiveChannel): List<Pair<String, Map<String, String>>> {
        val addons = runCatching { addonRepository.getInstalledAddons().first() }.getOrDefault(emptyList())
        val addon = addons.firstOrNull { it.baseUrl == channel.addonBaseUrl }
            ?: addons.firstOrNull { it.isActive && LiveContent.isLiveAddonId(it.id) }
            ?: return emptyList()
        val result = runCatching { streamRepository.getStreamsFromAddon(addon, channel.type, channel.id) }.getOrNull()
        val streams = (result as? NetworkResult.Success)?.data.orEmpty()
        return streams.mapNotNull { stream ->
            val url = stream.getStreamUrl()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
            url to stream.behaviorHints?.proxyHeaders?.request.orEmpty()
        }.distinctBy { it.first }
    }

    companion object {
        private const val GROUP_SETTLE_MS = 250L
        private const val MAX_PAGES = 6
    }
}

/** Noble fork (Customise everywhere): the Live TV screen's groups, as saved. */
private const val LIVE_GROUPS_SCOPE = "live.groups"
