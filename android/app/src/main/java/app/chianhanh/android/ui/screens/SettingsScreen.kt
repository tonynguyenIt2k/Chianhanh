package app.chianhanh.android.ui.screens

import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsOff
import androidx.compose.material.icons.rounded.NotificationsPaused
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.chianhanh.android.BuildConfig
import app.chianhanh.android.model.AppUpdateInfo
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.ui.theme.ChiaColors

@Composable
fun SettingsScreen(
    profile: UserProfile?,
    isDarkTheme: Boolean,
    nativeNotificationsEnabled: Boolean,
    bankListenerEnabled: Boolean,
    checkingUpdate: Boolean,
    updateInfo: AppUpdateInfo?,
    onOpenBankSettings: () -> Unit,
    onToggleTheme: () -> Unit,
    onToggleNotifications: () -> Unit,
    onRefreshWidgets: () -> Unit,
    onCheckForUpdates: () -> Unit,
    onOpenUpdateDialog: () -> Unit,
    onRequestSignOut: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive
    val cardShape = RoundedCornerShape(24.dp)
    val outlineColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)

    val displayName = profile?.displayName?.ifBlank { "Người dùng ChiaNhanh" } ?: "Người dùng ChiaNhanh"
    val email = profile?.email.orEmpty()
    val initials = displayName
        .trim()
        .split(" ")
        .filter { it.isNotBlank() }
        .takeLast(2)
        .joinToString("") { it.first().uppercase() }
        .ifBlank { "CN" }

    val bankSummary = if (!profile?.bankAccount.isNullOrBlank()) {
        listOfNotNull(
            profile?.bankCode?.takeIf { it.isNotBlank() },
            profile?.bankAccount?.takeIf { it.isNotBlank() },
            profile?.bankAccountName?.takeIf { it.isNotBlank() }
        ).joinToString(" · ")
    } else {
        "Chưa cấu hình — Chạm để thêm số tài khoản nhận tiền"
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // 1. Account & VietQR Card
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, outlineColor, cardShape)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(ChiaColors.RosePrimary.copy(alpha = 0.14f))
                            .border(1.5.dp, ChiaColors.RosePrimary.copy(alpha = 0.35f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = initials,
                            style = MaterialTheme.typography.titleMedium,
                            color = ChiaColors.RosePrimary,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = displayName,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (email.isNotBlank()) {
                            Text(
                                text = email,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))

                SettingsActionRow(
                    icon = Icons.Rounded.AccountBalance,
                    iconTint = tealColor,
                    title = "Tài khoản ngân hàng VietQR",
                    subtitle = bankSummary,
                    trailingText = if (!profile?.bankAccount.isNullOrBlank()) "Sửa" else "Cài đặt",
                    trailingColor = ChiaColors.RosePrimary,
                    onClick = onOpenBankSettings
                )
            }
        }

        // 2. Appearance & Notifications Card
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, outlineColor, cardShape)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Giao diện & Thông báo",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    softWrap = false
                )

                // Dark / Light Theme Switch
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .weight(1f)
                            .padding(end = 10.dp)
                    ) {
                        SettingsIconBadge(
                            icon = if (isDarkTheme) Icons.Rounded.DarkMode else Icons.Rounded.LightMode,
                            tint = if (isDarkTheme) Color(0xFF8B5CF6) else ChiaColors.AmberAccent
                        )
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Chế độ nền tối",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = if (isDarkTheme) "Đang dùng giao diện Tối" else "Đang dùng giao diện Sáng",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    Switch(
                        checked = isDarkTheme,
                        onCheckedChange = { onToggleTheme() },
                        colors = SwitchDefaults.colors(checkedTrackColor = ChiaColors.RosePrimary)
                    )
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f))

                // Native Notifications Switch
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .weight(1f)
                            .padding(end = 10.dp)
                    ) {
                        SettingsIconBadge(
                            icon = if (nativeNotificationsEnabled) Icons.Rounded.NotificationsActive else Icons.Rounded.NotificationsOff,
                            tint = if (nativeNotificationsEnabled) ChiaColors.RosePrimary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Thông báo biến động",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "Báo ngay khi có khoản chi mới, thanh toán hoặc đề xuất duyệt",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    Switch(
                        checked = nativeNotificationsEnabled,
                        onCheckedChange = { onToggleNotifications() },
                        colors = SwitchDefaults.colors(checkedTrackColor = ChiaColors.RosePrimary)
                    )
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f))

                // Auto Bank Notification Matcher Permission
                SettingsActionRow(
                    icon = if (bankListenerEnabled) Icons.Rounded.NotificationsActive else Icons.Rounded.NotificationsPaused,
                    iconTint = if (bankListenerEnabled) tealColor else ChiaColors.AmberAccent,
                    title = "Tự động gạch nợ ngân hàng",
                    subtitle = if (bankListenerEnabled) {
                        "Đang bật — Tự khớp tiền vào từ VCB, TCB, MB, TPB, MoMo..."
                    } else {
                        "Chưa bật — Cấp quyền đọc thông báo ngân hàng để gạch nợ 1 chạm"
                    },
                    trailingText = if (bankListenerEnabled) "Đang bật" else "Bật ngay",
                    trailingColor = if (bankListenerEnabled) tealColor else ChiaColors.RosePrimary,
                    onClick = {
                        try {
                            context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                        } catch (_: Throwable) {
                            onMessage("Mở Cài đặt điện thoại → Quyền đọc thông báo → bật ChiaNhanh")
                        }
                    }
                )
            }
        }

        // 3. Widget & App Updates Card
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, outlineColor, cardShape)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Tiện ích & Ứng dụng",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    softWrap = false
                )

                SettingsActionRow(
                    icon = Icons.Rounded.Widgets,
                    iconTint = Color(0xFF8B5CF6),
                    title = "Widget màn hình chính",
                    subtitle = "Đồng bộ ngay danh sách nợ & nhóm ra widget ngoài màn hình chính",
                    trailingText = "Làm mới",
                    trailingColor = Color(0xFF8B5CF6),
                    trailingIcon = Icons.Rounded.Refresh,
                    onClick = onRefreshWidgets
                )

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .clickable(enabled = !checkingUpdate) {
                            if (updateInfo != null) onOpenUpdateDialog() else onCheckForUpdates()
                        }
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    SettingsIconBadge(
                        icon = Icons.Rounded.SystemUpdate,
                        tint = if (updateInfo != null) ChiaColors.RosePrimary else tealColor
                    )
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (updateInfo != null) {
                                "Có bản mới v${updateInfo.latestVersionName}"
                            } else {
                                "Cập nhật ứng dụng"
                            },
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "Phiên bản hiện tại: v${BuildConfig.VERSION_NAME}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    if (checkingUpdate) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp
                        )
                    } else {
                        Text(
                            text = if (updateInfo != null) "Cài ngay" else "Kiểm tra",
                            style = MaterialTheme.typography.labelLarge,
                            color = if (updateInfo != null) ChiaColors.RosePrimary else tealColor,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false
                        )
                        Icon(
                            Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = null,
                            tint = if (updateInfo != null) ChiaColors.RosePrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }

        // 4. Sign Out Card
        item {
            Surface(
                shape = cardShape,
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .border(1.dp, ChiaColors.RosePrimary.copy(alpha = 0.35f), cardShape)
                    .clickable { onRequestSignOut() }
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    Icon(
                        Icons.AutoMirrored.Rounded.Logout,
                        contentDescription = null,
                        tint = ChiaColors.RosePrimary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "Đăng xuất",
                        style = MaterialTheme.typography.titleMedium,
                        color = ChiaColors.RosePrimary,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }
    }
}

@Composable
private fun SettingsIconBadge(
    icon: ImageVector,
    tint: Color
) {
    Box(
        modifier = Modifier
            .size(38.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(tint.copy(alpha = 0.13f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(20.dp)
        )
    }
}

@Composable
private fun SettingsActionRow(
    icon: ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    trailingText: String,
    trailingColor: Color,
    trailingIcon: ImageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable { onClick() }
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        SettingsIconBadge(icon = icon, tint = iconTint)
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        Spacer(Modifier.width(8.dp))
        Text(
            text = trailingText,
            style = MaterialTheme.typography.labelLarge,
            color = trailingColor,
            fontWeight = FontWeight.ExtraBold,
            maxLines = 1,
            softWrap = false
        )
        Spacer(Modifier.width(2.dp))
        Icon(
            imageVector = trailingIcon,
            contentDescription = null,
            tint = trailingColor,
            modifier = Modifier.size(18.dp)
        )
    }
}
