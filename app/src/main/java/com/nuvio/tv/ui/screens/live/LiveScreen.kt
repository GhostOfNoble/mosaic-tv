package com.nuvio.tv.ui.screens.live

import android.view.KeyEvent as AndroidKeyEvent
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import com.nuvio.tv.core.live.LiveChannels
import androidx.compose.runtime.Stable
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import com.nuvio.tv.ui.newlook.CustomiseHintBar
import com.nuvio.tv.ui.newlook.CustomiseMenu
import com.nuvio.tv.ui.newlook.customiseMark
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.coerceAtLeast
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.tv.material3.Text
import coil3.compose.AsyncImage
import com.nuvio.tv.LocalContentFocusRequester
import com.nuvio.tv.R
import com.nuvio.tv.core.live.LiveChannel
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.outlined.NotificationsNone
import com.nuvio.tv.core.live.LiveGuide
import com.nuvio.tv.core.live.Programme
import kotlinx.coroutines.delay
import com.nuvio.tv.ui.newlook.underSidebar
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

private val PageColor = Color(0xFF0A0B10)
/** Live's accent: yellow, or the brand gold under Mosaic (Noble fork). */
private val Yellow: Color
    @androidx.compose.runtime.Composable
    @androidx.compose.runtime.ReadOnlyComposable
    get() = if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color(0xFFFFC233)
private val LiveRed = Color(0xFFFF5A5F)
private val Muted = Color(0xFF9AA3B8)
private val Soft = Color(0xFFC9CEDA)
private val Highlight = Color(0xFFE6E9F0)
/** Noble fork (25 Dec): frosted white marks what's selected but not in focus (gold is only for focus). */
private val Frost = Color.White.copy(alpha = 0.22f)
private val FrostEdge = Color.White.copy(alpha = 0.55f)
private val Cream = Color(0xFFF4EFE4)

/**
 * Noble fork: Live TV. Groups on the left, the group's channels on the right, and at the top the channel in focus:
 * a live preview (with sound) and what's on now and next. OK plays it full screen; Left and Back step out one level
 * (channels, then groups, then the menu).
 */
@Composable
fun LiveScreen(
    viewModel: LiveViewModel = hiltViewModel(),
    onWatch: (LiveChannel) -> Unit,
    /** Noble fork: full screen straight onto the stream the preview is already playing (no second look-up). */
    onWatchStream: ((LiveChannel, String, Map<String, String>) -> Unit)? = null,
    /** Noble fork: start from the beginning: plays the provider's recording of the programme on now. */
    onWatchRecording: ((LiveChannel, com.nuvio.tv.core.live.Programme, String) -> Unit)? = null,
    /** For the layout previews (tests): open with the start-from-the-beginning card showing for this channel. */
    previewRestartOffer: LiveChannel? = null,
    /** For the layout previews (tests): open full screen with the channel strip showing. */
    previewStripOpen: Boolean = false,
    /** For the layout previews (tests): the sound tracks the strip's Audio list shows (there's no real stream). */
    previewAudio: List<String>? = null,
    /** For the layout previews (tests): links aren't opened (there's no network), so what plays stays "playing". */
    previewHoldStreams: Boolean = false
) {
    val state by viewModel.uiState.collectAsState()
    // Noble fork: guides arrive one channel at a time; redraw the grid at most every 300 ms, not for each one (each
    // redraw of the whole grid made the preview stutter while a group loaded).
    @OptIn(kotlinx.coroutines.FlowPreview::class)
    val guideUpdates = remember { LiveGuide.updates.debounce(300) }
    val guideVersion by guideUpdates.collectAsState(initial = LiveGuide.updates.value)
    var nowSec by remember { mutableStateOf(System.currentTimeMillis() / 1000) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            nowSec = System.currentTimeMillis() / 1000
        }
    }
    // Noble fork: the guide's time cursor. Null is now; otherwise the start of the programme picked further along
    // with Right (up to 12 hours ahead). Up and Down keep the time, as on Sky.
    var cursorSec by remember { mutableStateOf<Long?>(null) }
    if (cursorSec != null && cursorSec!! <= nowSec) cursorSec = null
    val reminderKeys = remember(guideVersion) { LiveGuide.reminders().map { it.channel.id to it.start }.toHashSet() }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val groupRequesters = remember { HashMap<Int, FocusRequester>() }
    // Noble fork (Customise): the group held for Hide / Move, and whether OK's release belongs to that hold.
    var heldGroup by remember { mutableStateOf<LiveGroup?>(null) }
    val groupOkHeld = remember { booleanArrayOf(false) }
    fun groupRequester(index: Int) = groupRequesters.getOrPut(index) { FocusRequester() }
    val channelRequesters = remember { HashMap<String, FocusRequester>() }
    fun channelRequester(id: String) = channelRequesters.getOrPut(id) { FocusRequester() }
    val groupListState = rememberLazyListState()
    val channelListState = rememberLazyListState()
    var inChannels by remember { mutableStateOf(false) }
    var inGroups by remember { mutableStateOf(false) }
    /** Right from the menu before the channels had loaded: go into them as soon as they arrive. */
    var enterChannelsWhenLoaded by remember { mutableStateOf(false) }

    /** Noble fork (25 Dec TV test): full screen is up, so the hidden guide must not take focus (see enterFullScreen). */
    val fullScreenUp = remember { booleanArrayOf(previewStripOpen) }
    fun tryFocus(requester: FocusRequester): Boolean =
        !fullScreenUp[0] && runCatching { requester.requestFocus() }.getOrDefault(false)

    /** Focus moved at once (true), or after scrolling to it on the next frames (false). */
    var focusedNow = false

    /** Into the channel list: the channel in focus last (or playing), else the first. */
    fun focusChannels(): Boolean {
        val list = viewModel.uiState.value.channels
        if (list.isEmpty()) return false
        val wanted = viewModel.uiState.value.focused?.id
        val index = list.indexOfFirst { it.id == wanted }.takeIf { it >= 0 } ?: 0
        val target = channelRequester(list[index].id)
        // Headings sit in the list too, so a channel's place there is after the headings above it.
        val lazyIndex = index + viewModel.uiState.value.headings.count { it.first <= index }
        focusedNow = lazyIndex in channelListState.layoutInfo.visibleItemsInfo.map { it.index } && tryFocus(target)
        if (!focusedNow) {
            scope.launch {
                channelListState.scrollToItem((lazyIndex - 2).coerceAtLeast(0))
                repeat(2) { withFrameNanos { } }
                tryFocus(target)
            }
        }
        return true
    }

    fun focusGroups(): Boolean {
        val index = viewModel.uiState.value.selectedGroup
        val target = groupRequester(index)
        focusedNow = index in groupListState.layoutInfo.visibleItemsInfo.map { it.index } && tryFocus(target)
        if (!focusedNow) {
            scope.launch {
                groupListState.scrollToItem(index)
                repeat(2) { withFrameNanos { } }
                tryFocus(target)
            }
        }
        return true
    }

    /** The channel in the preview (playing or tuning in), if any. */
    fun previewChannelId(): String? = when (val p = viewModel.uiState.value.preview) {
        is LivePreview.Playing -> p.channel.id
        is LivePreview.Tuning -> p.channel.id
        is LivePreview.Failed -> p.channel.id
        else -> null
    }

    // Noble fork: full screen is the preview zoomed out to fill the screen (no second tune-in), and back on Back.
    val live = rememberLivePlayer(
        state.preview, onError = viewModel::onPreviewError, onReopenRecording = viewModel::reopenRecording,
        holdStreams = previewHoldStreams
    )

    var fullScreen by remember { mutableStateOf(previewStripOpen) }
    val zoom = remember { androidx.compose.animation.core.Animatable(if (previewStripOpen) 1f else 0f) }
    var previewBounds by remember { mutableStateOf<androidx.compose.ui.geometry.Rect?>(null) }
    var pageOrigin by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
    val fullScreenFocus = remember { FocusRequester() }
    var bannerKey by remember { mutableStateOf(0) }
    // Read through a derived state, so Live recomposes when the zoom starts and ends, not on every frame of it.
    val zoomShowing by remember { androidx.compose.runtime.derivedStateOf { zoom.value > 0f } }
    val zoomSpec = androidx.compose.animation.core.tween<Float>(
        340,
        easing = androidx.compose.animation.core.CubicBezierEasing(0.2f, 0f, 0f, 1f)
    )
    val chrome = com.nuvio.tv.ui.newlook.LocalNewLookChrome.current
    // The menu stays out of the picture while it's full screen.
    LaunchedEffect(fullScreen) { chrome?.immersive = fullScreen }
    DisposableEffect(Unit) { onDispose { chrome?.immersive = false } }

    // Noble fork: hold OK on a channel opens a small menu (From the start, when the provider keeps a recording, and
    // Favourites). OK itself always plays live.
    var holdMenu by remember { mutableStateOf(previewRestartOffer) }

    fun enterFullScreen(channel: LiveChannel) {
        LiveChannels.onChannelStarted(channel)
        LiveChannels.countWatched(channel)
        fullScreen = true
        fullScreenUp[0] = true
        bannerKey++
        scope.launch {
            withFrameNanos { }
            runCatching { fullScreenFocus.requestFocus() }
            zoom.animateTo(1f, zoomSpec)
        }
        // Noble fork (25 Dec TV test: keys dead after hold OK > From the start): the menu closing took focus with it,
        // and the page then put it back on the guide hidden behind the picture. Full screen takes it back over the
        // next frames, whatever else asked for it.
        scope.launch {
            repeat(12) {
                withFrameNanos { }
                if (fullScreen) runCatching { fullScreenFocus.requestFocus() }
            }
        }
    }

    fun watch(channel: LiveChannel) {
        val playing = viewModel.uiState.value.preview as? LivePreview.Playing
        // In the preview already (playing, tuning in, or failed: full screen tries again on OK).
        if (previewChannelId() == channel.id) {
            enterFullScreen(channel)
            return
        }
        viewModel.onWatch(channel)
        if (playing != null && playing.channel.id == channel.id && onWatchStream != null) {
            onWatchStream(channel, playing.url, playing.headers)
        } else {
            onWatch(channel)
        }
    }


    // Noble fork (TiviMate style): moving through the guide leaves the preview on what you're watching. OK on another
    // channel plays it in the preview; OK on the channel already there goes full screen.
    fun okOnChannel(channel: LiveChannel) {
        if (previewChannelId() == channel.id) watch(channel) else viewModel.previewChannel(channel)
    }
    val previewFocus = remember { FocusRequester() }

    /** Right in the guide: on to the channel's next programme (or the next half hour where there's no guide). */
    fun stepLater(channel: LiveChannel) {
        val at = cursorSec ?: nowSec
        val next = LiveGuide.upcoming(channel.id).firstOrNull { it.start > at }?.start
            ?: (at - Math.floorMod(at, HalfHourSec) + HalfHourSec)
        if (next <= nowSec + GuideAheadSec) cursorSec = next
    }

    /** Left in the guide: back a programme, to now; from now, out to the menu. */
    fun stepEarlier(channel: LiveChannel): Boolean {
        val at = cursorSec ?: return false
        val list = LiveGuide.upcoming(channel.id)
        val currentStart = list.firstOrNull { it.isOnAt(at) }?.start ?: at
        val target = list.lastOrNull { it.start < currentStart }?.start ?: (currentStart - HalfHourSec)
        cursorSec = target.takeIf { it > nowSec }
        return true
    }

    /** The programme picked later on [channelId] (null when the cursor is at now, or it's on already). */
    fun pickedProgramme(channelId: String): Programme? {
        val at = cursorSec ?: return null
        return LiveGuide.upcoming(channelId).firstOrNull { it.isOnAt(at) }?.takeIf { it.start > nowSec }
    }

    // Coming back from full screen: focus goes to the channel that was playing, and it plays here again.
    LaunchedEffect(Unit) {
        if (viewModel.returningFromFullScreen) {
            viewModel.returningFromFullScreen = false
            viewModel.onReturn()
            repeat(3) { withFrameNanos { } }
            if (!runCatching { previewFocus.requestFocus() }.getOrDefault(false)) focusChannels()
        } else {
            viewModel.resumePreview()
        }
    }
    DisposableEffect(Unit) { onDispose { viewModel.stopPreview() } }
    // A new category starts at its top, so its first heading shows (the list kept the last category's scroll).
    var shownGroup by remember { mutableStateOf(state.selectedGroup) }
    LaunchedEffect(state.selectedGroup) {
        if (state.selectedGroup != shownGroup) {
            shownGroup = state.selectedGroup
            channelListState.scrollToItem(0)
        }
    }
    LaunchedEffect(state.channels, enterChannelsWhenLoaded) {
        if (enterChannelsWhenLoaded && state.channels.isNotEmpty()) {
            enterChannelsWhenLoaded = false
            repeat(2) { withFrameNanos { } }
            focusChannels()
        }
    }

    // Back steps out one level: channels to groups. From the groups, Back goes on to the menu as on other screens.
    BackHandler(enabled = inChannels) { focusGroups() }
    // Noble fork (Customise): Back leaves customising (hidden groups go again).
    BackHandler(enabled = state.customising && state.movingGroup == null) {
        if (state.movingChannel != null) viewModel.stopMovingChannel() else viewModel.setCustomising(false)
    }
    // Looking later in the guide: Back comes back to now first (declared after, so it goes first).
    BackHandler(enabled = inChannels && cursorSec != null) { cursorSec = null }
    // Full screen: Back shrinks the picture into the guide, onto the channel that's playing.
    // Noble fork (noble.22 test): focus lands on the preview, so OK goes straight back to full screen.
    BackHandler(enabled = fullScreen) {
        fullScreen = false
        fullScreenUp[0] = false
        scope.launch {
            zoom.animateTo(0f, zoomSpec)
            withFrameNanos { }
            if (!runCatching { previewFocus.requestFocus() }.getOrDefault(false)) focusChannels()
        }
    }

    // Guides load for the rows on screen only, once the list rests (a few at a time; kept for 10 minutes).
    LaunchedEffect(channelListState, state.channels) {
        androidx.compose.runtime.snapshotFlow {
            channelListState.layoutInfo.visibleItemsInfo.mapNotNull { it.key as? String }
        }
            .distinctUntilChanged()
            .debounce(250)
            .collect { viewModel.loadGuideFor(it) }
    }

    val contentFocusRequester = LocalContentFocusRequester.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(PageColor)
            .onGloballyPositioned { pageOrigin = it.positionInWindow() }
            .focusRequester(contentFocusRequester)
            .focusProperties {
                onEnter = {
                    when {
                        fullScreenUp[0] -> runCatching { fullScreenFocus.requestFocus() }
                        inGroups -> focusGroups()
                        focusChannels() -> Unit
                        else -> {
                            // Still loading: wait on the group, and move into its channels once they're in.
                            enterChannelsWhenLoaded = true
                            focusGroups()
                        }
                    }
                    // Focus goes on once the list has scrolled to it; meanwhile it must not fall on the first group
                    // (that used to open Favourites instead of the channel that was playing).
                    if (!focusedNow) cancelFocusChange()
                }
            }
            .focusGroup()
    ) {
        // Noble fork: the same colour wash as Genres and Home behind the page, instead of plain black. It wears the
        // artwork the app's colour last came from (channel logos are too plain to colour a page).
        com.nuvio.tv.ui.newlook.home.AmbientPageWash(
            url = com.nuvio.tv.ui.newlook.home.rememberLastAmbientUrl(),
            modifier = Modifier.fillMaxSize().underSidebar()
        )
        // Header: the section title in Noble's white-bar style, and the clock.
        com.nuvio.tv.ui.newlook.NoblePageTitle(
            stringResource(R.string.noble_live_tv_label),
            modifier = Modifier
                .padding(start = com.nuvio.tv.ui.newlook.NoblePage.Start, top = com.nuvio.tv.ui.newlook.NoblePage.TitleTop)
                .height(com.nuvio.tv.ui.newlook.NoblePage.TitleHeight)
        )
        LiveClock(Modifier.align(Alignment.TopEnd).padding(top = 22.dp, end = 24.dp))

        // Noble fork (25 Dec redesign): the big preview and what's on at the top, the categories as a row of pills,
        // and the guide with the channels' logos below.
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = 52.dp, start = com.nuvio.tv.ui.newlook.NoblePage.Start, end = 30.dp)
        ) {
                val picked = state.focused?.let { pickedProgramme(it.id) }
                NowPanel(
                    channel = state.focused?.let { withArt(it, state.channels) },
                    previewFocus = previewFocus,
                    onPreviewOk = {
                        val p = viewModel.uiState.value.preview
                        val ch = (p as? LivePreview.Playing)?.channel ?: (p as? LivePreview.Tuning)?.channel
                            ?: (p as? LivePreview.Failed)?.channel
                        if (ch != null) watch(ch)
                    },
                    onPreviewDown = { focusGroups() },
                    onPreviewLeft = { false },
                    previewChannelId = previewChannelId(),
                    picked = picked,
                    pickedReminder = picked != null && state.focused != null &&
                        (state.focused!!.id to picked.start) in reminderKeys,
                    preview = state.preview,
                    number = state.focused?.let { f -> state.channels.indexOfFirst { it.id == f.id }.takeIf { it >= 0 }?.plus(1) },
                    guideVersion = guideVersion,
                    live = live,
                    previewShowsVideo = !fullScreen && !zoomShowing,
                    onPreviewPlaced = { previewBounds = it }
                )
                Spacer(Modifier.height(14.dp))
                // Categories.
                androidx.compose.foundation.lazy.LazyRow(
                    state = groupListState,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(end = 40.dp),
                    modifier = Modifier.fillMaxWidth().height(26.dp)
                ) {
                    itemsIndexed(state.groups, key = { _, g -> g.key }) { index, group ->
                        GroupItem(
                            name = group.name,
                            selected = index == state.selectedGroup,
                            modifier = Modifier
                                .focusRequester(groupRequester(index))
                                .customiseMark(
                                    hidden = state.customising && group.key in state.hiddenGroups,
                                    moving = group.key == state.movingGroup,
                                    radius = 13.dp
                                )
                                .onFocusChanged {
                                    if (it.isFocused) {
                                        inGroups = true
                                        inChannels = false
                                        viewModel.selectGroup(index)
                                    } else if (inGroups && !it.hasFocus) {
                                        inGroups = false
                                    }
                                }
                                .onPreviewKeyEvent { event ->
                                    val native = event.nativeKeyEvent
                                    val isOk = native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_CENTER ||
                                        native.keyCode == AndroidKeyEvent.KEYCODE_ENTER
                                    // Noble fork (Customise): moving this group: Left/Right; OK or Back drops it.
                                    if (state.movingGroup != null) {
                                        if (native.action != AndroidKeyEvent.ACTION_DOWN) return@onPreviewKeyEvent true
                                        when (native.keyCode) {
                                            AndroidKeyEvent.KEYCODE_DPAD_LEFT, AndroidKeyEvent.KEYCODE_DPAD_RIGHT -> {
                                                val to = viewModel.moveGroup(if (native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_LEFT) -1 else 1)
                                                if (to != null) scope.launch {
                                                    withFrameNanos { }
                                                    withFrameNanos { }
                                                    tryFocus(groupRequester(to))
                                                }
                                            }
                                            AndroidKeyEvent.KEYCODE_DPAD_CENTER, AndroidKeyEvent.KEYCODE_ENTER,
                                            AndroidKeyEvent.KEYCODE_BACK -> {
                                                if (native.keyCode != AndroidKeyEvent.KEYCODE_BACK) groupOkHeld[0] = true
                                                viewModel.stopMovingGroup()
                                            }
                                        }
                                        return@onPreviewKeyEvent true
                                    }
                                    // Noble fork (Customise): OK opens the group's channels when let go; held, it
                                    // offers Hide / Move.
                                    if (isOk) {
                                        if (native.action == AndroidKeyEvent.ACTION_DOWN) {
                                            if ((native.repeatCount > 0 || native.isLongPress) && !groupOkHeld[0]) {
                                                groupOkHeld[0] = true
                                                heldGroup = group
                                            }
                                        } else if (native.action == AndroidKeyEvent.ACTION_UP) {
                                            if (groupOkHeld[0]) groupOkHeld[0] = false else focusChannels()
                                        }
                                        return@onPreviewKeyEvent true
                                    }
                                    if (native.action != AndroidKeyEvent.ACTION_DOWN) return@onPreviewKeyEvent false
                                    when (native.keyCode) {
                                        // Down: into the category's channels; Up: onto the preview.
                                        AndroidKeyEvent.KEYCODE_DPAD_DOWN -> focusChannels()
                                        AndroidKeyEvent.KEYCODE_DPAD_UP -> runCatching { previewFocus.requestFocus() }.isSuccess
                                        // The row ends: no wrapping, and focus doesn't fall out of it.
                                        AndroidKeyEvent.KEYCODE_DPAD_RIGHT -> index == state.groups.lastIndex
                                        else -> false
                                    }
                                }
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                val emptyText = when {
                    !state.groupsLoaded || state.channelsLoading -> stringResource(R.string.noble_live_loading_channels)
                    state.groups.none { it.kind == LiveGroup.Kind.CATALOG } && state.channels.isEmpty() ->
                        stringResource(R.string.noble_live_no_addon)
                    state.channels.isNotEmpty() -> null
                    else -> when (state.groups.getOrNull(state.selectedGroup)?.kind) {
                        LiveGroup.Kind.FAVOURITES -> stringResource(R.string.noble_live_empty_favourites)
                        LiveGroup.Kind.RECENT -> stringResource(R.string.noble_live_empty_recent)
                        else -> stringResource(R.string.noble_live_no_channels)
                    }
                }
                if (emptyText != null) {
                    Text(emptyText, color = Muted, fontSize = 15.sp, modifier = Modifier.padding(start = 8.dp, top = 12.dp))
                } else {
                    // The guide: channels down the side, two hours across from the last half hour, and a yellow line at
                    // the time now.
                    androidx.compose.foundation.layout.BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                    // Looking later: the two hours move along in half hours, so an hour of the picked programme stays in view.
                    val baseStart = guideWindowStart(nowSec)
                    val shift = cursorSec?.let { c ->
                        ((c + 2 * HalfHourSec - baseStart - GuideWindowSec + HalfHourSec - 1) / HalfHourSec).coerceAtLeast(0) * HalfHourSec
                    } ?: 0L
                    val windowStart = baseStart + shift
                    val gridWidth = maxWidth - ChannelLabelWidth - CellGap
                    val dpPerSec = gridWidth / GuideWindowSec.toFloat()
                    TimeHeader(windowStart = windowStart, dpPerSec = dpPerSec, nowSec = nowSec, later = cursorSec != null)
                    val nowX = ChannelLabelWidth + CellGap + dpPerSec * (nowSec - windowStart).toFloat()
                    val nowInView = nowSec in windowStart until windowStart + GuideWindowSec
                    LazyColumn(
                        state = channelListState,
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 60.dp),
                        modifier = Modifier.fillMaxSize().padding(top = TimeHeaderHeight)
                    ) {
                        val headingAt = state.headings.toMap()
                        state.channels.forEachIndexed { index, channel ->
                        headingAt[index]?.let { title ->
                            item(key = "heading:$index:$title") { SectionHeading(title) }
                        }
                        item(key = channel.id) {
                            var longPressed by remember { mutableStateOf(false) }
                            ChannelRow(
                                number = index + 1,
                                channel = channel,
                                playing = (state.preview as? LivePreview.Playing)?.channel?.id == channel.id,
                                guideVersion = guideVersion,
                                windowStart = windowStart,
                                dpPerSec = dpPerSec,
                                cursorSec = cursorSec,
                                nowSec = nowSec,
                                reminderKeys = reminderKeys,
                                modifier = Modifier
                                    .focusRequester(channelRequester(channel.id))
                                    .customiseMark(
                                        hidden = channel.id in state.hiddenChannels,
                                        moving = channel.id == state.movingChannel,
                                        radius = 10.dp
                                    )
                                    .onFocusChanged {
                                        if (it.isFocused) {
                                            inChannels = true
                                            inGroups = false
                                            viewModel.onChannelFocused(channel)
                                        }
                                    }
                                    .onPreviewKeyEvent { event ->
                                        val native = event.nativeKeyEvent
                                        val isOk = native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_CENTER ||
                                            native.keyCode == AndroidKeyEvent.KEYCODE_ENTER
                                        // Noble fork (Customise): moving this channel: Up/Down; OK or Back drops it.
                                        if (state.movingChannel != null) {
                                            if (native.action != AndroidKeyEvent.ACTION_DOWN) return@onPreviewKeyEvent true
                                            when (native.keyCode) {
                                                AndroidKeyEvent.KEYCODE_DPAD_UP, AndroidKeyEvent.KEYCODE_DPAD_DOWN -> {
                                                    viewModel.moveChannel(if (native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_UP) -1 else 1)
                                                    val id = state.movingChannel
                                                    if (id != null) scope.launch {
                                                        withFrameNanos { }
                                                        withFrameNanos { }
                                                        tryFocus(channelRequester(id))
                                                    }
                                                }
                                                AndroidKeyEvent.KEYCODE_DPAD_CENTER, AndroidKeyEvent.KEYCODE_ENTER -> {
                                                    longPressed = true
                                                    viewModel.stopMovingChannel()
                                                }
                                                AndroidKeyEvent.KEYCODE_BACK -> viewModel.stopMovingChannel()
                                            }
                                            return@onPreviewKeyEvent true
                                        }
                                        when {
                                            isOk && native.action == AndroidKeyEvent.ACTION_DOWN -> {
                                                // Hold OK: the menu (From the start, Favourites).
                                                if (native.repeatCount > 0 && !longPressed) {
                                                    longPressed = true
                                                    holdMenu = channel
                                                }
                                                true
                                            }
                                            isOk && native.action == AndroidKeyEvent.ACTION_UP -> {
                                                if (!longPressed) {
                                                    // A programme later on: OK sets (or clears) a reminder. Now: watch.
                                                    val later = pickedProgramme(channel.id)
                                                    if (later != null) {
                                                        val set = LiveGuide.toggleReminder(channel, later)
                                                        Toast.makeText(
                                                            context,
                                                            context.getString(
                                                                if (set) R.string.noble_reminder_set else R.string.noble_reminder_cleared,
                                                                later.title
                                                            ),
                                                            Toast.LENGTH_SHORT
                                                        ).show()
                                                    } else {
                                                        okOnChannel(channel)
                                                    }
                                                }
                                                longPressed = false
                                                true
                                            }
                                            native.action != AndroidKeyEvent.ACTION_DOWN -> false
                                            native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_LEFT -> stepEarlier(channel)
                                            native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_RIGHT -> {
                                                stepLater(channel)
                                                true
                                            }
                                            native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_DOWN -> index == state.channels.lastIndex
                                            // Up from the top of the list: onto the categories.
                                            native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_UP && index == 0 -> focusGroups()
                                            else -> false
                                        }
                                    }
                            )
                        }
                        }
                    }
                    // Now line, over the rows (gone while looking later).
                    if (nowInView) Box(
                        Modifier
                            .padding(start = nowX - 1.dp, top = TimeHeaderHeight - 6.dp)
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(Cream)
                    )
                    if (nowInView) Box(
                        Modifier
                            .padding(start = nowX + 2.dp, top = TimeHeaderHeight)
                            .width(2.dp)
                            .fillMaxHeight()
                            .background(Cream.copy(alpha = 0.7f))
                    )
                    }
                }
        }
        if (fullScreen || zoomShowing) {
            val shown = state.preview
            val shownId = (shown as? LivePreview.Playing)?.channel?.id ?: (shown as? LivePreview.Tuning)?.channel?.id
                ?: (shown as? LivePreview.Failed)?.channel?.id
            LiveFullScreen(
                live = live,
                preview = shown,
                zoom = { zoom.value },
                from = previewBounds,
                origin = pageOrigin,
                number = null,
                focusRequester = fullScreenFocus,
                bannerKey = bannerKey,
                onZap = { step ->
                    val list = viewModel.uiState.value.channels
                    val at = list.indexOfFirst { it.id == shownId }
                    if (list.isNotEmpty()) {
                        val next = list[Math.floorMod((if (at < 0) 0 else at) + step, list.size)]
                        viewModel.previewChannel(next)
                        LiveChannels.onChannelStarted(next)
                        LiveChannels.countWatched(next)
                    }
                },
                onOk = {
                    bannerKey++
                    (viewModel.uiState.value.preview as? LivePreview.Failed)?.let { viewModel.previewChannel(it.channel) }
                },
                groups = state.groups,
                selectedGroup = state.selectedGroup,
                channels = state.channels,
                guideVersion = guideVersion,
                onPickGroup = { viewModel.selectGroup(it) },
                onPickChannel = { next ->
                    if (next.id != shownId) {
                        viewModel.previewChannel(next)
                        LiveChannels.onChannelStarted(next)
                        LiveChannels.countWatched(next)
                    }
                    bannerKey++
                },
                stripInitiallyOpen = previewStripOpen,
                onWatchFrom = { ch, programme, atSec -> viewModel.watchFrom(ch, programme, atSec) },
                onBackToLive = { ch -> viewModel.previewChannel(ch) },
                onToggleFavourite = { ch -> viewModel.toggleFavourite(ch) },
                onStripVisible = { ids -> viewModel.loadGuideFor(ids) },
                onNeedGuide = { ch -> viewModel.loadGuideForChannel(ch) },
                previewAudio = previewAudio,
                onMenu = {
                    // The full player (subtitles, audio tracks...), as before.
                    val p = viewModel.uiState.value.preview as? LivePreview.Playing
                    if (p != null && onWatchStream != null) {
                        fullScreen = false
                        fullScreenUp[0] = false
                        scope.launch { zoom.snapTo(0f) }
                        viewModel.onWatch(p.channel)
                        onWatchStream(p.channel, p.url, p.headers)
                    }
                }
            )
        }
        if (state.customising) {
            CustomiseHintBar(
                moving = state.movingGroup != null || state.movingChannel != null,
                vertical = true,
                modifier = Modifier.align(Alignment.TopEnd).padding(top = 22.dp, end = 120.dp)
            )
        }
        heldGroup?.let { group ->
            CustomiseMenu(
                title = group.name,
                hidden = group.key in state.hiddenGroups,
                onHide = {
                    heldGroup = null
                    groupOkHeld[0] = false
                    viewModel.setGroupHidden(group.key, true)
                },
                onShow = {
                    heldGroup = null
                    groupOkHeld[0] = false
                    viewModel.setGroupHidden(group.key, false)
                },
                onMove = {
                    heldGroup = null
                    groupOkHeld[0] = false
                    viewModel.startMovingGroup(group.key)
                },
                onDismiss = {
                    heldGroup = null
                    groupOkHeld[0] = false
                },
                customising = state.customising,
                anyHidden = state.hiddenGroups.isNotEmpty(),
                onShowHidden = {
                    heldGroup = null
                    groupOkHeld[0] = false
                    viewModel.setCustomising(true)
                }
            )
        }
        holdMenu?.let { channel ->
            val programme = remember(channel.id, guideVersion) { LiveGuide.restartable(channel.id) }
            LiveHoldMenu(
                channel = channel,
                programme = programme,
                favourite = remember(channel.id) { com.nuvio.tv.core.live.LiveChannels.isFavourite(channel.id) },
                nowSec = nowSec,
                hidden = channel.id in state.hiddenChannels,
                onHide = {
                    holdMenu = null
                    viewModel.setChannelHidden(channel.id, channel.id !in state.hiddenChannels)
                    focusChannels()
                },
                onMove = {
                    holdMenu = null
                    viewModel.startMovingChannel(channel.id)
                    scope.launch {
                        withFrameNanos { }
                        tryFocus(channelRequester(channel.id))
                    }
                },
                onFromStart = {
                    holdMenu = null
                    val url = programme?.let { LiveGuide.restartUrl(channel, it) }
                    if (programme != null && url != null) {
                        // Noble fork (25 Dec): plays here, full screen, in the same player as live (no reload on Back),
                        // and Left/Right skip back and on.
                        viewModel.playRecording(channel, programme, url)
                        enterFullScreen(channel)
                    }
                },
                onFavourite = {
                    holdMenu = null
                    val added = viewModel.toggleFavourite(channel)
                    Toast.makeText(
                        context,
                        context.getString(
                            if (added) R.string.noble_favourite_added else R.string.noble_favourite_removed,
                            channel.name
                        ),
                        Toast.LENGTH_SHORT
                    ).show()
                    focusChannels()
                },
                onDismiss = {
                    holdMenu = null
                    focusChannels()
                }
            )
        }
    }
}

/**
 * Noble fork: hold OK on a channel. From the start (focused) when the programme on now is under way and the provider
 * keeps a recording of it (Virgin's Startover), and Add to / Remove from Favourites. Back closes it.
 */
@Composable
private fun LiveHoldMenu(
    channel: LiveChannel,
    programme: com.nuvio.tv.core.live.Programme?,
    favourite: Boolean,
    nowSec: Long,
    onFromStart: () -> Unit,
    onFavourite: () -> Unit,
    onDismiss: () -> Unit,
    /** Noble fork (Customise everywhere): hide (or show) the channel in this group, or move it. */
    hidden: Boolean = false,
    onHide: (() -> Unit)? = null,
    onMove: (() -> Unit)? = null
) {
    val firstFocus = remember { FocusRequester() }
    LaunchedEffect(channel.id) { runCatching { firstFocus.requestFocus() } }
    BackHandler { onDismiss() }
    // The menu opens while OK is still held. Letting go of that OK must not press the focused button, so OK only
    // counts once it has been let go and pressed again.
    var okArmed by remember { mutableStateOf(false) }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(androidx.compose.ui.graphics.Color(0x99000000))
            .onPreviewKeyEvent { event ->
                val native = event.nativeKeyEvent
                val isOk = native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_CENTER ||
                    native.keyCode == AndroidKeyEvent.KEYCODE_ENTER
                when {
                    !isOk || okArmed -> false
                    native.action == AndroidKeyEvent.ACTION_DOWN && native.repeatCount == 0 -> {
                        okArmed = true
                        false
                    }
                    else -> true // the held OK repeating, or its release
                }
            },
        contentAlignment = androidx.compose.ui.Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .width(540.dp)
                .clip(androidx.compose.foundation.shape.RoundedCornerShape(20.dp))
                .background(androidx.compose.ui.graphics.Color(0xF20E0F14))
                .border(1.dp, androidx.compose.ui.graphics.Color.White.copy(alpha = 0.16f), androidx.compose.foundation.shape.RoundedCornerShape(20.dp))
                .padding(horizontal = 28.dp, vertical = 24.dp)
        ) {
            if (programme != null) {
                val startedMin = ((nowSec - programme.start) / 60).coerceAtLeast(1)
                val clock = remember(programme.start) {
                    java.text.SimpleDateFormat("HH:mm", java.util.Locale.UK).format(java.util.Date(programme.start * 1000))
                }
                Text(
                    stringResource(R.string.noble_restart_started, clock, startedMin),
                    color = androidx.compose.ui.graphics.Color(0xFFFFC233),
                    fontSize = 14.sp,
                    fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold
                )
                Spacer(Modifier.height(6.dp))
            }
            Text(
                programme?.title ?: com.nuvio.tv.ui.screens.player.liveDisplayName(channel.name),
                color = androidx.compose.ui.graphics.Color.White,
                fontSize = 24.sp,
                fontWeight = androidx.compose.ui.text.font.FontWeight.Bold,
                maxLines = 2
            )
            if (programme != null) {
                Spacer(Modifier.height(4.dp))
                Text(
                    com.nuvio.tv.ui.screens.player.liveDisplayName(channel.name),
                    color = androidx.compose.ui.graphics.Color(0xFFC9CEDA),
                    fontSize = 15.sp,
                    maxLines = 1
                )
            }
            Spacer(Modifier.height(20.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                if (programme != null) {
                    RestartButton(
                        text = stringResource(R.string.noble_restart_from_start),
                        icon = androidx.compose.material.icons.Icons.Filled.Replay,
                        modifier = Modifier.focusRequester(firstFocus),
                        onClick = onFromStart
                    )
                }
                RestartButton(
                    text = stringResource(if (favourite) R.string.noble_hold_favourite_remove else R.string.noble_hold_favourite_add),
                    icon = if (favourite) androidx.compose.material.icons.Icons.Filled.Star else androidx.compose.material.icons.Icons.Outlined.StarOutline,
                    modifier = if (programme == null) Modifier.focusRequester(firstFocus) else Modifier,
                    onClick = onFavourite
                )
            }
            if (onHide != null || onMove != null) {
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (onHide != null) RestartButton(
                        text = if (hidden) "Show" else "Hide",
                        icon = if (hidden) androidx.compose.material.icons.Icons.Filled.Visibility else androidx.compose.material.icons.Icons.Filled.VisibilityOff,
                        onClick = onHide
                    )
                    if (onMove != null) RestartButton(
                        text = "Move",
                        icon = androidx.compose.material.icons.Icons.Filled.SwapVert,
                        onClick = onMove
                    )
                }
            }
        }
    }
}

@Composable
private fun RestartButton(
    text: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    var focused by remember { mutableStateOf(false) }
    val shape = androidx.compose.foundation.shape.RoundedCornerShape(24.dp)
    Row(
        modifier = modifier
            .height(48.dp)
            .onFocusChanged { focused = it.isFocused }
            .clip(shape)
            .background(if (focused) androidx.compose.ui.graphics.Color(0xFFE6E9F0) else androidx.compose.ui.graphics.Color(0x1FFFFFFF), shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 22.dp),
        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
    ) {
        androidx.tv.material3.Icon(
            icon,
            contentDescription = null,
            tint = if (focused) androidx.compose.ui.graphics.Color(0xFF0B0C12) else androidx.compose.ui.graphics.Color(0xFFE6E6E6),
            modifier = Modifier.size(22.dp)
        )
        Spacer(Modifier.width(10.dp))
        Text(
            text,
            color = if (focused) androidx.compose.ui.graphics.Color(0xFF0B0C12) else androidx.compose.ui.graphics.Color(0xFFE6E6E6),
            fontSize = 17.sp,
            fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold
        )
    }
}

/** A part's heading in the guide (Top 5 leagues, UK Entertainment, ...). */
@Composable
private fun SectionHeading(title: String) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(start = 4.dp, top = 10.dp, bottom = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(width = 3.dp, height = 14.dp).clip(RoundedCornerShape(2.dp)).background(Cream.copy(alpha = 0.6f)))
        Spacer(Modifier.width(8.dp))
        Text(title, color = Soft, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.3.sp)
    }
}

private val ChannelLabelWidth = 88.dp
/** Noble fork (25 Dec): the preview's height (16:9, about half the screen wide). */
private val PreviewHeight = 236.dp
private val CellGap = 8.dp
private val TimeHeaderHeight = 26.dp
private const val GuideWindowSec = 2 * 60 * 60L
private const val HalfHourSec = 30 * 60L
/** How far ahead Right goes in the guide. */
private const val GuideAheadSec = 12 * 60 * 60L

/** The guide starts at the last half hour. */
private fun guideWindowStart(nowSec: Long): Long = nowSec - Math.floorMod(nowSec, 30 * 60L)

@Composable
private fun TimeHeader(windowStart: Long, dpPerSec: androidx.compose.ui.unit.Dp, nowSec: Long, later: Boolean) {
    Box(Modifier.fillMaxWidth().height(TimeHeaderHeight)) {
        for (slot in 0 until 4) {
            val at = windowStart + slot * HalfHourSec
            Text(
                // Past midnight the day shows too (Tue 01:00).
                if (dayOf(at) != dayOf(nowSec)) "${dayText(at)} ${clockText(at)}" else clockText(at),
                color = if (later) Soft else Muted,
                fontSize = 11.sp,
                modifier = Modifier.padding(start = ChannelLabelWidth + CellGap + dpPerSec * (slot * HalfHourSec.toFloat()))
            )
        }
        if (later) {
            // Where the guide is now, and the way back.
            Text(
                stringResource(R.string.noble_live_back_to_now),
                color = Muted,
                fontSize = 11.sp,
                modifier = Modifier.padding(start = 4.dp)
            )
        }
    }
}

private fun dayOf(epochSec: Long) =
    java.time.Instant.ofEpochSecond(epochSec).atZone(java.time.ZoneId.systemDefault()).toLocalDate()

private fun dayText(epochSec: Long): String =
    java.time.Instant.ofEpochSecond(epochSec).atZone(java.time.ZoneId.systemDefault())
        .format(java.time.format.DateTimeFormatter.ofPattern("EEE"))

@Composable
internal fun LiveClock(modifier: Modifier) {
    var now by remember { mutableStateOf(clockText(System.currentTimeMillis() / 1000)) }
    LaunchedEffect(Unit) {
        while (true) {
            now = clockText(System.currentTimeMillis() / 1000)
            delay(15_000)
        }
    }
    Text(now, color = Highlight, fontSize = 18.sp, fontWeight = FontWeight.Medium, modifier = modifier)
}

/** A category pill. Focus: gold; the category shown (not in focus): frosted white. */
@Composable
private fun GroupItem(name: String, selected: Boolean, modifier: Modifier) {
    var focused by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(13.dp)
    Box(
        modifier = modifier
            .height(26.dp)
            .onFocusChanged { focused = it.isFocused }
            .clip(shape)
            .background(
                when {
                    focused -> Yellow.copy(alpha = 0.22f)
                    selected -> Frost
                    else -> Color.Transparent
                }
            )
            .border(
                if (focused) 2.dp else 1.dp,
                when {
                    focused -> Yellow
                    selected -> FrostEdge
                    else -> Cream.copy(alpha = 0.22f)
                },
                shape
            )
            .focusable()
            .padding(horizontal = 11.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            name,
            color = if (focused || selected) Color.White else Color(0xFFD8DCEB),
            fontSize = 11.sp,
            fontWeight = if (selected || focused) FontWeight.SemiBold else FontWeight.Normal,
            maxLines = 1
        )
    }
}

/** Noble fork (25 Dec): a channel's logo on a frosted tile; its name where the channel has no logo. */
@Composable
internal fun LogoTile(channel: LiveChannel, modifier: Modifier, focused: Boolean = false, nameSize: androidx.compose.ui.unit.TextUnit = 10.sp) {
    val shape = RoundedCornerShape(7.dp)
    Box(
        modifier = modifier
            .clip(shape)
            .background(
                androidx.compose.ui.graphics.Brush.verticalGradient(
                    listOf(Color.White.copy(alpha = 0.16f), Color.White.copy(alpha = 0.08f))
                )
            )
            .border(if (focused) 2.dp else 1.dp, if (focused) Yellow else Color.White.copy(alpha = 0.18f), shape),
        contentAlignment = Alignment.Center
    ) {
        val logoUrl = remember(channel.logo, channel.poster) { liveLogoUrl(channel) }
        var failed by remember(logoUrl) { mutableStateOf(logoUrl == null) }
        if (!failed) {
            AsyncImage(
                model = logoUrl,
                contentDescription = liveName(channel.name),
                contentScale = androidx.compose.ui.layout.ContentScale.Fit,
                onError = { failed = true },
                modifier = Modifier.fillMaxWidth(0.84f).fillMaxHeight(0.74f)
            )
        } else {
            Text(
                liveName(channel.name),
                color = Color.White,
                fontSize = nameSize,
                fontWeight = FontWeight.Medium,
                maxLines = 2,
                lineHeight = nameSize * 1.15f,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 6.dp)
            )
        }
    }
}

/**
 * The channel's logo. Noble fork: our IPTV addon sends no logo field; its channel poster (/channel.svg) is a whole
 * picture, and the same address as /channel-logo.svg is the bare logo (addon 1.16.0). Saved favourites and recents
 * keep the poster too, so they get it as well.
 */
/** A saved channel (last watched, favourites) can lack its picture: take it from the loaded list when it's there. */
internal fun withArt(channel: LiveChannel, loaded: List<LiveChannel>): LiveChannel =
    if (liveLogoUrl(channel) != null) channel
    else loaded.firstOrNull { it.id == channel.id && liveLogoUrl(it) != null }
        ?: LiveChannels.find(channel.id)?.takeIf { liveLogoUrl(it) != null }
        ?: channel

internal fun liveLogoUrl(channel: LiveChannel): String? =
    channel.logo?.takeIf { it.isNotBlank() }
        ?: channel.poster?.takeIf { "/channel.svg?" in it }?.replace("/channel.svg?", "/channel-logo.svg?")

/** A remote key, drawn as a small outlined chip, and what it does. */
@Composable
private fun KeyHint(key: String, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            key,
            color = Soft,
            fontSize = 8.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier
                .border(1.dp, Cream.copy(alpha = 0.5f), RoundedCornerShape(4.dp))
                .padding(horizontal = 5.dp, vertical = 1.dp)
        )
        Spacer(Modifier.width(5.dp))
        Text(label, color = Soft, fontSize = 10.sp)
    }
}

@Composable
private fun NowPanel(
    channel: LiveChannel?,
    previewFocus: FocusRequester,
    onPreviewOk: () -> Unit,
    onPreviewDown: () -> Boolean,
    onPreviewLeft: () -> Boolean,
    previewChannelId: String?,
    picked: Programme?,
    pickedReminder: Boolean,
    preview: LivePreview,
    number: Int?,
    guideVersion: Int,
    live: LivePlayer,
    previewShowsVideo: Boolean,
    onPreviewPlaced: (androidx.compose.ui.geometry.Rect) -> Unit
) {
    Row(modifier = Modifier.fillMaxWidth().height(PreviewHeight)) {
        var previewFocused by remember { mutableStateOf(false) }
        Box(
            modifier = Modifier
                .size(width = PreviewHeight * 16f / 9f, height = PreviewHeight)
                .onGloballyPositioned { onPreviewPlaced(it.boundsInWindow()) }
                .focusRequester(previewFocus)
                .onFocusChanged { previewFocused = it.isFocused }
                .onPreviewKeyEvent { event ->
                    val native = event.nativeKeyEvent
                    val isOk = native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_CENTER || native.keyCode == AndroidKeyEvent.KEYCODE_ENTER
                    when {
                        isOk && native.action == AndroidKeyEvent.ACTION_UP -> {
                            onPreviewOk()
                            true
                        }
                        isOk -> true
                        native.action != AndroidKeyEvent.ACTION_DOWN -> false
                        native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_DOWN -> onPreviewDown()
                        native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_LEFT -> onPreviewLeft()
                        native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_UP || native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_RIGHT -> true
                        else -> false
                    }
                }
                .focusable()
        ) {
            PreviewWindow(live = live, preview = preview, showVideo = previewShowsVideo, modifier = Modifier.fillMaxSize())
            Box(
                Modifier.fillMaxSize().border(
                    if (previewFocused) 3.dp else 1.dp,
                    if (previewFocused) Yellow else Color.White.copy(alpha = 0.22f),
                    RoundedCornerShape(12.dp)
                )
            )
            if (!previewFocused) {
                // What's playing, when it isn't the channel in focus.
                val playingName = when (preview) {
                    is LivePreview.Playing -> preview.channel.name
                    is LivePreview.Tuning -> preview.channel.name
                    else -> null
                }
                if (playingName != null && channel != null && previewChannelId != channel.id) {
                    Text(
                        liveName(playingName),
                        color = Color.White,
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .padding(8.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(Color.Black.copy(alpha = 0.6f))
                            .padding(horizontal = 7.dp, vertical = 3.dp)
                    )
                }
            }
        }
        Spacer(Modifier.width(20.dp))
        if (channel != null) Column(modifier = Modifier.weight(1f).fillMaxHeight()) {
            val (now, next) = remember(channel.id, guideVersion) { LiveGuide.nowAndNext(channel.id) }
            val name = liveName(channel.name)
            Row(verticalAlignment = Alignment.CenterVertically) {
                LogoTile(channel, Modifier.size(width = 110.dp, height = 55.dp), nameSize = 12.sp)
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(
                        name,
                        color = Muted,
                        fontSize = 10.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (previewChannelId == channel.id && preview is LivePreview.Playing) {
                        Text(stringResource(R.string.noble_live_watching_now), color = Soft, fontSize = 10.sp)
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            if (picked != null) {
                LaterDetails(picked, pickedReminder)
                return@Column
            }
            Text(
                now?.title ?: name,
                color = Color.White,
                fontSize = 22.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(4.dp))
            if (now != null) {
                Text(
                    "${clockText(now.start)} – ${clockText(now.end)} · ${stringResource(R.string.noble_live_left, minutesLeft(now))}",
                    color = Muted,
                    fontSize = 11.sp,
                    maxLines = 1
                )
                Spacer(Modifier.height(7.dp))
                ProgressBar(now, Modifier.fillMaxWidth())
                val restart = remember(channel.id, guideVersion) { LiveGuide.restartable(channel.id) }
                if (restart != null) {
                    // Noble fork: says that this one can start from the beginning (hold OK), only when the provider
                    // keeps the recording.
                    Spacer(Modifier.height(7.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        androidx.tv.material3.Icon(
                            androidx.compose.material.icons.Icons.Filled.Replay,
                            contentDescription = null,
                            tint = Soft,
                            modifier = Modifier.size(12.dp)
                        )
                        Spacer(Modifier.width(5.dp))
                        Text(
                            stringResource(R.string.noble_restart_available, ((LiveGuide.nowSec() - restart.start) / 60).coerceAtLeast(1)),
                            color = Soft,
                            fontSize = 10.sp,
                            maxLines = 1
                        )
                    }
                }
            } else {
                Text(stringResource(R.string.noble_live_no_guide), color = Muted, fontSize = 11.sp)
            }
            if (next != null) {
                Spacer(Modifier.height(8.dp))
                Row {
                    Text("${stringResource(R.string.noble_live_next)} ${clockText(next.start)}", color = Muted, fontSize = 10.sp)
                    Text(" · ${next.title}", color = Highlight, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Spacer(Modifier.weight(1f))
            Row {
                KeyHint("OK", stringResource(R.string.noble_live_preview_ok_full))
                Spacer(Modifier.width(13.dp))
                KeyHint("Hold OK", stringResource(R.string.noble_live_hint_options))
            }
        }
    }
}

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
private fun PreviewWindow(live: LivePlayer, preview: LivePreview, showVideo: Boolean, modifier: Modifier) {
    val buffering = live.buffering
    val playing = preview as? LivePreview.Playing
    Box(modifier = modifier.clip(RoundedCornerShape(12.dp)).background(Color(0xFF14161D))) {
        if (playing != null) {
            // A TextureView, not a SurfaceView: the picture is drawn in with the rest of the screen, so the TV
            // doesn't switch into HDR or another mode for a small preview. While full screen has the picture, this
            // one lets go of it.
            LiveVideo(live = live, active = showVideo, modifier = Modifier.fillMaxSize())
        }
        val failed = preview is LivePreview.Failed
        val tuning = preview is LivePreview.Tuning || (playing != null && buffering)
        if (tuning) {
            Column(modifier = Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                androidx.compose.material3.CircularProgressIndicator(
                    color = Cream,
                    trackColor = Color.White.copy(alpha = 0.18f),
                    strokeWidth = 3.dp,
                    modifier = Modifier.size(30.dp)
                )
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.noble_live_tuning), color = Soft, fontSize = 12.sp)
            }
        } else if (failed) {
            Text(
                stringResource(if ((preview as? LivePreview.Failed)?.stopped == true) R.string.noble_live_stopped else R.string.noble_live_preview_failed),
                color = Soft,
                fontSize = 12.sp,
                modifier = Modifier.align(Alignment.Center).padding(12.dp)
            )
        }
        // Noble fork (noble.22 test): live is shown quietly, a small red dot in the corner.
        if (playing != null && !buffering) {
            Box(
                Modifier
                    .padding(10.dp)
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(LiveRed.copy(alpha = 0.9f))
            )
        }
    }
}

@Composable
private fun ChannelRow(
    number: Int,
    channel: LiveChannel,
    playing: Boolean,
    guideVersion: Int,
    windowStart: Long,
    dpPerSec: androidx.compose.ui.unit.Dp,
    cursorSec: Long?,
    nowSec: Long,
    reminderKeys: Set<Pair<String, Long>>,
    modifier: Modifier
) {
    var focused by remember { mutableStateOf(false) }
    val windowEnd = windowStart + GuideWindowSec
    val programmes = remember(channel.id, guideVersion, windowStart) {
        LiveGuide.upcoming(channel.id).filter { it.end > windowStart && it.start < windowEnd }
    }
    val at = cursorSec ?: nowSec
    val restartable = remember(channel.id, guideVersion, nowSec / 60) { LiveGuide.restartable(channel.id) }
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(38.dp)
            .onFocusChanged { focused = it.isFocused }
            .focusable()
    ) {
        // Noble fork (25 Dec): the channel's logo (its name where there's none).
        LogoTile(channel, Modifier.width(ChannelLabelWidth).fillMaxHeight(), focused = focused)
        val cellStart = ChannelLabelWidth + CellGap
        if (programmes.isEmpty()) {
            // No guide: one plain block across; it plays like any other channel.
            GuideCell(
                title = liveName(channel.name),
                subtitle = stringResource(R.string.noble_live_no_guide_short) + if (focused) " · OK" else "",
                highlighted = focused,
                live = playing,
                modifier = Modifier.padding(start = cellStart).fillMaxWidth()
            )
        } else {
            programmes.forEach { p ->
                val from = maxOf(p.start, windowStart)
                val to = minOf(p.end, windowEnd)
                // A few minutes at the edge is too thin to read: left out (it shows once the guide moves on).
                if (to - from < 8 * 60 && !p.isOnAt(at)) return@forEach
                val isNow = p.isOnAt(nowSec)
                GuideCell(
                    title = p.title,
                    subtitle = if (p.start >= windowStart) "${clockText(p.start)} to ${clockText(p.end)}" else "to ${clockText(p.end)}",
                    highlighted = focused && p.isOnAt(at),
                    live = isNow && playing,
                    dim = !isNow && !p.isOnAt(at),
                    reminder = (channel.id to p.start) in reminderKeys,
                    restart = isNow && restartable?.start == p.start,
                    modifier = Modifier
                        .padding(start = cellStart + dpPerSec * (from - windowStart).toFloat())
                        .width((dpPerSec * (to - from).toFloat() - CellGap).coerceAtLeast(4.dp))
                )
            }
        }
    }
}

@Composable
private fun GuideCell(
    title: String,
    subtitle: String,
    highlighted: Boolean,
    live: Boolean,
    modifier: Modifier,
    dim: Boolean = false,
    reminder: Boolean = false,
    restart: Boolean = false
) {
    val shape = RoundedCornerShape(6.dp)
    Row(
        modifier = modifier
            .fillMaxHeight()
            .clip(shape)
            .background(
                when {
                    highlighted -> Yellow.copy(alpha = 0.20f)
                    dim -> Color.White.copy(alpha = 0.05f)
                    else -> Color.White.copy(alpha = 0.09f)
                }
            )
            .then(if (highlighted) Modifier.border(1.5.dp, Yellow.copy(alpha = 0.75f), shape) else Modifier)
            .padding(horizontal = 7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                title,
                color = Color.White,
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                subtitle,
                color = Muted,
                fontSize = 9.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (restart) {
            // Noble fork: this programme can be watched from the start (hold OK).
            Spacer(Modifier.width(4.dp))
            androidx.tv.material3.Icon(
                androidx.compose.material.icons.Icons.Filled.Replay,
                contentDescription = null,
                tint = Soft,
                modifier = Modifier.size(13.dp)
            )
        }
        if (reminder) {
            Spacer(Modifier.width(4.dp))
            androidx.tv.material3.Icon(
                androidx.compose.material.icons.Icons.Filled.NotificationsActive,
                contentDescription = null,
                tint = Soft,
                modifier = Modifier.size(13.dp)
            )
        }
        if (live) {
            Spacer(Modifier.width(6.dp))
            Box(Modifier.size(6.dp).clip(CircleShape).background(LiveRed))
            Spacer(Modifier.width(4.dp))
            Text("LIVE", color = LiveRed, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

/** The top panel while a later programme is picked: what it is, when, and the reminder. */
@Composable
private fun androidx.compose.foundation.layout.ColumnScope.LaterDetails(p: Programme, reminder: Boolean) {
    Text(p.title, color = Color.White, fontSize = 21.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    Spacer(Modifier.height(6.dp))
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(stringResource(R.string.noble_live_later), color = Highlight, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.width(8.dp))
        val today = dayOf(System.currentTimeMillis() / 1000)
        val day = if (dayOf(p.start) != today) "${dayText(p.start)} " else ""
        Text("$day${clockText(p.start)} to ${clockText(p.end)}", color = Muted, fontSize = 12.sp)
    }
    if (p.description.isNotBlank()) {
        Spacer(Modifier.height(6.dp))
        Text(p.description, color = Soft, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
    Spacer(Modifier.weight(1f))
    Row(verticalAlignment = Alignment.CenterVertically) {
        androidx.tv.material3.Icon(
            if (reminder) androidx.compose.material.icons.Icons.Filled.NotificationsActive
            else androidx.compose.material.icons.Icons.Outlined.NotificationsNone,
            contentDescription = null,
            tint = Highlight,
            modifier = Modifier.size(15.dp)
        )
        Spacer(Modifier.width(6.dp))
        Text(
            stringResource(if (reminder) R.string.noble_live_reminder_on else R.string.noble_live_ok_remind),
            color = Highlight,
            fontSize = 12.sp
        )
    }
}

@Composable
private fun ProgressBar(programme: Programme, modifier: Modifier) {
    val now = System.currentTimeMillis() / 1000
    val span = (programme.end - programme.start).coerceAtLeast(1)
    val fraction = ((now - programme.start).toFloat() / span).coerceIn(0f, 1f)
    Box(modifier.height(3.dp).clip(RoundedCornerShape(2.dp)).background(Color.White.copy(alpha = 0.2f))) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(fraction).background(Cream.copy(alpha = 0.8f)))
    }
}

private fun minutesLeft(programme: Programme): String {
    val left = ((programme.end - System.currentTimeMillis() / 1000) / 60).coerceAtLeast(0)
    return if (left >= 60) "${left / 60} h ${left % 60}" else "$left min"
}

internal fun clockText(epochSec: Long): String =
    java.time.Instant.ofEpochSecond(epochSec).atZone(java.time.ZoneId.systemDefault())
        .format(java.time.format.DateTimeFormatter.ofPattern("HH:mm"))

/** The channel's name without the addon's "LIVE ·" / "On now ·" lead-in. */
internal fun liveName(name: String): String = com.nuvio.tv.ui.screens.player.liveDisplayName(name)



/**
 * Noble fork: the preview's player, kept by the Live page rather than the preview window, so the same picture can
 * zoom out to full screen and back without tuning in again.
 */
@Stable
/** Noble fork: live watchdog timing (a frozen channel reconnects after LIVE_STALL_MS). */
private const val LIVE_WATCH_STEP_MS = 1_000L
private const val LIVE_STALL_MS = 8_000L

internal class LivePlayer(val player: ExoPlayer, val dataSource: DefaultHttpDataSource.Factory) {
    var buffering by mutableStateOf(true)
    /** Noble fork (23 Dec, screensaver on Live TV): playing or about to, so the screen must stay on. */
    var awake by mutableStateOf(false)
    /** Noble fork (25 Dec rewind): bumps when the sound tracks change, so the strip's Audio button redraws. */
    var tracksVersion by mutableStateOf(0)
    /** The view the picture is going to now; set only when it changes (setting it again restarted the output). */
    private var target: android.view.TextureView? = null

    fun attach(view: android.view.TextureView) {
        if (target === view) return
        target = view
        player.setVideoTextureView(view)
    }

    fun detach(view: android.view.TextureView) {
        if (target !== view) return
        target = null
        player.clearVideoTextureView(view)
    }
}

@Composable
internal fun rememberLivePlayer(
    preview: LivePreview,
    onError: (wasPlaying: Boolean) -> Unit,
    onReopenRecording: (atSec: Long) -> Unit = {},
    /** For the layout previews (tests) only: links aren't opened. */
    holdStreams: Boolean = false
): LivePlayer {
    val context = LocalContext.current
    val latestOnError = androidx.compose.runtime.rememberUpdatedState(onError)
    val latestReopen = androidx.compose.runtime.rememberUpdatedState(onReopenRecording)
    val latestPreview = androidx.compose.runtime.rememberUpdatedState(preview)
    /** Noble fork: reconnects of the recording playing, in a row (reset after a minute of good playing). */
    val recordingRetries = remember { intArrayOf(0) }
    /** The channel whose remembered sound track was put on already (once per channel start). */
    val audioApplied = remember { arrayOf<String?>(null) }
    val live = remember {
        val dataSource = DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true)
        // Noble fork (25 Dec): .ts read as the full player reads it (a wider search for its timestamps), so a
        // recording's length can be worked out and it can be skipped through.
        val extractors = androidx.media3.extractor.DefaultExtractorsFactory()
            .setTsExtractorTimestampSearchBytes(1500 * androidx.media3.extractor.ts.TsExtractor.TS_PACKET_SIZE)
        val player = ExoPlayer.Builder(context)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSource, extractors))
            .build()
            .apply {
                volume = 1f
                // The preview must never make the TV change mode (refresh rate or HDR): that showed as the panel
                // flickering and the guide's lines coming and going while moving between channels.
                videoChangeFrameRateStrategy = androidx.media3.common.C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_OFF
            }
        LivePlayer(player, dataSource)
    }
    val player = live.player
    // Noble fork: whether the current link got as far as playing (so a failure reads "stopped", not "didn't start").
    val playedThisLink = remember { booleanArrayOf(false) }
    DisposableEffect(live) {
        val listener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) playedThisLink[0] = true
                live.buffering = playbackState == Player.STATE_BUFFERING || playbackState == Player.STATE_IDLE
                live.awake = player.playWhenReady && playbackState != Player.STATE_IDLE && playbackState != Player.STATE_ENDED
            }

            // Noble fork (25 Dec): the channel starts on the sound track last picked on it.
            override fun onTracksChanged(tracks: androidx.media3.common.Tracks) {
                live.tracksVersion++
                val channelId = (latestPreview.value as? LivePreview.Playing)?.channel?.id ?: return
                if (audioApplied[0] == channelId) return
                val (language, name) = com.nuvio.tv.core.live.LiveAudioMemory.get(context, channelId) ?: return
                val groups = tracks.groups.filter { it.type == androidx.media3.common.C.TRACK_TYPE_AUDIO }
                if (groups.isEmpty()) return
                audioApplied[0] = channelId
                fun matches(f: androidx.media3.common.Format, byName: Boolean) =
                    if (byName) name != null && f.label == name
                    else language != null && f.language.equals(language, ignoreCase = true)
                for (byName in listOf(true, false)) {
                    for (group in groups) {
                        for (i in 0 until group.length) {
                            if (!matches(group.getTrackFormat(i), byName)) continue
                            if (group.isTrackSelected(i)) return
                            player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
                                .setOverrideForType(androidx.media3.common.TrackSelectionOverride(group.mediaTrackGroup, i))
                                .build()
                            return
                        }
                    }
                }
            }

            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
                live.awake = playWhenReady && player.playbackState != Player.STATE_IDLE && player.playbackState != Player.STATE_ENDED
            }

            override fun onPlayerError(error: PlaybackException) {
                // Noble fork (live freeze): fell behind the live window (a stall or a slow network) is not a dead
                // channel; jump back to the live edge on the same link instead of giving the channel up.
                if (error.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) {
                    runCatching {
                        player.seekToDefaultPosition()
                        player.prepare()
                    }
                    return
                }
                // Noble fork (25 Dec): a recording that fails part way reopens where it was (three times in a row).
                val rec = latestPreview.value as? LivePreview.Playing
                if (rec?.recording != null && playedThisLink[0] && recordingRetries[0] < 3) {
                    recordingRetries[0]++
                    android.util.Log.w("NobleLive", "Recording error: reopen ${recordingRetries[0]}")
                    latestReopen.value(rec.recordingOffsetSec + player.currentPosition.coerceAtLeast(0L) / 1000)
                    return
                }
                latestOnError.value(playedThisLink[0])
            }
        }
        player.addListener(listener)
        onDispose {
            player.removeListener(listener)
            runCatching { player.stop() }
            runCatching { player.release() }
        }
    }
    // Home button or screen off: the preview pauses, and carries on when the app comes back.
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, live) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> player.pause()
                Lifecycle.Event.ON_START -> if (player.mediaItemCount > 0) player.play()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    val playing = preview as? LivePreview.Playing
    LaunchedEffect(playing?.url, playing?.channel?.id, playing?.openId) {
        if (playing == null) {
            player.stop()
            player.clearMediaItems()
        } else if (holdStreams) {
            live.buffering = false
        } else {
            playedThisLink[0] = false
            if (playing.recording == null) recordingRetries[0] = 0
            if (audioApplied[0] != playing.channel.id) audioApplied[0] = null
            // A new channel: its own remembered track, and no override carried over from the last one.
            if (audioApplied[0] == null) {
                player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
                    .clearOverridesOfType(androidx.media3.common.C.TRACK_TYPE_AUDIO).build()
            }
            live.dataSource.setDefaultRequestProperties(playing.headers)
            player.setMediaItem(MediaItem.fromUri(playing.url))
            player.prepare()
            player.playWhenReady = true
            if (playing.recording != null) {
                // Noble fork (25 Dec TV test: a recording froze at 3 minutes and stayed frozen): its own watchdog. A
                // pause is left alone, and so is the programme's end; stuck for LIVE_STALL_MS, it reopens where it
                // was (three times in a row, then the usual error).
                val programme = playing.recording
                // Noble fork (25 Dec rewind): the recording starts on the minute; on to the second asked for.
                var skipPending = playing.recordingSkipMs > 0
                var skipWaitMs = 0L
                var lastPos = -1L
                var stuckMs = 0L
                var goodMs = 0L
                while (true) {
                    kotlinx.coroutines.delay(if (skipPending) 200L else LIVE_WATCH_STEP_MS)
                    if (skipPending && player.playbackState == Player.STATE_READY) {
                        skipPending = false
                        if (player.isCurrentMediaItemSeekable) runCatching { player.seekTo(playing.recordingSkipMs) }
                        continue
                    }
                    if (skipPending) {
                        skipWaitMs += 200L
                        if (skipWaitMs >= LIVE_STALL_MS) skipPending = false
                        continue
                    }
                    if (!player.playWhenReady) { stuckMs = 0L; continue }
                    val state = player.playbackState
                    val pos = player.currentPosition
                    val atSec = playing.recordingOffsetSec + pos / 1000
                    val moving = state == Player.STATE_READY && player.isPlaying && pos != lastPos
                    lastPos = pos
                    if (moving) {
                        stuckMs = 0L
                        goodMs += LIVE_WATCH_STEP_MS
                        if (goodMs >= 60_000L) recordingRetries[0] = 0
                        continue
                    }
                    if (state == Player.STATE_IDLE) { stuckMs = 0L; continue }
                    if (state == Player.STATE_ENDED && programme.start + atSec >= programme.end - 90) break
                    goodMs = 0L
                    stuckMs += LIVE_WATCH_STEP_MS
                    if (stuckMs < LIVE_STALL_MS && state != Player.STATE_ENDED) continue
                    stuckMs = 0L
                    if (recordingRetries[0] >= 3) {
                        android.util.Log.w("NobleLive", "Recording stall: 3 reopens failed, handing over")
                        latestOnError.value(true)
                        break
                    }
                    recordingRetries[0]++
                    android.util.Log.w("NobleLive", "Recording stall (state=$state) at ${atSec}s: reopen ${recordingRetries[0]}")
                    if (atSec - playing.recordingOffsetSec < 60) {
                        // Still near where this link starts: the same link again, at the same point where it can.
                        runCatching {
                            player.setMediaItem(MediaItem.fromUri(playing.url))
                            player.prepare()
                            if (pos > 0 && player.isCurrentMediaItemSeekable) player.seekTo(pos)
                            player.playWhenReady = true
                        }
                    } else {
                        latestReopen.value(atSec)
                        break
                    }
                }
                return@LaunchedEffect
            }
            // Noble fork (23 Dec, "reconnect when a live channel freezes"): a watchdog for this channel. The picture
            // stuck for LIVE_STALL_MS (buffering, or "playing" with the clock not moving, or the stream ended) means
            // the provider's connection dropped: reconnect to the same link. Three reconnects in a row without a
            // minute of good playing hand over to the usual error path (backup feed, then the error).
            var lastPos = -1L
            var stuckMs = 0L
            var goodMs = 0L
            var reconnects = 0
            while (true) {
                kotlinx.coroutines.delay(LIVE_WATCH_STEP_MS)
                if (!player.playWhenReady) { stuckMs = 0L; continue }
                val state = player.playbackState
                val pos = player.currentPosition
                val moving = state == Player.STATE_READY && player.isPlaying && pos != lastPos
                lastPos = pos
                if (moving) {
                    stuckMs = 0L
                    goodMs += LIVE_WATCH_STEP_MS
                    if (goodMs >= 60_000L) reconnects = 0
                    continue
                }
                if (state == Player.STATE_IDLE) { stuckMs = 0L; continue } // an error is being handled
                goodMs = 0L
                stuckMs += LIVE_WATCH_STEP_MS
                if (stuckMs < LIVE_STALL_MS && state != Player.STATE_ENDED) continue
                stuckMs = 0L
                if (reconnects >= 3) {
                    android.util.Log.w("NobleLive", "Live stall: 3 reconnects failed, handing over")
                    latestOnError.value(true)
                    break
                }
                reconnects++
                android.util.Log.w("NobleLive", "Live stall (state=$state): reconnect $reconnects")
                runCatching {
                    player.setMediaItem(MediaItem.fromUri(playing.url))
                    player.prepare()
                    player.playWhenReady = true
                }
            }
        }
    }
    return live
}

/** The picture, in a TextureView; [active] says whether this view has it now. */
@Composable
private fun LiveVideo(live: LivePlayer, active: Boolean, modifier: Modifier) {
    AndroidView(
        factory = { ctx ->
            android.view.TextureView(ctx).apply {
                isFocusable = false
                isFocusableInTouchMode = false
            }
        },
        update = { view ->
            if (active) live.attach(view)
            // Noble fork (23 Dec): the normal player keeps the screen on while it plays; this view never did, so the
            // TV's screensaver started during live TV.
            val keepOn = active && live.awake
            if (view.keepScreenOn != keepOn) view.keepScreenOn = keepOn
        },
        onRelease = { view -> live.detach(view) },
        modifier = modifier.focusProperties { canFocus = false }
    )
}

/**
 * Noble fork (noble.18 feedback): full screen is the preview grown to fill the screen, playing on without a break.
 * OK shows what's on, Back shrinks it back into the guide.
 *
 * Noble fork (25 Dec redesign): Up opens the channel strip along the bottom (Up and Down do nothing else). In the
 * strip, Left/Right move along the channels and OK switches; Up goes to the categories (Left/Right pick one) and Down
 * comes back to the channels; Back closes it. On channels the provider keeps, Left/Right move along the programme's timeline (see LiveRewind.kt).
 */
@Composable
private fun LiveFullScreen(
    live: LivePlayer,
    preview: LivePreview,
    zoom: () -> Float,
    from: androidx.compose.ui.geometry.Rect?,
    origin: androidx.compose.ui.geometry.Offset,
    number: Int?,
    focusRequester: FocusRequester,
    bannerKey: Int,
    onZap: (Int) -> Unit,
    onOk: () -> Unit,
    onMenu: () -> Unit,
    groups: List<LiveGroup> = emptyList(),
    selectedGroup: Int = 0,
    channels: List<LiveChannel> = emptyList(),
    guideVersion: Int = 0,
    onPickGroup: (Int) -> Unit = {},
    onPickChannel: (LiveChannel) -> Unit = {},
    /** Noble fork (25 Dec rewind): play [LiveChannel] from a second into a programme (the provider's recording). */
    onWatchFrom: (LiveChannel, Programme, Long) -> Unit = { _, _, _ -> },
    /** Back to live on the channel (from a recording, or after a long pause). */
    onBackToLive: (LiveChannel) -> Unit = {},
    /** Favourite on the strip's top row; true when it's now a favourite. */
    onToggleFavourite: (LiveChannel) -> Boolean = { false },
    /** The strip's channels on screen (by id), so their guide loads. */
    onStripVisible: (List<String>) -> Unit = {},
    /** The channel playing needs its guide (what's on now, for the timeline). */
    onNeedGuide: (LiveChannel) -> Unit = {},
    /** For the layout previews (tests): sound tracks to list, as there's no real stream. */
    previewAudio: List<String>? = null,
    /** For the layout previews (tests): open with the strip showing. */
    stripInitiallyOpen: Boolean = false
) {
    val context = LocalContext.current
    var stripOpen by remember { mutableStateOf(stripInitiallyOpen) }
    var stripOnCategories by remember { mutableStateOf(false) }
    // Noble fork (25 Dec rewind): the strip's top row (Audio, Favourite), above the categories.
    var stripOnTop by remember { mutableStateOf(false) }
    var topIndex by remember { mutableStateOf(0) }
    var audioOpen by remember { mutableStateOf(false) }
    var audioIndex by remember { mutableStateOf(0) }
    var audioList by remember { mutableStateOf<List<AudioChoice>>(emptyList()) }
    var favouriteVersion by remember { mutableStateOf(0) }
    var stripIndex by remember { mutableStateOf(0) }
    var stripGroup by remember { mutableStateOf(selectedGroup) }
    var stripTouch by remember { mutableStateOf(0) }
    fun playingIndex(): Int {
        val id = (preview as? LivePreview.Playing)?.channel?.id ?: (preview as? LivePreview.Tuning)?.channel?.id
            ?: (preview as? LivePreview.Failed)?.channel?.id
        return channels.indexOfFirst { it.id == id }.coerceAtLeast(0)
    }
    if (stripInitiallyOpen) LaunchedEffect(Unit) { stripIndex = playingIndex() }
    // The strip goes after 10 seconds without a key (not while the Audio list is open).
    LaunchedEffect(stripOpen, stripTouch, audioOpen) {
        if (stripOpen && !stripInitiallyOpen && !audioOpen) {
            delay(10_000)
            stripOpen = false
        }
    }
    LaunchedEffect(stripOpen) {
        if (!stripOpen) {
            audioOpen = false
            stripOnTop = false
        }
    }
    // A new category: its channels start at the first.
    LaunchedEffect(selectedGroup) {
        stripGroup = selectedGroup
        if (stripOnCategories) stripIndex = 0
    }
    // The window's own size (the configuration's screen size can leave a strip at the edge).
    val root = androidx.compose.ui.platform.LocalView.current.rootView
    val fullW = root.width.toFloat().coerceAtLeast(1f)
    val fullH = root.height.toFloat().coerceAtLeast(1f)
    val start = from ?: androidx.compose.ui.geometry.Rect(0f, 0f, fullW, fullH)
    val cornerPx = with(androidx.compose.ui.platform.LocalDensity.current) { 12.dp.toPx() }
    val zoomedIn by remember { androidx.compose.runtime.derivedStateOf { zoom() >= 1f } }
    val playing = preview as? LivePreview.Playing
    val channel = playing?.channel ?: (preview as? LivePreview.Tuning)?.channel ?: (preview as? LivePreview.Failed)?.channel

    // ── Noble fork (25 Dec rewind): the timeline, pause and LIVE ─────────────────────────────────────────────────
    val recording = playing?.recording
    LaunchedEffect(channel?.id) { channel?.let(onNeedGuide) }
    val keeps = remember(channel?.id, guideVersion) { channel != null && LiveGuide.keepsRecordings(channel.id) }
    val nowProgramme = remember(channel?.id, guideVersion) { channel?.let { LiveGuide.nowAndNext(it.id).first } }
    /** The programme the timeline spans: the recording playing, else the one on now. */
    val programme = recording ?: nowProgramme
    val canScrub = keeps && programme != null && preview !is LivePreview.Tuning
    var nowTick by remember { mutableStateOf(LiveGuide.nowSec()) }
    LaunchedEffect(Unit) {
        while (true) {
            nowTick = LiveGuide.nowSec()
            delay(1_000)
        }
    }
    var timelineOpen by remember { mutableStateOf(false) }
    var timelineTouch by remember { mutableStateOf(0) }
    /** Where the marker has been moved to (epoch seconds), not played yet. */
    var scrubTarget by remember { mutableStateOf<Long?>(null) }
    var scrubKey by remember { mutableStateOf(0) }
    var scrubTaps by remember { mutableStateOf(0) }
    var paused by remember { mutableStateOf(false) }
    var pausedAtSec by remember { mutableStateOf(0L) }
    var pausedAtMs by remember { mutableStateOf(0L) }
    val okHeld = remember { booleanArrayOf(false) }
    val backHandled = remember { booleanArrayOf(false) }
    /** Where it's playing, in epoch seconds: in a recording, the programme's start plus how far in; live, now. */
    fun positionSec(): Long {
        val rec = (preview as? LivePreview.Playing)?.recording ?: return LiveGuide.nowSec()
        val p = preview as LivePreview.Playing
        return rec.start + p.recordingOffsetSec + live.player.currentPosition.coerceAtLeast(0L) / 1000
    }
    // A new link (a channel, a point picked, back to live): playing, and nothing picked.
    LaunchedEffect(playing?.url, playing?.openId, channel?.id) {
        paused = false
        scrubTarget = null
        scrubTaps = 0
    }
    // The timeline goes 4 seconds after the last key, unless it's paused or the marker is moving.
    LaunchedEffect(timelineOpen, timelineTouch, paused, scrubTarget) {
        if (timelineOpen && !paused && scrubTarget == null) {
            delay(4_000)
            timelineOpen = false
        }
    }
    /** Plays from [target] (epoch seconds): live when it's at now, else the recording from there. */
    fun playFrom(target: Long) {
        val ch = channel ?: return
        val prog = programme ?: return
        scrubTarget = null
        scrubTaps = 0
        paused = false
        timelineTouch++
        val now = LiveGuide.nowSec()
        if (target >= now - LiveEdgeSec) {
            if (recording != null || preview is LivePreview.Failed) onBackToLive(ch) else live.player.play()
            return
        }
        val t = target.coerceIn(prog.start, minOf(now - 60, prog.end - 60).coerceAtLeast(prog.start))
        val p = preview as? LivePreview.Playing
        val rec = p?.recording
        if (rec != null && rec == prog) {
            // Where the player can skip through what it has, it does; otherwise the recording opens from there.
            val linkStart = rec.start + p.recordingOffsetSec
            val player = live.player
            val lengthSec = player.duration.takeIf { it > 0 }?.div(1000) ?: 0L
            if (player.isCurrentMediaItemSeekable && lengthSec > 0 && t >= linkStart && t <= linkStart + lengthSec - 5) {
                android.util.Log.i("NobleLive", "Timeline: seek to ${(t - rec.start) / 60} min")
                runCatching {
                    player.seekTo((t - linkStart) * 1000)
                    player.play()
                }
                return
            }
        }
        onWatchFrom(ch, prog, t - prog.start)
    }
    fun togglePause() {
        val ch = channel ?: return
        val p = preview as? LivePreview.Playing ?: return
        val now = System.currentTimeMillis()
        if (!paused) {
            pausedAtSec = positionSec()
            pausedAtMs = now
            paused = true
            timelineOpen = true
            runCatching { live.player.pause() }
            return
        }
        val awaySec = (now - pausedAtMs) / 1000
        paused = false
        timelineTouch++
        when {
            // Live on a channel with recordings: carry on from the second it paused, from the recording.
            p.recording == null && canScrub && awaySec > 15 && programme != null -> onWatchFrom(ch, programme, pausedAtSec - programme.start)
            // Live with no recordings: a short pause carries on; a long one goes back to live.
            p.recording == null && awaySec > 20 -> onBackToLive(ch)
            // A recording the player can't skip through: reopened where it paused, after a long pause.
            p.recording != null && awaySec > 30 && !live.player.isCurrentMediaItemSeekable ->
                onWatchFrom(ch, p.recording, pausedAtSec - p.recording.start)
            else -> runCatching { live.player.play() }
        }
    }
    // The marker stops: about a second after the last tap, it plays from there.
    LaunchedEffect(scrubKey) {
        val target = scrubTarget ?: return@LaunchedEffect
        delay(1_000)
        if (scrubTarget == target) playFrom(target)
    }
    // Leaving full screen while paused: the picture plays on in the guide.
    DisposableEffect(Unit) { onDispose { if (paused) runCatching { live.player.play() } } }

    // Audio and Favourite on the strip's top row.
    val audioLabel = remember(live.tracksVersion, playing?.url, previewAudio) {
        if (previewAudio != null) previewAudio.firstOrNull()
        else audioChoices(context, live, channel?.id).firstOrNull { it.selected }?.label
    }
    val isFavourite = remember(channel?.id, favouriteVersion) { channel != null && LiveChannels.isFavourite(channel.id) }
    fun openAudio() {
        audioList = previewAudio?.mapIndexed { i, label -> AudioChoice(label, i == 0) {} }
            ?: audioChoices(context, live, channel?.id)
        audioIndex = audioList.indexOfFirst { it.selected }.coerceAtLeast(0)
        audioOpen = true
    }
    var audioAnchor by remember { mutableStateOf<androidx.compose.ui.geometry.Rect?>(null) }
    var screenTopLeft by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }

    Box(
        modifier = Modifier
            // noble.20: laid out once at full size and grown with a layer (scale and move), read only while drawing.
            // noble.19 resized it every frame, which redrew the video at each new size and made the zoom stutter.
            .layout { measurable, constraints ->
                val placeable = measurable.measure(
                    androidx.compose.ui.unit.Constraints.fixed(fullW.toInt(), fullH.toInt())
                )
                // Noble fork (23 Dec, black strip on the right): this layer is the window's size but sits inside the
                // Live page, which is smaller. Reporting the window's size made Compose centre the oversized layer,
                // moving the video left by half the difference on top of -origin. Report the page's own size and
                // place the window-sized video at the window's corner.
                layout(constraints.constrainWidth(placeable.width), constraints.constrainHeight(placeable.height)) {
                    placeable.place(-origin.x.toInt(), -origin.y.toInt())
                }
            }
            .graphicsLayer {
                val z = zoom()
                fun lerp(a: Float, b: Float) = a + (b - a) * z
                val sx = lerp(start.width, fullW) / fullW
                val sy = lerp(start.height, fullH) / fullH
                transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0f, 0f)
                scaleX = sx
                scaleY = sy
                translationX = lerp(start.left, 0f)
                translationY = lerp(start.top, 0f)
                val r = cornerPx * (1f - z) / sx.coerceAtLeast(0.01f)
                shape = RoundedCornerShape(r)
                clip = true
            }
            .background(Color.Black)
            .onGloballyPositioned { screenTopLeft = it.positionInWindow() }
            .focusRequester(focusRequester)
            .onPreviewKeyEvent { event ->
                val native = event.nativeKeyEvent
                val isOk = native.keyCode == AndroidKeyEvent.KEYCODE_DPAD_CENTER || native.keyCode == AndroidKeyEvent.KEYCODE_ENTER
                val code = native.keyCode
                val down = native.action == AndroidKeyEvent.ACTION_DOWN
                val held = down && (native.repeatCount > 0 || native.isLongPress)
                if (stripOpen) {
                    stripTouch++
                    // The Audio list: Up/Down move, OK picks, Back closes it (the strip stays).
                    if (audioOpen) {
                        when {
                            code == AndroidKeyEvent.KEYCODE_BACK -> if (!down) audioOpen = false
                            isOk -> if (!down) {
                                audioList.getOrNull(audioIndex)?.pick?.invoke()
                                audioOpen = false
                            }
                            !down -> Unit
                            code == AndroidKeyEvent.KEYCODE_DPAD_UP -> audioIndex = (audioIndex - 1).coerceAtLeast(0)
                            code == AndroidKeyEvent.KEYCODE_DPAD_DOWN ->
                                audioIndex = (audioIndex + 1).coerceAtMost((audioList.size - 1).coerceAtLeast(0))
                            else -> Unit
                        }
                        return@onPreviewKeyEvent true
                    }
                    // The strip: Back closes it; OK on a channel switches to it.
                    if (code == AndroidKeyEvent.KEYCODE_BACK) {
                        if (!down) stripOpen = false
                        return@onPreviewKeyEvent true
                    }
                    if (isOk) {
                        if (!down) {
                            when {
                                stripOnTop && topIndex == 0 -> openAudio()
                                stripOnTop -> {
                                    channel?.let { onToggleFavourite(it) }
                                    favouriteVersion++
                                }
                                stripOnCategories -> stripOnCategories = false
                                else -> {
                                    channels.getOrNull(stripIndex)?.let { onPickChannel(it) }
                                    stripOpen = false
                                }
                            }
                        }
                        return@onPreviewKeyEvent true
                    }
                    if (!down) return@onPreviewKeyEvent true
                    when (code) {
                        AndroidKeyEvent.KEYCODE_DPAD_LEFT, AndroidKeyEvent.KEYCODE_DPAD_RIGHT -> {
                            val step = if (code == AndroidKeyEvent.KEYCODE_DPAD_LEFT) -1 else 1
                            if (stripOnTop) {
                                topIndex = (topIndex + step).coerceIn(0, 1)
                            } else if (stripOnCategories) {
                                val to = (stripGroup + step).coerceIn(0, (groups.size - 1).coerceAtLeast(0))
                                if (to != stripGroup) {
                                    stripGroup = to
                                    onPickGroup(to)
                                }
                            } else {
                                stripIndex = (stripIndex + step).coerceIn(0, (channels.size - 1).coerceAtLeast(0))
                            }
                        }
                        AndroidKeyEvent.KEYCODE_DPAD_UP -> when {
                            stripOnTop -> Unit
                            stripOnCategories || groups.isEmpty() -> {
                                stripOnCategories = false
                                stripOnTop = true
                                topIndex = 0
                            }
                            else -> stripOnCategories = true
                        }
                        AndroidKeyEvent.KEYCODE_DPAD_DOWN -> when {
                            stripOnTop -> {
                                stripOnTop = false
                                stripOnCategories = groups.isNotEmpty()
                            }
                            stripOnCategories -> {
                                stripOnCategories = false
                                stripIndex = stripIndex.coerceIn(0, (channels.size - 1).coerceAtLeast(0))
                            }
                            else -> Unit
                        }
                        AndroidKeyEvent.KEYCODE_CHANNEL_UP -> onZap(-1)
                        AndroidKeyEvent.KEYCODE_CHANNEL_DOWN -> onZap(1)
                        else -> return@onPreviewKeyEvent false
                    }
                    return@onPreviewKeyEvent true
                }
                when {
                    // OK: plays from the marker when it's moving; otherwise pauses and plays on. Held: nothing.
                    isOk && held -> {
                        okHeld[0] = true
                        true
                    }
                    isOk && down -> true
                    isOk -> {
                        if (okHeld[0]) {
                            okHeld[0] = false
                        } else {
                            val target = scrubTarget
                            when {
                                target != null -> playFrom(target)
                                preview is LivePreview.Failed -> onOk()
                                playing != null -> togglePause()
                                else -> onOk()
                            }
                        }
                        true
                    }
                    code == AndroidKeyEvent.KEYCODE_MENU && native.action == AndroidKeyEvent.ACTION_UP -> {
                        onMenu()
                        true
                    }
                    // Back closes the timeline first (the marker goes back to where it's playing), then leaves.
                    code == AndroidKeyEvent.KEYCODE_BACK -> {
                        if (down && native.repeatCount == 0) backHandled[0] = timelineOpen && !paused
                        if (backHandled[0]) {
                            if (!down) {
                                backHandled[0] = false
                                scrubTarget = null
                                scrubTaps = 0
                                timelineOpen = false
                            }
                            true
                        } else {
                            false
                        }
                    }
                    !down -> true
                    // Up: the channel strip, on the channel playing.
                    code == AndroidKeyEvent.KEYCODE_DPAD_UP -> {
                        if (zoomedIn) {
                            scrubTarget = null
                            scrubTaps = 0
                            timelineOpen = false
                            stripIndex = playingIndex()
                            stripGroup = selectedGroup
                            stripOnCategories = false
                            stripOnTop = false
                            stripOpen = true
                        }
                        true
                    }
                    // The remote's channel buttons still change channel.
                    code == AndroidKeyEvent.KEYCODE_CHANNEL_UP -> {
                        onZap(-1)
                        true
                    }
                    code == AndroidKeyEvent.KEYCODE_CHANNEL_DOWN -> {
                        onZap(1)
                        true
                    }
                    // Channels the provider keeps: Left/Right move the marker (faster the more you tap); held, it
                    // goes to the start (Left) or LIVE (Right). Nothing loads until it stops. Other channels: nothing.
                    code == AndroidKeyEvent.KEYCODE_DPAD_LEFT || code == AndroidKeyEvent.KEYCODE_DPAD_RIGHT -> {
                        val prog = programme
                        if (canScrub && prog != null) {
                            val back = code == AndroidKeyEvent.KEYCODE_DPAD_LEFT
                            val now = LiveGuide.nowSec()
                            timelineOpen = true
                            timelineTouch++
                            if (held) {
                                val to = if (back) prog.start else now
                                if (scrubTarget != to) {
                                    scrubTarget = to
                                    scrubKey++
                                }
                            } else {
                                scrubTaps++
                                val step = when {
                                    scrubTaps <= 3 -> 30L
                                    scrubTaps <= 8 -> 60L
                                    else -> 120L
                                }
                                val from = scrubTarget ?: if (paused) pausedAtSec else positionSec()
                                scrubTarget = (from + if (back) -step else step).coerceIn(prog.start, maxOf(prog.start, now))
                                scrubKey++
                            }
                        }
                        true
                    }
                    // Down (and anything else) does nothing; nothing but Back leaves full screen.
                    code == AndroidKeyEvent.KEYCODE_DPAD_DOWN -> true
                    else -> false
                }
            }
            .focusable()
    ) {
        if (playing != null) LiveVideo(live = live, active = true, modifier = Modifier.fillMaxSize())
        val tuning = preview is LivePreview.Tuning || (playing != null && live.buffering && !paused)
        if (tuning) {
            androidx.compose.material3.CircularProgressIndicator(
                color = Cream,
                trackColor = Color.White.copy(alpha = 0.18f),
                strokeWidth = 3.dp,
                modifier = Modifier.align(Alignment.Center).size(40.dp)
            )
        } else if (preview is LivePreview.Failed) {
            Text(
                stringResource(if ((preview as? LivePreview.Failed)?.stopped == true) R.string.noble_live_stopped else R.string.noble_live_preview_failed),
                color = Soft,
                fontSize = 16.sp,
                modifier = Modifier.align(Alignment.Center)
            )
        }
        // What's on: for a few seconds on the way in and after a channel change.
        var bannerShown by remember { mutableStateOf(true) }
        LaunchedEffect(bannerKey, channel?.id) {
            bannerShown = true
            delay(4_000)
            bannerShown = false
        }
        val bannerAlpha by androidx.compose.animation.core.animateFloatAsState(
            if (bannerShown && zoomedIn && !stripOpen && !timelineOpen) 1f else 0f,
            androidx.compose.animation.core.tween(220),
            label = "banner"
        )
        if (channel != null && bannerAlpha > 0f) {
            val (now, next) = remember(channel.id, bannerKey) { LiveGuide.nowAndNext(channel.id) }
            Column(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .fillMaxWidth()
                    .graphicsLayer { alpha = bannerAlpha }
                    .background(
                        androidx.compose.ui.graphics.Brush.verticalGradient(
                            0f to Color.Transparent,
                            1f to Color.Black.copy(alpha = 0.85f)
                        )
                    )
                    .padding(start = 48.dp, end = 48.dp, top = 60.dp, bottom = 32.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (number != null) {
                        Text("$number", color = Yellow, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.width(12.dp))
                    }
                    Text(
                        liveName(channel.name),
                        color = Color.White,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (now != null) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "${clockText(now.start)} - ${clockText(now.end)}  ${now.title}",
                        color = Color.White,
                        fontSize = 15.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (next != null) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        "${stringResource(R.string.noble_live_next)} ${clockText(next.start)}  ${next.title}",
                        color = Soft,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
        if (timelineOpen && zoomedIn && !stripOpen && channel != null) {
            LiveTimelinePanel(
                channel = withArt(channel, channels),
                programme = programme,
                positionSec = remember(nowTick, playing?.url, playing?.openId) { positionSec() },
                targetSec = scrubTarget,
                nowSec = nowTick,
                paused = paused,
                pausedAtSec = pausedAtSec,
                canScrub = canScrub,
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
        if (stripOpen && zoomedIn) {
            ChannelStrip(
                channels = channels,
                groups = groups,
                selectedGroup = stripGroup,
                index = stripIndex,
                onCategories = stripOnCategories,
                playingId = channel?.id,
                current = channel?.let { withArt(it, channels) },
                guideVersion = guideVersion,
                topFocus = if (stripOnTop) topIndex else -1,
                audioLabel = audioLabel,
                audioOpen = audioOpen,
                isFavourite = isFavourite,
                onAudioPlaced = { audioAnchor = it },
                onVisible = onStripVisible,
                modifier = Modifier.align(Alignment.BottomCenter)
            )
            val anchor = audioAnchor
            if (audioOpen && anchor != null) {
                val density = androidx.compose.ui.platform.LocalDensity.current
                val gap = with(density) { 8.dp.roundToPx() }
                AudioList(
                    choices = audioList,
                    focusedIndex = audioIndex,
                    modifier = Modifier.layout { measurable, constraints ->
                        val p = measurable.measure(constraints.copy(minWidth = 0, minHeight = 0))
                        layout(p.width, p.height) {
                            // Just above the Audio button, lined up with its left edge.
                            p.place(
                                (anchor.left - screenTopLeft.x).toInt(),
                                (anchor.top - screenTopLeft.y).toInt() - p.height - gap
                            )
                        }
                    }
                )
            }
        }
    }
}

/**
 * Noble fork (25 Dec redesign, signed off): the channel strip over the picture in full screen. What's on at the top,
 * the categories as pills, and the category's channels as logo tiles with what's on and how far through. Gold marks
 * only what has focus; the category shown and the channel playing are frosted white.
 *
 * Noble fork (25 Dec rewind): Audio and Favourite on the top row (Up from the categories). Every tile keeps the same
 * height, with or without a programme, and the guide loads for the tiles on screen (it only loaded for the rows in the
 * Live screen's guide, so channels further along showed nothing).
 */
@Composable
private fun ChannelStrip(
    channels: List<LiveChannel>,
    groups: List<LiveGroup>,
    selectedGroup: Int,
    index: Int,
    onCategories: Boolean,
    playingId: String?,
    current: LiveChannel?,
    guideVersion: Int,
    /** The top row's button in focus: 0 Audio, 1 Favourite; -1 none. */
    topFocus: Int = -1,
    audioLabel: String? = null,
    audioOpen: Boolean = false,
    isFavourite: Boolean = false,
    onAudioPlaced: (androidx.compose.ui.geometry.Rect) -> Unit = {},
    onVisible: (List<String>) -> Unit = {},
    modifier: Modifier
) {
    val pillState = rememberLazyListState()
    val tileState = rememberLazyListState()
    LaunchedEffect(selectedGroup) { runCatching { pillState.animateScrollToItem((selectedGroup - 2).coerceAtLeast(0)) } }
    LaunchedEffect(index, channels) { runCatching { tileState.animateScrollToItem((index - 2).coerceAtLeast(0)) } }
    // The guide for the tiles on screen, once the row rests.
    LaunchedEffect(tileState, channels) {
        androidx.compose.runtime.snapshotFlow {
            tileState.layoutInfo.visibleItemsInfo.mapNotNull { it.key as? String }
        }
            .distinctUntilChanged()
            .debounce(200)
            .collect { onVisible(it) }
    }
    Column(
        modifier = modifier
            .padding(start = 24.dp, end = 24.dp, bottom = 20.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Color(0xF00E1748))
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(18.dp))
            .padding(start = 17.dp, end = 17.dp, top = 15.dp, bottom = 15.dp)
    ) {
        if (current != null) {
            val now = remember(current.id, guideVersion) { LiveGuide.nowAndNext(current.id).first }
            Row(verticalAlignment = Alignment.CenterVertically) {
                LogoTile(current, Modifier.size(width = 75.dp, height = 31.dp), nameSize = 9.sp)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(
                            now?.title ?: liveName(current.name),
                            color = Color.White,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                        if (now != null) {
                            Text(
                                " · ${clockText(now.start)} – ${clockText(now.end)}",
                                color = Muted,
                                fontSize = 11.sp,
                                maxLines = 1
                            )
                        }
                    }
                    if (now != null) {
                        Spacer(Modifier.height(5.dp))
                        ProgressBar(now, Modifier.width(260.dp))
                    }
                }
                Spacer(Modifier.width(12.dp))
                Box(Modifier.onGloballyPositioned { onAudioPlaced(it.boundsInWindow()) }) {
                    StripButton(
                        text = audioLabel?.let { stringResource(R.string.noble_live_audio_with, it) }
                            ?: stringResource(R.string.noble_live_audio),
                        icon = androidx.compose.material.icons.Icons.AutoMirrored.Filled.VolumeUp,
                        focused = topFocus == 0 && !audioOpen,
                        open = audioOpen
                    )
                }
                Spacer(Modifier.width(8.dp))
                StripButton(
                    text = stringResource(R.string.noble_live_favourite),
                    icon = favouriteIcon(isFavourite),
                    focused = topFocus == 1,
                    open = false
                )
                Spacer(Modifier.width(14.dp))
                LiveClock(Modifier)
            }
            Spacer(Modifier.height(12.dp))
        }
        androidx.compose.foundation.lazy.LazyRow(
            state = pillState,
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            modifier = Modifier.fillMaxWidth().height(20.dp)
        ) {
            itemsIndexed(groups, key = { _, g -> g.key }) { i, group ->
                val focused = onCategories && i == selectedGroup
                val selected = i == selectedGroup
                val shape = RoundedCornerShape(10.dp)
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .clip(shape)
                        .background(if (focused) Yellow.copy(alpha = 0.22f) else if (selected) Frost else Color.Transparent)
                        .border(
                            if (focused) 2.dp else 1.dp,
                            if (focused) Yellow else if (selected) FrostEdge else Cream.copy(alpha = 0.22f),
                            shape
                        )
                        .padding(horizontal = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        group.name,
                        color = if (selected) Color.White else Color(0xFFD8DCEB),
                        fontSize = 9.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                        maxLines = 1
                    )
                }
            }
        }
        Spacer(Modifier.height(10.dp))
        androidx.compose.foundation.lazy.LazyRow(
            state = tileState,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            itemsIndexed(channels, key = { _, c -> c.id }) { i, ch ->
                val focused = !onCategories && topFocus < 0 && i == index
                val now = remember(ch.id, guideVersion) { LiveGuide.nowAndNext(ch.id).first }
                Column(Modifier.width(131.dp)) {
                    Box {
                        LogoTile(ch, Modifier.fillMaxWidth().height(65.dp), focused = focused, nameSize = 12.sp)
                        if (ch.id == playingId) {
                            Text(
                                stringResource(R.string.noble_live_watching_tag),
                                color = Color(0xFF1A1F3A),
                                fontSize = 7.sp,
                                fontWeight = FontWeight.Bold,
                                letterSpacing = 0.5.sp,
                                modifier = Modifier
                                    .padding(start = 5.dp, top = 5.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color.White.copy(alpha = 0.88f))
                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        now?.title ?: liveName(ch.name),
                        color = if (focused) Color.White else Soft,
                        fontSize = 10.sp,
                        fontWeight = if (focused) FontWeight.Medium else FontWeight.Normal,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(4.dp))
                    // The bar's space is kept with no programme, so the strip doesn't change height.
                    if (now != null) ProgressBar(now, Modifier.fillMaxWidth()) else Spacer(Modifier.height(3.dp))
                }
            }
        }
    }
}
