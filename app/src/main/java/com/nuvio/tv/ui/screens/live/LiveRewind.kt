package com.nuvio.tv.ui.screens.live

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.C
import androidx.media3.common.TrackSelectionOverride
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.nuvio.tv.R
import com.nuvio.tv.core.live.LiveChannel
import com.nuvio.tv.core.live.Programme

/*
 * Noble fork (25 Dec, signed off by Nabil at 15:43): rewind, pause and LIVE on channels the provider keeps recordings
 * of, and the Audio and Favourite buttons on the channel strip's top row.
 *
 * Full screen: Left/Right move a marker along the programme's timeline (nothing loads while it moves); about a second
 * after the last tap, or straight away on OK, it plays from there. Hold Right goes to LIVE, hold Left to the
 * programme's start. OK pauses and plays on.
 */

private val RwGold: Color
    @Composable
    @androidx.compose.runtime.ReadOnlyComposable
    get() = if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color(0xFFFFC233)
private val RwPanel = Color(0xF00E1748)
private val RwMuted = Color(0xFF9AA3B8)
private val RwCream = Color(0xFFF4EFE4)
private val RwRed = Color(0xFFFF5A5F)
private val RwInk = Color(0xFF1A1F3A)
private val RwFrost = Color.White.copy(alpha = 0.22f)
private val RwFrostEdge = Color.White.copy(alpha = 0.55f)

/** Within this many seconds of now counts as live. */
internal const val LiveEdgeSec = 45L

/** One sound track of the channel playing, for the strip's Audio list. */
internal data class AudioChoice(val label: String, val selected: Boolean, val pick: () -> Unit)

/** The channel's sound tracks, from the player; picking one also remembers it for the channel. */
internal fun audioChoices(context: android.content.Context, live: LivePlayer, channelId: String?): List<AudioChoice> {
    val player = live.player
    val groups = player.currentTracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }
    val out = ArrayList<AudioChoice>()
    var n = 0
    for (group in groups) {
        for (i in 0 until group.length) {
            if (!group.isTrackSupported(i)) continue
            n++
            val format = group.getTrackFormat(i)
            val label = audioLabel(format.label, format.language, n)
            out += AudioChoice(label, group.isTrackSelected(i)) {
                player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
                    .setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, i))
                    .build()
                if (channelId != null) {
                    com.nuvio.tv.core.live.LiveAudioMemory.save(context, channelId, format.language, format.label)
                }
            }
        }
    }
    return out
}

private fun audioLabel(name: String?, language: String?, n: Int): String {
    name?.trim()?.takeIf { it.isNotEmpty() }?.let { return it }
    val lang = language?.trim()?.takeIf { it.isNotEmpty() && it != "und" }
    if (lang != null) {
        val shown = runCatching { java.util.Locale.forLanguageTag(lang).getDisplayLanguage(java.util.Locale.ENGLISH) }
            .getOrNull()?.takeIf { it.isNotBlank() && !it.equals(lang, ignoreCase = true) }
        return shown ?: lang.uppercase()
    }
    return "Track $n"
}

/** "32 min", "1 h 05". */
private fun behindText(sec: Long): String {
    val min = (sec / 60).coerceAtLeast(1)
    return if (min >= 60) "${min / 60} h ${"%02d".format(min % 60)}" else "$min min"
}

/**
 * The timeline panel along the bottom: the channel and programme, a hint, then play/pause, the programme's bar (what
 * has been on so far, where it's playing, the marker when it's moving or paused) and LIVE.
 */
@Composable
internal fun LiveTimelinePanel(
    channel: LiveChannel,
    programme: Programme?,
    /** Where it's playing (epoch seconds). */
    positionSec: Long,
    /** Where the marker has been moved to, not played yet (epoch seconds); null when it isn't moving. */
    targetSec: Long?,
    nowSec: Long,
    paused: Boolean,
    pausedAtSec: Long,
    canScrub: Boolean,
    modifier: Modifier
) {
    val gold = RwGold
    val shownSec = targetSec ?: if (paused) pausedAtSec else positionSec
    val atLive = (targetSec ?: if (paused) Long.MIN_VALUE else positionSec) >= nowSec - LiveEdgeSec
    val hint = when {
        paused -> stringResource(R.string.noble_live_tl_paused, clockText(pausedAtSec))
        targetSec != null && atLive -> stringResource(R.string.noble_live_tl_ok_live)
        targetSec != null -> stringResource(R.string.noble_live_tl_ok_here)
        !canScrub -> null
        atLive -> stringResource(R.string.noble_live_tl_live)
        else -> stringResource(R.string.noble_live_tl_behind, behindText(nowSec - positionSec))
    }
    Column(
        modifier = modifier
            .padding(start = 24.dp, end = 24.dp, bottom = 20.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(RwPanel)
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(18.dp))
            .padding(start = 17.dp, end = 17.dp, top = 15.dp, bottom = 13.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            LogoTile(channel, Modifier.size(width = 75.dp, height = 31.dp), nameSize = 9.sp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        programme?.title ?: liveName(channel.name),
                        color = Color.White,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (programme != null) {
                        Text(
                            " · ${clockText(programme.start)} – ${clockText(programme.end)}",
                            color = RwMuted,
                            fontSize = 11.sp,
                            maxLines = 1
                        )
                    }
                }
                if (hint != null) {
                    Spacer(Modifier.height(3.dp))
                    Text(hint, color = RwMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Spacer(Modifier.width(12.dp))
            LiveClock(Modifier)
        }
        if (!canScrub || programme == null) {
            if (paused) {
                Spacer(Modifier.height(10.dp))
                Icon(Icons.Filled.Pause, contentDescription = null, tint = Color.White, modifier = Modifier.size(22.dp))
            }
            return@Column
        }
        val span = (programme.end - programme.start).coerceAtLeast(1).toFloat()
        fun frac(sec: Long) = ((sec - programme.start) / span).coerceIn(0f, 1f)
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.Top) {
            Icon(
                if (paused) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.padding(top = 21.dp).size(24.dp)
            )
            Spacer(Modifier.width(10.dp))
            BoxWithConstraints(Modifier.weight(1f)) {
                val w = maxWidth
                fun x(f: Float): Dp = w * f
                Column {
                    // The bubble over the marker while it moves: the time picked and how far behind live.
                    Box(Modifier.fillMaxWidth().height(26.dp)) {
                        if (targetSec != null && !atLive) {
                            val bubbleW = 128.dp
                            Box(
                                modifier = Modifier
                                    .offset(x = (x(frac(shownSec)) - bubbleW / 2).coerceIn(0.dp, (w - bubbleW).coerceAtLeast(0.dp)))
                                    .width(bubbleW)
                                    .height(21.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(gold),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    stringResource(R.string.noble_live_tl_bubble, clockText(shownSec), behindText(nowSec - shownSec)),
                                    color = RwInk,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                    // The bar: what's been on so far, how far it's playing, now, and the marker.
                    Box(Modifier.fillMaxWidth().height(22.dp), contentAlignment = Alignment.CenterStart) {
                        Box(Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)).background(Color.White.copy(alpha = 0.14f)))
                        Box(Modifier.fillMaxWidth(frac(nowSec)).height(4.dp).clip(RoundedCornerShape(2.dp)).background(Color.White.copy(alpha = 0.28f)))
                        Box(Modifier.fillMaxWidth(frac(shownSec)).height(4.dp).clip(RoundedCornerShape(2.dp)).background(RwCream.copy(alpha = 0.92f)))
                        Box(Modifier.offset(x = x(frac(nowSec)) - 1.dp).width(2.dp).height(14.dp).background(Color.White))
                        if ((targetSec != null || paused) && !atLive) {
                            Box(
                                Modifier
                                    .offset(x = x(frac(shownSec)) - 8.dp)
                                    .size(16.dp)
                                    .clip(CircleShape)
                                    .background(gold)
                                    .border(2.dp, Color.White.copy(alpha = 0.85f), CircleShape)
                            )
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                    Box(Modifier.fillMaxWidth().height(14.dp)) {
                        Text(clockText(programme.start), color = RwMuted, fontSize = 9.sp, modifier = Modifier.align(Alignment.CenterStart))
                        val liveW = 90.dp
                        val nowX = (x(frac(nowSec)) - liveW / 2).coerceIn(40.dp, (w - liveW - 40.dp).coerceAtLeast(40.dp))
                        Box(Modifier.offset(x = nowX).width(liveW), contentAlignment = Alignment.Center) {
                            Text(stringResource(R.string.noble_live_tl_live_now, clockText(nowSec)), color = RwMuted, fontSize = 9.sp, maxLines = 1)
                        }
                        Text(clockText(programme.end), color = RwMuted, fontSize = 9.sp, modifier = Modifier.align(Alignment.CenterEnd))
                    }
                }
            }
            Spacer(Modifier.width(12.dp))
            // LIVE: gold while the marker is on it (focus); frosted while watching live; plain while behind.
            val onLive = targetSec != null && atLive
            val watchingLive = targetSec == null && !paused && atLive
            val shape = RoundedCornerShape(12.dp)
            Row(
                modifier = Modifier
                    .padding(top = 25.dp)
                    .height(24.dp)
                    .clip(shape)
                    .background(if (onLive) gold.copy(alpha = 0.22f) else if (watchingLive) RwFrost else Color.Transparent)
                    .border(
                        if (onLive) 2.dp else 1.dp,
                        if (onLive) gold else if (watchingLive) RwFrostEdge else RwCream.copy(alpha = 0.3f),
                        shape
                    )
                    .padding(horizontal = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.size(6.dp).clip(CircleShape).background(RwRed))
                Spacer(Modifier.width(5.dp))
                Text(
                    stringResource(R.string.noble_live_tl_live_pill),
                    color = Color.White,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.8.sp
                )
            }
        }
    }
}

/** A button on the strip's top row (Audio, Favourite). Focus: gold; open (its list showing): frosted white. */
@Composable
internal fun StripButton(text: String, icon: ImageVector?, focused: Boolean, open: Boolean) {
    val gold = RwGold
    val shape = RoundedCornerShape(12.dp)
    Row(
        modifier = Modifier
            .height(24.dp)
            .clip(shape)
            .background(if (focused) gold.copy(alpha = 0.22f) else if (open) RwFrost else Color.Transparent)
            .border(
                if (focused) 2.dp else 1.dp,
                if (focused) gold else if (open) RwFrostEdge else RwCream.copy(alpha = 0.3f),
                shape
            )
            .padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
            Spacer(Modifier.width(5.dp))
        }
        Text(text, color = Color.White, fontSize = 10.sp, fontWeight = if (focused) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
    }
}

internal fun favouriteIcon(on: Boolean): ImageVector = if (on) Icons.Filled.Star else Icons.Outlined.StarOutline

/** The Audio list, over the strip: the channel's sound tracks; the focused one gold, the one playing ticked. */
@Composable
internal fun AudioList(choices: List<AudioChoice>, focusedIndex: Int, modifier: Modifier) {
    val gold = RwGold
    Column(
        modifier = modifier
            .widthIn(min = 150.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(RwPanel)
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(10.dp))
            .padding(vertical = 5.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        if (choices.isEmpty()) {
            Text(
                stringResource(R.string.noble_live_audio_none),
                color = RwMuted,
                fontSize = 11.sp,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
            )
        }
        choices.forEachIndexed { i, choice ->
            val focused = i == focusedIndex
            Row(
                modifier = Modifier
                    .width(170.dp)
                    .height(28.dp)
                    .background(if (focused) gold.copy(alpha = 0.18f) else Color.Transparent),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.width(3.dp).fillMaxHeight().background(if (focused) gold else Color.Transparent))
                Text(
                    choice.label,
                    color = Color.White,
                    fontSize = 11.sp,
                    fontWeight = if (focused) FontWeight.SemiBold else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 9.dp).weight(1f)
                )
                if (choice.selected) {
                    Icon(Icons.Filled.Check, contentDescription = null, tint = Color.White, modifier = Modifier.padding(end = 10.dp).size(13.dp))
                }
            }
        }
    }
}
