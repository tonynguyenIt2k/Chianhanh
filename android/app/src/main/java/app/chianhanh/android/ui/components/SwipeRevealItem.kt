package app.chianhanh.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.ui.theme.ChiaColors
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

enum class SwipeActionTone {
    ROSE,
    AMBER,
    TEAL,
    VIOLET,
    DARK
}

data class SwipeActionItem(
    val id: String,
    val label: String,
    val icon: ImageVector,
    val tone: SwipeActionTone,
    val onClick: () -> Unit
)

/**
 * Coordinates open swipe rows globally so swiping a new row automatically closes the previously open row.
 */
object SwipeRowCoordinator {
    private val listeners = mutableSetOf<(String?) -> Unit>()

    fun register(listener: (String?) -> Unit) {
        listeners.add(listener)
    }

    fun unregister(listener: (String?) -> Unit) {
        listeners.remove(listener)
    }

    fun notifyOpened(rowId: String?) {
        listeners.toList().forEach { it(rowId) }
    }
}

@Composable
fun SwipeRevealCard(
    rowId: String,
    actions: List<SwipeActionItem>,
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(22.dp),
    actionWidth: Dp = 74.dp,
    onClick: (() -> Unit)? = null,
    content: @Composable () -> Unit
) {
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    val maxRevealPx = with(density) { (actionWidth * actions.size).toPx() }
    val offsetX = remember(rowId) { Animatable(0f) }

    DisposableEffect(rowId) {
        val listener: (String?) -> Unit = { openedId ->
            if (openedId != rowId && offsetX.value != 0f) {
                scope.launch {
                    offsetX.animateTo(
                        0f,
                        spring(dampingRatio = 0.8f, stiffness = Spring.StiffnessMedium)
                    )
                }
            }
        }
        SwipeRowCoordinator.register(listener)
        onDispose { SwipeRowCoordinator.unregister(listener) }
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .clip(shape)
            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), shape)
    ) {
        // Right-aligned colorful swipe action buttons
        if (actions.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .fillMaxHeight()
            ) {
                actions.forEach { action ->
                    val bg = when (action.tone) {
                        SwipeActionTone.ROSE -> ChiaColors.RosePrimary
                        SwipeActionTone.AMBER -> ChiaColors.AmberAccent
                        SwipeActionTone.TEAL -> ChiaColors.TealPositive
                        SwipeActionTone.VIOLET -> Color(0xFF8B5CF6)
                        SwipeActionTone.DARK -> Color(0xFF2D233B)
                    }
                    Box(
                        modifier = Modifier
                            .width(actionWidth)
                            .fillMaxHeight()
                            .background(bg)
                            .clickable {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                scope.launch {
                                    offsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMedium))
                                }
                                action.onClick()
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = action.icon,
                                contentDescription = action.label,
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(Modifier.height(3.dp))
                            Text(
                                text = action.label,
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }
            }
        }

        // Foreground sliding card surface
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .offset { IntOffset(offsetX.value.roundToInt(), 0) }
                .clip(shape)
                .background(MaterialTheme.colorScheme.surface)
                .then(
                    if (actions.isNotEmpty()) {
                        Modifier.pointerInput(rowId, maxRevealPx) {
                            detectHorizontalDragGestures(
                                onDragStart = {
                                    SwipeRowCoordinator.notifyOpened(rowId)
                                },
                                onHorizontalDrag = { change, dragAmount ->
                                    change.consume()
                                    val raw = offsetX.value + dragAmount
                                    // Rubber-band resistance beyond full reveal
                                    val clamped = when {
                                        raw > 0f -> raw * 0.15f
                                        raw < -maxRevealPx -> -maxRevealPx + (raw + maxRevealPx) * 0.22f
                                        else -> raw
                                    }
                                    scope.launch { offsetX.snapTo(clamped) }
                                },
                                onDragEnd = {
                                    val shouldOpen = offsetX.value < -(maxRevealPx * 0.36f)
                                    val target = if (shouldOpen) -maxRevealPx else 0f
                                    if (shouldOpen) {
                                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    }
                                    scope.launch {
                                        offsetX.animateTo(
                                            targetValue = target,
                                            animationSpec = spring(
                                                dampingRatio = 0.75f,
                                                stiffness = Spring.StiffnessMedium
                                            )
                                        )
                                    }
                                },
                                onDragCancel = {
                                    scope.launch {
                                        offsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMedium))
                                    }
                                }
                            )
                        }
                    } else Modifier
                )
                .then(
                    if (onClick != null) {
                        Modifier.clickable {
                            if (offsetX.value < -8f) {
                                scope.launch {
                                    offsetX.animateTo(0f, spring(stiffness = Spring.StiffnessMedium))
                                }
                            } else {
                                SwipeRowCoordinator.notifyOpened(null)
                                onClick()
                            }
                        }
                    } else Modifier
                )
        ) {
            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface) {
                content()
            }
        }
    }
}
