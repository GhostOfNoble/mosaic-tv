package com.nuvio.tv.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Text

private val Gold = Color(0xFFE8B54E)
private val Cream = Color(0xFFF4EFE4)

/**
 * Noble fork (Nabil, 23 Dec): the Mosaic profile picture when there's no photo. The profile's colour as a deep tile,
 * darker towards the edge, the first letter in the Marcellus capitals and a gold rim, thick when chosen.
 */
@Composable
internal fun MosaicAvatar(
    name: String,
    color: Color,
    modifier: Modifier = Modifier,
    size: Dp = 120.dp,
    focused: Boolean = false
) {
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2f
            drawCircle(
                Brush.radialGradient(
                    0f to lerp(color, Color.Black, 0.12f),
                    1f to lerp(color, Color.Black, 0.6f),
                    center = center, radius = r
                ),
                r, center
            )
            val rim = if (focused) r * 0.075f else r * 0.03f
            drawCircle(if (focused) Gold else Gold.copy(alpha = 0.7f), r - rim / 2f, center, style = Stroke(rim))
        }
        Text(
            text = name.firstOrNull()?.uppercaseChar()?.toString() ?: "?",
            color = Cream,
            fontSize = (size.value * 0.44f).sp,
            fontFamily = com.nuvio.tv.ui.theme.Mosaic.TitleFamily
        )
    }
}
