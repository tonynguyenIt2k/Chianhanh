package app.chianhanh.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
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
import androidx.compose.foundation.layout.padding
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.ui.theme.ChiaColors
import kotlinx.coroutines.delay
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
    fullSwipeToDelete: Boolean = true,
    onClick: (() -> Unit)? = null,
    content: @Composable () -> Unit
) {
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    val maxRevealPx = with(density) { (actionWidth * actions.size).toPx() }
    val extraDragThresholdPx = with(density) { 64.dp.toPx() }
    val offsetX = remember(rowId) { Animatable(0f) }
    var cardWidthPx by remember { mutableFloatStateOf(0f) }

    val destructiveAction = remember(actions, fullSwipeToDelete) {
        if (fullSwipeToDelete) actions.lastOrNull { it.tone == SwipeActionTone.ROSE } else null
    }
    val currentDestructiveAction by rememberUpdatedState(destructiveAction)
    val currentCardWidthPx by rememberUpdatedState(cardWidthPx)

    val fullSwipeThresholdPx = if (cardWidthPx > 0f) {
        maxOf(maxRevealPx + extraDragThresholdPx, cardWidthPx * 0.56f)
    } else {
        Float.MAX_VALUE
    }
    val isFullSwipeArmed = destructiveAction != null &&
        cardWidthPx > 0f &&
        offsetX.value <= -fullSwipeThresholdPx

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
            .onSizeChanged { cardWidthPx = it.width.toFloat() }
            .height(IntrinsicSize.Min)
            .clip(shape)
            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), shape)
    ) {
        // Full-width destructive rose backdrop when dragging past reveal tray
        if (destructiveAction != null && offsetX.value < -maxRevealPx * 0.8f) {
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .background(ChiaColors.RosePrimary)
            )
        }

        // Right-aligned colorful swipe action buttons OR full-swipe armed indicator
        if (actions.isNotEmpty()) {
            if (isFullSwipeArmed && destructiveAction != null) {
                Box(
                    modifier = Modifier
                        .matchParentSize()
                        .background(ChiaColors.RosePrimary)
                        .padding(horizontal = 24.dp),
                    contentAlignment = Alignment.CenterEnd
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = destructiveAction.icon,
                            contentDescription = destructiveAction.label,
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                        Text(
                            text = "Thả để xóa",
                            color = Color.White,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            } else {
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
                            var lastDragTimeMs = 0L
                            var velocityPxPerMs = 0f
                            var armedHapticPlayed = false

                            detectHorizontalDragGestures(
                                onDragStart = {
                                    SwipeRowCoordinator.notifyOpened(rowId)
                                    lastDragTimeMs = System.currentTimeMillis()
                                    velocityPxPerMs = 0f
                                    armedHapticPlayed = false
                                },
                                onHorizontalDrag = { change, dragAmount ->
                                    change.consume()
                                    val now = System.currentTimeMillis()
                                    val dt = (now - lastDragTimeMs).coerceAtLeast(1L)
                                    val instantV = dragAmount / dt.toFloat()
                                    velocityPxPerMs = velocityPxPerMs * 0.4f + instantV * 0.6f
                                    lastDragTimeMs = now

                                    val raw = offsetX.value + dragAmount
                                    val widthPx = currentCardWidthPx
                                    val hasDestructive = currentDestructiveAction != null && widthPx > 0f
                                    val clamped = when {
                                        raw > 0f -> raw * 0.15f
                                        hasDestructive && raw < -widthPx -> -widthPx
                                        hasDestructive -> raw
                                        raw < -maxRevealPx -> -maxRevealPx + (raw + maxRevealPx) * 0.22f
                                        else -> raw
                                    }

                                    if (hasDestructive) {
                                        val threshold = maxOf(maxRevealPx + extraDragThresholdPx, widthPx * 0.56f)
                                        if (clamped <= -threshold && !armedHapticPlayed) {
                                            armedHapticPlayed = true
                                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                        } else if (clamped > -threshold && armedHapticPlayed) {
                                            armedHapticPlayed = false
                                        }
                                    }

                                    scope.launch { offsetX.snapTo(clamped) }
                                },
                                onDragEnd = {
                                    val widthPx = currentCardWidthPx
                                    val destructive = currentDestructiveAction
                                    val threshold = if (widthPx > 0f) {
                                        maxOf(maxRevealPx + extraDragThresholdPx, widthPx * 0.56f)
                                    } else {
                                        Float.MAX_VALUE
                                    }
                                    val triggeredFullSwipe = destructive != null && widthPx > 0f && (
                                        offsetX.value <= -threshold ||
                                            (offsetX.value <= -(widthPx * 0.40f) && velocityPxPerMs < -1.1f)
                                        )

                                    if (triggeredFullSwipe && destructive != null) {
                                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                        scope.launch {
                                            offsetX.animateTo(
                                                targetValue = -widthPx,
                                                animationSpec = tween(durationMillis = 170)
                                            )
                                            destructive.onClick()
                                            // Reset cleanly in case a confirmation dialog is cancelled
                                            delay(360L)
                                            offsetX.animateTo(
                                                targetValue = 0f,
                                                animationSpec = spring(
                                                    dampingRatio = 0.8f,
                                                    stiffness = Spring.StiffnessMedium
                                                )
                                            )
                                        }
                                    } else {
                                        val shouldOpen = offsetX.value < -(maxRevealPx * 0.36f) ||
                                            (velocityPxPerMs < -0.55f && offsetX.value < -18f)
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
