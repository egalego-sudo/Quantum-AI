package com.bittupandit.astraquantumai

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.sp

@Composable
internal fun QuantumLogo(modifier: Modifier = Modifier, diameter: Dp = 48.dp) {
    Box(
        modifier.clip(RoundedCornerShape(diameter * .29f)).background(goldBrush),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize().padding(diameter * .10f)) {
            val c = Offset(size.width * .50f, size.height * .48f)
            val r = size.minDimension * .34f
            drawCircle(Color(0xFF4A3108).copy(alpha = .34f), r * 1.20f, c, style = Stroke(width = size.minDimension * .055f))
            drawOval(
                Color(0xFFFFF8DC).copy(alpha = .96f),
                topLeft = Offset(c.x - r * 1.42f, c.y - r * .48f),
                size = androidx.compose.ui.geometry.Size(r * 2.84f, r * .96f),
                style = Stroke(width = size.minDimension * .045f)
            )
        }
        Text("Q", color = Color(0xFF100D07), fontSize = (diameter.value * .60f).sp, fontWeight = FontWeight.Black)
    }
}

@Composable
internal fun SplashScreen(modifier: Modifier = Modifier) {
    Box(modifier.background(ink), contentAlignment = Alignment.Center) {
        CosmicNebulaBackground(Modifier.fillMaxSize())
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            QuantumLogo(Modifier.size(112.dp), 112.dp)
            Spacer(Modifier.height(24.dp))
            Text("QUANTUM AI", color = white, fontSize = 31.sp, fontWeight = FontWeight.Black, letterSpacing = 8.sp)
            Text("QUANTUM AI", color = muted, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 5.sp)
            Spacer(Modifier.height(22.dp))
            Text("Explore the unknown", color = mint, fontSize = 12.sp, letterSpacing = 2.sp)
            Spacer(Modifier.height(38.dp))
            CircularProgressIndicator(color = white, strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
            Spacer(Modifier.height(28.dp))
            Text("Creator by Bittu Pandit", color = mint, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
internal fun CosmicNebulaBackground(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val clouds = listOf(
            Triple(Offset(w * .18f, h * .25f), size.minDimension * .62f, Color(0xFF6B4A0E)),
            Triple(Offset(w * .86f, h * .42f), size.minDimension * .58f, Color(0xFF8A681B)),
            Triple(Offset(w * .48f, h * .82f), size.minDimension * .66f, Color(0xFF4B3510)),
            Triple(Offset(w * .06f, h * .88f), size.minDimension * .42f, Color(0xFF33270F))
        )
        clouds.forEach { (center, radius, tint) ->
            drawCircle(
                brush = Brush.radialGradient(
                    0.0f to tint.copy(alpha = .34f),
                    .34f to tint.copy(alpha = .17f),
                    .72f to tint.copy(alpha = .055f),
                    1.0f to Color.Transparent,
                    center = center,
                    radius = radius
                ),
                radius = radius,
                center = center
            )
        }
        drawLine(Color(0xFFD4AF37).copy(alpha = .10f), Offset(w * .02f, h * .58f), Offset(w * .98f, h * .20f), strokeWidth = size.minDimension * .11f)
        val stars = listOf(
            .04f to .08f, .18f to .16f, .31f to .06f, .47f to .13f, .68f to .07f, .86f to .18f, .95f to .09f,
            .09f to .32f, .25f to .27f, .42f to .36f, .59f to .29f, .78f to .34f, .91f to .43f,
            .03f to .57f, .16f to .49f, .36f to .58f, .54f to .51f, .72f to .61f, .89f to .55f,
            .11f to .76f, .29f to .69f, .48f to .81f, .66f to .73f, .84f to .84f, .97f to .72f,
            .22f to .93f, .41f to .96f, .61f to .91f, .78f to .96f, .94f to .89f
        )
        stars.forEachIndexed { index, point ->
            val center = Offset(w * point.first, h * point.second)
            val radius = if (index % 5 == 0) 2.0.dp.toPx() else 1.05.dp.toPx()
            drawCircle(if (index % 4 == 0) Color(0xFFFFF1B8).copy(alpha = .95f) else Color.White.copy(alpha = .82f), radius, center)
            if (index % 5 == 0) drawCircle(Color(0xFFFFF1B8).copy(alpha = .22f), radius * 3.6f, center)
        }
        val planet = Offset(w * .84f, h * .28f)
        val pr = size.minDimension * .105f
        drawCircle(Brush.radialGradient(listOf(Color(0xFFFFE9A0).copy(alpha = .78f), Color(0xFF9A741F).copy(alpha = .50f), Color.Transparent), planet, pr * 2.1f), pr * 2.1f, planet)
        drawCircle(Brush.radialGradient(listOf(Color(0xFFD4AF37), Color(0xFF30250E), Color(0xFF09090B)), planet, pr), pr, planet)
        drawCircle(Color(0xFFFFE7A0).copy(alpha = .55f), pr * 1.12f, planet, style = Stroke(width = 1.dp.toPx()))
    }
}

@Composable
internal fun HomeCosmicArtwork(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val earth = Offset(w * .72f, h * .84f)
        val er = h * .48f
        drawCircle(Color(0xFF9B741B).copy(alpha = .24f), er * 1.55f, earth)
        drawCircle(Brush.radialGradient(listOf(Color(0xFFFFF0B0), Color(0xFFB8860B), Color(0xFF17130A)), earth, er), er, earth)
        drawArc(Color(0xFFFFD86B).copy(alpha = .95f), 195f, 115f, false, Offset(earth.x-er, earth.y-er), androidx.compose.ui.geometry.Size(er*2, er*2), style = Stroke(width = er*.20f))
        drawArc(Color(0xFFE6C45C).copy(alpha = .75f), 205f, 125f, false, Offset(earth.x-er*1.15f, earth.y-er*1.10f), androidx.compose.ui.geometry.Size(er*2.3f, er*2.2f), style = Stroke(width = 2.dp.toPx()))
        for (i in 0..45) {
            val x = (i * 43f % w)
            val y = (i * 29f % h)
            drawCircle(if (i%5==0) Color(0xFFFFF4CC) else Color.White.copy(alpha=.7f), if (i%5==0) 1.8.dp.toPx() else 1.dp.toPx(), Offset(x,y))
        }
        drawCircle(Color(0xFFFFE8A3).copy(alpha=.55f), h*.10f, Offset(w*.82f,h*.20f))
        drawCircle(Color(0xFFFFE8A3).copy(alpha=.8f), h*.075f, Offset(w*.82f,h*.20f))
    }
}

@Composable
internal fun QuantumArtwork(modifier: Modifier = Modifier, variant: Int = 0) {
    Canvas(modifier) {
        val center = Offset(size.width / 2f, size.height / 2f)
        val radius = size.minDimension * .31f
        val thin = 1.15.dp.toPx()
        when (variant) {
            1 -> {
                drawCircle(violet, radius = radius * 1.35f, center = center, style = Stroke(thin))
                drawCircle(mint, radius = radius * .9f, center = center, style = Stroke(thin))
                drawArc(white, -25f, 235f, false, Offset(center.x - radius * 1.4f, center.y - radius * .7f), androidx.compose.ui.geometry.Size(radius * 2.8f, radius * 1.4f), style = Stroke(thin * 2))
                drawCircle(white, radius = radius * .13f, center = Offset(center.x + radius * .8f, center.y - radius * .7f))
                drawCircle(violet, radius = radius * .09f, center = Offset(center.x - radius * .9f, center.y + radius * .4f))
            }
            2 -> {
                drawCircle(violet, radius = radius * 1.2f, center = center, style = Stroke(thin))
                for (i in 0..5) {
                    val x = center.x + (i - 2.5f) * radius * .32f
                    val y = center.y + if (i % 2 == 0) -radius * .48f else radius * .48f
                    drawLine(mint, center, Offset(x, y), thin, cap = StrokeCap.Round)
                    drawCircle(white, radius = radius * .13f, center = Offset(x, y))
                }
                drawOval(white, Offset(center.x - radius * .7f, center.y - radius * .9f), androidx.compose.ui.geometry.Size(radius * 1.4f, radius * 1.8f), style = Stroke(thin))
            }
            3 -> {
                val nodes = listOf(
                    Offset(center.x - radius, center.y - radius * .7f),
                    Offset(center.x + radius, center.y - radius * .7f),
                    Offset(center.x - radius, center.y + radius * .7f),
                    Offset(center.x + radius, center.y + radius * .7f),
                    Offset(center.x, center.y)
                )
                listOf(0 to 4, 1 to 4, 2 to 4, 3 to 4, 0 to 2, 1 to 3).forEach { (a, b) ->
                    drawLine(violet, nodes[a], nodes[b], thin, cap = StrokeCap.Round)
                }
                nodes.forEachIndexed { index, point ->
                    drawCircle(if (index == 4) white else mint, radius = if (index == 4) radius * .22f else radius * .15f, center = point)
                }
            }
            else -> {
                drawCircle(white, radius = radius * .42f, center = center)
                drawCircle(mint, radius = radius * .72f, center = center, style = Stroke(width = thin))
                drawOval(Color(0xFFFFF8E5), topLeft = Offset(center.x - radius * 1.4f, center.y - radius * .55f), size = androidx.compose.ui.geometry.Size(radius * 2.8f, radius * 1.1f), style = Stroke(width = thin))
                drawOval(violet, topLeft = Offset(center.x - radius * 1.4f, center.y - radius * .55f), size = androidx.compose.ui.geometry.Size(radius * 2.8f, radius * 1.1f), style = Stroke(width = thin), alpha = .8f)
                drawCircle(white, radius = radius * .12f, center = Offset(center.x + radius * 1.15f, center.y - radius * .35f))
                drawCircle(mint, radius = radius * .09f, center = Offset(center.x - radius * .95f, center.y + radius * .7f))
                drawCircle(violet, radius = radius * 1.45f, center = center, style = Stroke(width = .7.dp.toPx()), alpha = .8f)
            }
        }
    }
}
