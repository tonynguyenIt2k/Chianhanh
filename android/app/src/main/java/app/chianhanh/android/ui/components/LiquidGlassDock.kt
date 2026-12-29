package app.chianhanh.android.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.ui.theme.ChiaColors
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.roundToInt

enum class DockTone {
    ROSE,
    AMBER,
    TEAL,
    VIOLET
}

data class LiquidDockItem(
    val id: String,
    val label: String,
    val icon: ImageVector,
    val active: Boolean = false,
    val badge: Int = 0,
    val tone: DockTone = DockTone.ROSE,
    val onClick: () -> Unit
)

/**
 * Remembers the last droplet position across screen switches so the glass lens
 * smoothly springs from the previous tab instead of snapping cold.
 */
private object LiquidDockMemory {
    var lastDropletFraction: Float? = null
}

@Composable
fun LiquidGlassDock(
    items: List<LiquidDockItem>,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg ||
        (isSystemInDarkTheme() && MaterialTheme.colorScheme.background != ChiaColors.LightBg)
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    val isCompact = items.size >= 4
    val activeIndex = remember(items) {
        val idx = items.indexOfFirst { it.active }
        if (idx >= 0) idx else 0
    }

    var containerWidthPx by remember { mutableFloatStateOf(0f) }
    val innerPadPx = with(density) { 6.dp.toPx() }
    val slotWidthPx = if (containerWidthPx > innerPadPx * 2f) {
        (containerWidthPx - innerPadPx * 2f) / items.size
    } else 0f

    val dropletX = remember { Animatable(0f) }
    var initialized by remember { mutableStateOf(false) }
    var isDragging by remember { mutableStateOf(false) }
    var hoverIndex by remember(activeIndex) { mutableIntStateOf(activeIndex) }
    var dragStretch by remember { mutableFloatStateOf(1f) }

    LaunchedEffect(activeIndex, slotWidthPx) {
        if (slotWidthPx > 0f && !isDragging) {
            val targetX = innerPadPx + activeIndex * slotWidthPx
            if (!initialized) {
                val cachedFrac = LiquidDockMemory.lastDropletFraction
                val startX = if (cachedFrac != null) {
                    (innerPadPx + cachedFrac * (containerWidthPx - innerPadPx * 2f - slotWidthPx))
                        .coerceIn(innerPadPx, innerPadPx + slotWidthPx * items.lastIndex)
                } else {
                    targetX
                }
                dropletX.snapTo(startX)
                initialized = true
                if (abs(startX - targetX) > 2f) {
                    dropletX.animateTo(
                        targetValue = targetX,
                        animationSpec = spring(
                            dampingRatio = 0.68f,
                            stiffness = Spring.StiffnessMediumLow
                        )
                    )
                }
            } else {
                dropletX.animateTo(
                    targetValue = targetX,
                    animationSpec = spring(
                        dampingRatio = 0.68f,
                        stiffness = Spring.StiffnessMediumLow
                    )
                )
            }
            val denom = (containerWidthPx - innerPadPx * 2f - slotWidthPx).coerceAtLeast(1f)
            LiquidDockMemory.lastDropletFraction = ((targetX - innerPadPx) / denom).coerceIn(0f, 1f)
        }
    }

    val highlightIdx = if (isDragging) hoverIndex else activeIndex
    val activeTone = items.getOrNull(highlightIdx)?.tone ?: DockTone.ROSE

    val targetDropletColor = when (activeTone) {
        DockTone.ROSE -> if (isDark) Color(0x52FB7185) else Color(0x30F43F5E)
        DockTone.AMBER -> if (isDark) Color(0x52FBBF24) else Color(0x36F59E0B)
        DockTone.TEAL -> if (isDark) Color(0x4D2DD4BF) else Color(0x3014B8A6)
        DockTone.VIOLET -> if (isDark) Color(0x52A78BFA) else Color(0x308B5CF6)
    }
    val dropletColor by animateColorAsState(
        targetValue = targetDropletColor,
        animationSpec = tween(durationMillis = 220),
        label = "droplet_tint"
    )
    val animatedScaleY by animateFloatAsState(
        targetValue = if (isDragging) 1.07f else 1f,
        animationSpec = spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMedium),
        label = "droplet_scale_y"
    )

    val dockWidthDp = when {
        items.size <= 3 -> (items.size * 96).coerceIn(264, 304).dp
        else -> (items.size * 86).coerceIn(328, 356).dp
    }
    val dockHeightDp = 64.dp
    val dockShape = RoundedCornerShape(32.dp)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(bottom = 12.dp, start = 12.dp, end = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .width(dockWidthDp)
                .height(dockHeightDp)
                .shadow(
                    elevation = if (isDark) 24.dp else 18.dp,
                    shape = dockShape,
                    ambientColor = if (isDark) Color.Black.copy(alpha = 0.72f) else Color(0xFF20182A).copy(alpha = 0.24f),
                    spotColor = if (isDark) Color.Black.copy(alpha = 0.78f) else Color(0xFF20182A).copy(alpha = 0.22f)
                )
                .clip(dockShape)
                .onSizeChanged { containerWidthPx = it.width.toFloat() }
                .pointerInput(items, slotWidthPx) {
                    if (slotWidthPx <= 0f) return@pointerInput
                    detectHorizontalDragGestures(
                        onDragStart = { startOffset ->
                            isDragging = true
                            val idx = ((startOffset.x - innerPadPx) / slotWidthPx)
                                .toInt()
                                .coerceIn(0, items.lastIndex)
                            hoverIndex = idx
                            scope.launch {
                                dropletX.snapTo(
                                    (startOffset.x - slotWidthPx / 2f)
                                        .coerceIn(innerPadPx, innerPadPx + slotWidthPx * items.lastIndex)
                                )
                            }
                        },
                        onHorizontalDrag = { change, dragAmount ->
                            change.consume()
                            val nextX = (dropletX.value + dragAmount)
                                .coerceIn(innerPadPx, innerPadPx + slotWidthPx * items.lastIndex)
                            val stretch = (1f + (abs(dragAmount) / 36f).coerceAtMost(0.14f))
                            dragStretch = stretch
                            scope.launch { dropletX.snapTo(nextX) }

                            val center = nextX + slotWidthPx / 2f
                            val nextIdx = ((center - innerPadPx) / slotWidthPx)
                                .toInt()
                                .coerceIn(0, items.lastIndex)
                            if (nextIdx != hoverIndex) {
                                hoverIndex = nextIdx
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            }
                        },
                        onDragEnd = {
                            val chosen = hoverIndex
                            isDragging = false
                            dragStretch = 1f
                            val denom = (containerWidthPx - innerPadPx * 2f - slotWidthPx).coerceAtLeast(1f)
                            LiquidDockMemory.lastDropletFraction = ((dropletX.value - innerPadPx) / denom).coerceIn(0f, 1f)
                            items.getOrNull(chosen)?.onClick?.invoke()
                            scope.launch {
                                val snapBackIdx = items.indexOfFirst { it.active }.takeIf { it >= 0 } ?: activeIndex
                                dropletX.animateTo(
                                    targetValue = innerPadPx + snapBackIdx * slotWidthPx,
                                    animationSpec = spring(
                                        dampingRatio = 0.65f,
                                        stiffness = Spring.StiffnessMediumLow
                                    )
                                )
                            }
                        },
                        onDragCancel = {
                            isDragging = false
                            dragStretch = 1f
                            scope.launch {
                                dropletX.animateTo(
                                    targetValue = innerPadPx + activeIndex * slotWidthPx,
                                    animationSpec = spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMedium)
                                )
                            }
                        }
                    )
                }
        ) {
            // Optical Liquid Glass Layers (Crystal body + inner bevel meniscus + prismatic RGB rim)
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val h = size.height
                val radius = h / 2f

                // Layer 1: Crystal translucent frosted glass fill
                val baseFill = if (isDark) {
                    Brush.verticalGradient(
                        colorStops = arrayOf(
                            0.0f to Color(0x993E3056),
                            0.48f to Color(0x781A1328),
                            1.0f to Color(0x8C312447)
                        )
                    )
                } else {
                    Brush.verticalGradient(
                        colorStops = arrayOf(
                            0.0f to Color(0xADFFFFFF),
                            0.48f to Color(0x73FFF8FB),
                            1.0f to Color(0x94FFFFFF)
                        )
                    )
                }
                drawRoundRect(
                    brush = baseFill,
                    cornerRadius = CornerRadius(radius, radius)
                )

                // Layer 2: Subtle chromatic ambient lens bloom inside the capsule
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFFFB7185).copy(alpha = if (isDark) 0.14f else 0.10f),
                            Color.Transparent
                        ),
                        center = Offset(w * 0.18f, h * 0.2f),
                        radius = h * 1.4f
                    ),
                    center = Offset(w * 0.18f, h * 0.2f),
                    radius = h * 1.4f
                )
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFF38BDF8).copy(alpha = if (isDark) 0.12f else 0.09f),
                            Color.Transparent
                        ),
                        center = Offset(w * 0.82f, h * 0.85f),
                        radius = h * 1.3f
                    ),
                    center = Offset(w * 0.82f, h * 0.85f),
                    radius = h * 1.3f
                )

                // Layer 3: Thick curved-glass inner side bevel catchlights (left & right meniscus)
                val sideGlowWidth = 10.dp.toPx()
                drawRect(
                    brush = Brush.horizontalGradient(
                        colors = listOf(
                            Color.White.copy(alpha = if (isDark) 0.22f else 0.78f),
                            Color.Transparent
                        ),
                        startX = 0f,
                        endX = sideGlowWidth
                    ),
                    size = Size(sideGlowWidth, h)
                )
                drawRect(
                    brush = Brush.horizontalGradient(
                        colors = listOf(
                            Color.Transparent,
                            Color.White.copy(alpha = if (isDark) 0.22f else 0.78f)
                        ),
                        startX = w - sideGlowWidth,
                        endX = w
                    ),
                    topLeft = Offset(w - sideGlowWidth, 0f),
                    size = Size(sideGlowWidth, h)
                )

                // Layer 4: Upper curved-glass specular meniscus highlight arc (matching .liquid-glass-specular::after)
                val insetX = 12.dp.toPx()
                val arcH = h * 0.38f
                drawRoundRect(
                    brush = Brush.verticalGradient(
                        colorStops = arrayOf(
                            0.0f to Color.White.copy(alpha = if (isDark) 0.22f else 0.64f),
                            0.58f to Color.White.copy(alpha = if (isDark) 0.04f else 0.10f),
                            1.0f to Color.Transparent
                        ),
                        startY = 1.dp.toPx(),
                        endY = 1.dp.toPx() + arcH
                    ),
                    topLeft = Offset(insetX, 1.dp.toPx()),
                    size = Size((w - insetX * 2f).coerceAtLeast(1f), arcH),
                    cornerRadius = CornerRadius(arcH / 2f, arcH / 2f)
                )

                // Layer 5: Subtle inner bottom depth bevel
                val bottomH = 6.dp.toPx()
                drawRect(
                    brush = Brush.verticalGradient(
                        colors = listOf(
                            Color.Transparent,
                            if (isDark) Color.Black.copy(alpha = 0.36f) else Color(0xFF2D2235).copy(alpha = 0.09f)
                        ),
                        startY = h - bottomH,
                        endY = h
                    ),
                    topLeft = Offset(0f, h - bottomH),
                    size = Size(w, bottomH)
                )

                // Layer 6: Prismatic 120° chromatic glass rim (matching .liquid-glass-refract-ring)
                val strokeW = 1.5.dp.toPx()
                val prismaticRim = if (isDark) {
                    Brush.linearGradient(
                        colorStops = arrayOf(
                            0.00f to Color.White.copy(alpha = 0.50f),
                            0.22f to Color(0xFFFB7185).copy(alpha = 0.36f),
                            0.50f to Color.White.copy(alpha = 0.12f),
                            0.76f to Color(0xFF2DD4BF).copy(alpha = 0.32f),
                            1.00f to Color.White.copy(alpha = 0.42f)
                        ),
                        start = Offset(0f, 0f),
                        end = Offset(w, h)
                    )
                } else {
                    Brush.linearGradient(
                        colorStops = arrayOf(
                            0.00f to Color.White.copy(alpha = 0.98f),
                            0.18f to Color(0xFFFB7185).copy(alpha = 0.40f),
                            0.42f to Color.White.copy(alpha = 0.42f),
                            0.66f to Color(0xFF38BDF8).copy(alpha = 0.38f),
                            0.86f to Color.White.copy(alpha = 0.94f),
                            1.00f to Color(0xFFFBBF24).copy(alpha = 0.36f)
                        ),
                        start = Offset(0f, 0f),
                        end = Offset(w, h)
                    )
                }
                drawRoundRect(
                    brush = prismaticRim,
                    topLeft = Offset(strokeW / 2f, strokeW / 2f),
                    size = Size(w - strokeW, h - strokeW),
                    cornerRadius = CornerRadius(radius - strokeW / 2f, radius - strokeW / 2f),
                    style = Stroke(width = strokeW)
                )
            }

            // Layer 7: Sliding iOS 26 Liquid Glass Droplet Pill with inner specular lens gloss
            if (slotWidthPx > 0f) {
                val dropletWidthDp = with(density) { slotWidthPx.toDp() }
                val dropletShape = RoundedCornerShape(28.dp)
                Box(
                    modifier = Modifier
                        .offset { IntOffset(dropletX.value.roundToInt(), 0) }
                        .padding(vertical = 5.dp)
                        .width(dropletWidthDp)
                        .height(dockHeightDp - 10.dp)
                        .graphicsLayer {
                            scaleX = if (isDragging) dragStretch else 1f
                            scaleY = animatedScaleY
                        }
                        .shadow(
                            elevation = if (isDragging) 12.dp else 6.dp,
                            shape = dropletShape,
                            ambientColor = if (isDark) Color.Black.copy(alpha = 0.55f) else Color(0xFF2D2235).copy(alpha = 0.16f),
                            spotColor = dropletColor.copy(alpha = 0.45f)
                        )
                        .clip(dropletShape)
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val dw = size.width
                        val dh = size.height
                        val dr = dh / 2f

                        // Droplet tinted glass core
                        drawRoundRect(
                            brush = Brush.verticalGradient(
                                colors = listOf(
                                    dropletColor.copy(alpha = (dropletColor.alpha * 1.25f).coerceAtMost(0.68f)),
                                    dropletColor
                                )
                            ),
                            cornerRadius = CornerRadius(dr, dr)
                        )

                        // Bright curved top meniscus highlight (matching .liquid-glass-droplet::after)
                        val mInset = 7.dp.toPx()
                        val mH = dh * 0.44f
                        drawRoundRect(
                            brush = Brush.verticalGradient(
                                colorStops = arrayOf(
                                    0.0f to Color.White.copy(alpha = if (isDark) 0.28f else if (isDragging) 0.84f else 0.72f),
                                    0.65f to Color.White.copy(alpha = if (isDark) 0.04f else 0.10f),
                                    1.0f to Color.Transparent
                                ),
                                startY = 1.dp.toPx(),
                                endY = 1.dp.toPx() + mH
                            ),
                            topLeft = Offset(mInset, 1.dp.toPx()),
                            size = Size((dw - mInset * 2f).coerceAtLeast(1f), mH),
                            cornerRadius = CornerRadius(mH / 2f, mH / 2f)
                        )

                        // Luminous glass rim around the droplet
                        val rimW = (if (isDragging) 1.4.dp else 1.1.dp).toPx()
                        drawRoundRect(
                            brush = Brush.verticalGradient(
                                listOf(
                                    Color.White.copy(alpha = if (isDark) (if (isDragging) 0.52f else 0.34f) else (if (isDragging) 0.98f else 0.86f)),
                                    dropletColor.copy(alpha = 0.22f),
                                    Color.White.copy(alpha = if (isDark) 0.16f else 0.58f)
                                )
                            ),
                            topLeft = Offset(rimW / 2f, rimW / 2f),
                            size = Size(dw - rimW, dh - rimW),
                            cornerRadius = CornerRadius(dr - rimW / 2f, dr - rimW / 2f),
                            style = Stroke(width = rimW)
                        )
                    }
                }
            }

            // Layer 8: Interactive Dock Slots
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                items.forEachIndexed { idx, item ->
                    val highlighted = idx == highlightIdx
                    val tint = if (highlighted) {
                        when (item.tone) {
                            DockTone.ROSE -> if (isDark) Color(0xFFFFB4C2) else Color(0xFFE11D48)
                            DockTone.AMBER -> if (isDark) Color(0xFFFDE68A) else Color(0xFFB45309)
                            DockTone.TEAL -> if (isDark) Color(0xFF99F6E4) else Color(0xFF0F766E)
                            DockTone.VIOLET -> if (isDark) Color(0xFFDDD6FE) else Color(0xFF6D28D9)
                        }
                    } else {
                        if (isDark) Color(0xFFDDD2EA) else Color(0xFF3A2D46)
                    }

                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(dockHeightDp - 10.dp)
                            .clip(RoundedCornerShape(28.dp))
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null
                            ) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                item.onClick()
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                            modifier = Modifier.graphicsLayer {
                                val s = if (highlighted && isDragging) 1.06f else 1f
                                scaleX = s
                                scaleY = s
                            }
                        ) {
                            Box {
                                Icon(
                                    imageVector = item.icon,
                                    contentDescription = item.label,
                                    tint = tint,
                                    modifier = Modifier.size(if (isCompact) 20.dp else 22.dp)
                                )
                                if (item.badge > 0) {
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .offset(x = 9.dp, y = (-5).dp)
                                            .size(17.dp)
                                            .clip(CircleShape)
                                            .background(ChiaColors.RosePrimary)
                                            .border(1.5.dp, Color.White, CircleShape),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = if (item.badge > 99) "99" else item.badge.toString(),
                                            color = Color.White,
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            lineHeight = 9.sp
                                        )
                                    }
                                }
                            }
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = item.label,
                                color = tint,
                                fontSize = if (isCompact) 10.sp else 11.sp,
                                fontWeight = if (highlighted) FontWeight.ExtraBold else FontWeight.SemiBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Dreamy pastel radial glow backdrop matching the ChiaNhanh web aesthetic.
 */
@Composable
fun PastelAmbientBackground(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val bg = MaterialTheme.colorScheme.background
    val isDark = bg == ChiaColors.DarkBg

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(bg)
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        ChiaColors.RosePrimary.copy(alpha = if (isDark) 0.14f else 0.10f),
                        Color.Transparent
                    ),
                    center = Offset(w * 0.12f, h * 0.06f),
                    radius = w * 0.85f
                ),
                center = Offset(w * 0.12f, h * 0.06f),
                radius = w * 0.85f
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        ChiaColors.AmberAccent.copy(alpha = if (isDark) 0.09f else 0.11f),
                        Color.Transparent
                    ),
                    center = Offset(w * 0.92f, h * 0.18f),
                    radius = w * 0.72f
                ),
                center = Offset(w * 0.92f, h * 0.18f),
                radius = w * 0.72f
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        ChiaColors.PinkAccent.copy(alpha = if (isDark) 0.10f else 0.08f),
                        Color.Transparent
                    ),
                    center = Offset(w * 0.50f, h * 0.92f),
                    radius = w * 0.78f
                ),
                center = Offset(w * 0.50f, h * 0.92f),
                radius = w * 0.78f
            )
        }
        CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
            content()
        }
    }
}
