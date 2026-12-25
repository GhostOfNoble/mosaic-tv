package com.nuvio.tv.core.live

import android.content.Context

/**
 * Noble fork (25 Dec): the sound track picked on each live channel (its language and name), so the channel starts on
 * it next time, in the Live preview and full screen. Kept on the TV only.
 */
object LiveAudioMemory {
    private const val PREFS = "noble_live_audio"

    fun save(context: Context, channelId: String, language: String?, name: String?) {
        if (language.isNullOrBlank() && name.isNullOrBlank()) return
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(channelId, "${language.orEmpty()}\u0001${name.orEmpty()}")
            .apply()
    }

    /** The language and name of the track picked on [channelId], if one was. */
    fun get(context: Context, channelId: String): Pair<String?, String?>? {
        val raw = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(channelId, null) ?: return null
        val parts = raw.split('\u0001')
        return parts.getOrNull(0)?.takeIf { it.isNotBlank() } to parts.getOrNull(1)?.takeIf { it.isNotBlank() }
    }
}
