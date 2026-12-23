package com.nuvio.tv.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Text
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Design preview (23 Dec, not approved yet): profile pictures in the Mosaic style. Nothing in the app uses these until
 * Nabil picks one.
 */
internal enum class MosaicAvatarStyle { MONOGRAM, SYMBOL }

/** The simple pictures for [MosaicAvatarStyle.SYMBOL]; each person gets their own shape and colour. */
internal enum class MosaicAvatarSymbol { STAR, SUN, DIAMOND, FLOWER, LANTERN }

private val Gold = Color(0xFFE8B54E)
private val Cream = Color(0xFFF4EFE4)

@Composable
internal fun MosaicAvatar(
    name: String,
    color: Color,
    style: MosaicAvatarStyle,
    modifier: Modifier = Modifier,
    symbol: MosaicAvatarSymbol = MosaicAvatarSymbol.STAR,
    size: Dp = 120.dp,
    focused: Boolean = false
) {
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val r = this.size.minDimension / 2f
            val c = center
            // A deep tile: the person's colour, darker towards the edge.
            drawCircle(
                Brush.radialGradient(
                    0f to lerp(color, Color.White, 0.08f),
                    1f to lerp(color, Color.Black, 0.55f),
                    center = c, radius = r
                ),
                r, c
            )
            when (style) {
                MosaicAvatarStyle.MONOGRAM -> {
                    // A faint five-point star line behind the letter.
                    drawPath(starLine(c, r * 0.86f), Cream.copy(alpha = 0.10f), style = Stroke(r * 0.05f))
                }
                MosaicAvatarStyle.SYMBOL -> drawSymbol(symbol, c, r * 0.5f)
            }
            // Gold rim: thin at rest, thick when chosen.
            val rim = if (focused) r * 0.075f else r * 0.03f
            drawCircle(if (focused) Gold else Gold.copy(alpha = 0.7f), r - rim / 2f, c, style = Stroke(rim))
        }
        if (style == MosaicAvatarStyle.MONOGRAM) {
            Text(
                text = name.firstOrNull()?.uppercaseChar()?.toString() ?: "?",
                color = Cream,
                fontSize = (size.value * 0.44f).sp,
                fontFamily = com.nuvio.tv.ui.theme.Mosaic.TitleFamily
            )
        }
    }
}

private fun starPoints(c: Offset, radius: Float, rot: Double = -PI / 2): List<Offset> = List(5) { k ->
    val a = rot + k * 2 * PI / 5
    Offset(c.x + radius * cos(a).toFloat(), c.y + radius * sin(a).toFloat())
}

private fun starLine(c: Offset, radius: Float): Path = Path().apply {
    val p = starPoints(c, radius)
    moveTo(p[0].x, p[0].y)
    for (k in intArrayOf(2, 4, 1, 3)) lineTo(p[k].x, p[k].y)
    close()
}

private fun DrawScope.drawSymbol(symbol: MosaicAvatarSymbol, c: Offset, s: Float) {
    when (symbol) {
        MosaicAvatarSymbol.STAR -> drawPath(starLine(c, s * 1.05f), Gold, style = Stroke(s * 0.16f))
        MosaicAvatarSymbol.SUN -> {
            drawCircle(Gold, s * 0.42f, c)
            for (k in 0 until 8) {
                val a = k * PI / 4
                val from = Offset(c.x + s * 0.62f * cos(a).toFloat(), c.y + s * 0.62f * sin(a).toFloat())
                val to = Offset(c.x + s * 0.95f * cos(a).toFloat(), c.y + s * 0.95f * sin(a).toFloat())
                drawLine(Gold, from, to, strokeWidth = s * 0.14f, cap = androidx.compose.ui.graphics.StrokeCap.Round)
            }
        }
        MosaicAvatarSymbol.DIAMOND -> {
            val p = Path().apply {
                moveTo(c.x, c.y - s); lineTo(c.x + s * 0.72f, c.y); lineTo(c.x, c.y + s); lineTo(c.x - s * 0.72f, c.y); close()
            }
            drawPath(p, Gold)
            val q = Path().apply {
                moveTo(c.x, c.y - s * 0.45f); lineTo(c.x + s * 0.32f, c.y); lineTo(c.x, c.y + s * 0.45f); lineTo(c.x - s * 0.32f, c.y); close()
            }
            drawPath(q, lerp(Gold, Color.Black, 0.45f))
        }
        MosaicAvatarSymbol.FLOWER -> {
            for (k in 0 until 6) {
                val a = k * PI / 3
                drawCircle(Gold, s * 0.36f, Offset(c.x + s * 0.5f * cos(a).toFloat(), c.y + s * 0.5f * sin(a).toFloat()))
            }
            drawCircle(lerp(Gold, Color.Black, 0.45f), s * 0.3f, c)
        }
        MosaicAvatarSymbol.LANTERN -> {
            val w = s * 0.62f
            val body = Path().apply {
                moveTo(c.x, c.y - s * 0.95f)
                lineTo(c.x + w * 0.45f, c.y - s * 0.55f)
                lineTo(c.x + w, c.y + s * 0.1f)
                lineTo(c.x + w * 0.45f, c.y + s * 0.8f)
                lineTo(c.x - w * 0.45f, c.y + s * 0.8f)
                lineTo(c.x - w, c.y + s * 0.1f)
                lineTo(c.x - w * 0.45f, c.y - s * 0.55f)
                close()
            }
            drawPath(body, Gold)
            drawCircle(lerp(Gold, Color.White, 0.6f), s * 0.2f, Offset(c.x, c.y + s * 0.1f))
        }
    }
}
