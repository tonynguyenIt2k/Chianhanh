package app.chianhanh.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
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

@Composable
fun LiquidGlassDock(
    items: List<LiquidDockItem>,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg || isSystemInDarkTheme() && MaterialTheme.colorScheme.background != ChiaColors.LightBg
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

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
    var isDragging by remember { mutableStateOf(false) }
    var hoverIndex by remember(activeIndex) { mutableIntStateOf(activeIndex) }
    var dragStretch by remember { mutableFloatStateOf(1f) }

    LaunchedEffect(activeIndex, slotWidthPx) {
        if (slotWidthPx > 0f && !isDragging) {
            val targetX = innerPadPx + activeIndex * slotWidthPx
            if (dropletX.value == 0f) {
                dropletX.snapTo(targetX)
            } else {
                dropletX.animateTo(
                    targetValue = targetX,
                    animationSpec = spring(
                        dampingRatio = 0.68f,
                        stiffness = Spring.StiffnessMediumLow
                    )
                )
            }
        }
    }

    val highlightIdx = if (isDragging) hoverIndex else activeIndex
    val activeTone = items.getOrNull(highlightIdx)?.tone ?: DockTone.ROSE

    val dropletColor = when (activeTone) {
        DockTone.ROSE -> if (isDark) Color(0x52FB7185) else Color(0x36F43F5E)
        DockTone.AMBER -> if (isDark) Color(0x52FBBF24) else Color(0x38F59E0B)
        DockTone.TEAL -> if (isDark) Color(0x4D2DD4BF) else Color(0x3314B8A6)
        DockTone.VIOLET -> if (isDark) Color(0x52A78BFA) else Color(0x338B5CF6)
    }

    val dropletRimBrush = Brush.verticalGradient(
        listOf(
            Color.White.copy(alpha = if (isDark) 0.34f else 0.92f),
            dropletColor.copy(alpha = 0.25f),
            Color.White.copy(alpha = if (isDark) 0.14f else 0.55f)
        )
    )

    val glassFillBrush = if (isDark) {
        Brush.verticalGradient(
            listOf(
                Color(0xDD2C233B),
                Color(0xD41E182A)
            )
        )
    } else {
        Brush.verticalGradient(
            listOf(
                Color(0xEBFFFFFF),
                Color(0xDEFFF3F6)
            )
        )
    }

    val glassBorderBrush = if (isDark) {
        Brush.verticalGradient(
            listOf(
                Color.White.copy(alpha = 0.28f),
                Color(0x44FB7185),
                Color.White.copy(alpha = 0.10f)
            )
        )
    } else {
        Brush.verticalGradient(
            listOf(
                Color.White.copy(alpha = 0.98f),
                Color(0x66F43F5E),
                Color.White.copy(alpha = 0.72f)
            )
        )
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(bottom = 12.dp, start = 20.dp, end = 20.dp),
        contentAlignment = Alignment.Center
    ) {
        val dockShape = RoundedCornerShape(36.dp)
        Box(
            modifier = Modifier
                .width((items.size * 98).coerceIn(264, 336).dp)
                .height(68.dp)
                .shadow(
                    elevation = if (isDark) 20.dp else 16.dp,
                    shape = dockShape,
                    ambientColor = ChiaColors.RosePrimary.copy(alpha = if (isDark) 0.35f else 0.22f),
                    spotColor = ChiaColors.PinkAccent.copy(alpha = if (isDark) 0.40f else 0.26f)
                )
                .clip(dockShape)
                .background(glassFillBrush)
                .border(1.25.dp, glassBorderBrush, dockShape)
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
                            val stretch = (1f + (abs(dragAmount) / 38f).coerceAtMost(0.16f))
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
            // Specular curved glass highlight sheen across top rim
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(26.dp)
                    .align(Alignment.TopCenter)
                    .background(
                        Brush.verticalGradient(
                            listOf(
                                Color.White.copy(alpha = if (isDark) 0.14f else 0.72f),
                                Color.Transparent
                            )
                        )
                    )
            )

            // Animated Liquid Glass Droplet Pill
            if (slotWidthPx > 0f) {
                val dropletWidthDp = with(density) { slotWidthPx.toDp() }
                Box(
                    modifier = Modifier
                        .offset { IntOffset(dropletX.value.roundToInt(), 0) }
                        .padding(vertical = 6.dp)
                        .width(dropletWidthDp)
                        .height(56.dp)
                        .graphicsLayer {
                            scaleX = if (isDragging) dragStretch else 1f
                            scaleY = if (isDragging) 1.05f else 1f
                        }
                        .clip(RoundedCornerShape(30.dp))
                        .background(
                            Brush.verticalGradient(
                                listOf(
                                    dropletColor.copy(alpha = (dropletColor.alpha * 1.15f).coerceAtMost(0.65f)),
                                    dropletColor
                                )
                            )
                        )
                        .border(1.dp, dropletRimBrush, RoundedCornerShape(30.dp))
                )
            }

            // Dock buttons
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
                            DockTone.ROSE -> if (isDark) Color(0xFFFFB4C2) else ChiaColors.RosePrimary
                            DockTone.AMBER -> if (isDark) Color(0xFFFDE68A) else Color(0xFFB45309)
                            DockTone.TEAL -> if (isDark) Color(0xFF99F6E4) else ChiaColors.TealPositive
                            DockTone.VIOLET -> if (isDark) Color(0xFFDDD6FE) else Color(0xFF6D28D9)
                        }
                    } else {
                        MaterialTheme.colorScheme.onSurface.copy(alpha = if (isDark) 0.80f else 0.72f)
                    }

                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(56.dp)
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
                            verticalArrangement = Arrangement.Center
                        ) {
                            Box {
                                Icon(
                                    imageVector = item.icon,
                                    contentDescription = item.label,
                                    tint = tint,
                                    modifier = Modifier.size(22.dp)
                                )
                                if (item.badge > 0) {
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .offset(x = 9.dp, y = (-5).dp)
                                            .size(18.dp)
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
                                fontSize = 11.sp,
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
