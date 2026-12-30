package app.chianhanh.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Sensors
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.chianhanh.android.BuildConfig
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.Group
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.ShareLink
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.SplittingEngine

/**
 * Group Share Links Bottom Sheet — 100% parity with web ShareLinksModal:
 * - Permission selection: Chỉ xem (view), Theo dõi (track), Chỉnh sửa (edit)
 * - Create + auto-copy/share link
 * - Manage existing links: Copy, Share, Toggle Active/Revoked
 */
@Composable
fun ShareLinksBottomSheet(
    group: Group,
    shareLinks: List<ShareLink>,
    canCreateShareLink: Boolean,
    busy: Boolean,
    onCreateLink: (accessMode: String, onUrlReady: (String) -> Unit) -> Unit,
    onToggleLink: (ShareLink) -> Unit,
    onDeleteLink: (ShareLink) -> Unit,
    onCopied: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive
    var selectedMode by remember { mutableStateOf("track") }
    var copiedTokenId by remember { mutableStateOf<String?>(null) }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Column {
                Text(
                    text = "Gửi link chia sẻ nhóm",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "Chọn quyền truy cập cụ thể trước khi tạo đường dẫn mời.",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (!canCreateShareLink) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Chỉ người tạo nhóm hoặc thành viên được cấp quyền Tạo link chia sẻ mới có thể tạo và quản lý đường dẫn mời.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            } else {
                Text(
                    text = "Chọn mức quyền cho đường dẫn mới",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    softWrap = false
                )

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    CategoryLabels.shareAccessModes.forEach { (mode, label, desc) ->
                        val active = selectedMode == mode
                        val icon: ImageVector = when (mode) {
                            "view" -> Icons.Rounded.Visibility
                            "edit" -> Icons.Rounded.Edit
                            else -> Icons.Rounded.Sensors
                        }
                        val shape = RoundedCornerShape(16.dp)
                        val borderColor = if (active) tealColor else MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)
                        val bgColor = if (active) {
                            tealColor.copy(alpha = if (isDark) 0.16f else 0.08f)
                        } else {
                            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.35f else 0.45f)
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(shape)
                                .background(bgColor)
                                .border(if (active) 1.5.dp else 1.dp, borderColor, shape)
                                .clickable { selectedMode = mode }
                                .padding(12.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(
                                        if (active) tealColor else MaterialTheme.colorScheme.surface
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = icon,
                                    contentDescription = null,
                                    tint = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    text = desc,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }

                // Create + Copy & Create + Share actions
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        enabled = !busy,
                        shape = RoundedCornerShape(16.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = ChiaColors.TealPositive),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                        modifier = Modifier.weight(1.3f),
                        onClick = {
                            onCreateLink(selectedMode) { url ->
                                copyToClipboard(context, "ChiaNhanh Share", url)
                                onCopied("Đã tạo & chép link quyền ${CategoryLabels.shareModeLabel(selectedMode)}")
                            }
                        }
                    ) {
                        Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (busy) "Đang tạo..." else "Tạo · ${CategoryLabels.shareModeLabel(selectedMode)}",
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    OutlinedButton(
                        enabled = !busy,
                        shape = RoundedCornerShape(16.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 12.dp),
                        modifier = Modifier.weight(1f),
                        onClick = {
                            onCreateLink(selectedMode) { url ->
                                val modeLabel = CategoryLabels.shareModeLabel(selectedMode)
                                sharePlainText(
                                    context,
                                    "Mời bạn vào nhóm \"${group.name}\" (Quyền $modeLabel): $url"
                                )
                            }
                        }
                    ) {
                        Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(5.dp))
                        Text(
                            text = "Tạo & gửi",
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Đường dẫn đã tạo (${shareLinks.size})",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false
                    )
                    if (shareLinks.isNotEmpty()) {
                        Text(
                            text = "Vuốt mạnh sang trái để xóa",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }

                if (shareLinks.isEmpty()) {
                    Text(
                        text = "Chưa có đường dẫn nào được tạo cho nhóm này.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        shareLinks.forEach { link ->
                            val url = "${BuildConfig.APP_URL}/?share=${link.tokenId}"
                            val modeLabel = CategoryLabels.shareModeLabel(link.accessMode)
                            val rowShape = RoundedCornerShape(16.dp)
                            SwipeRevealCard(
                                rowId = "share_${link.tokenId}",
                                shape = rowShape,
                                actions = listOf(
                                    SwipeActionItem(
                                        id = "del_link",
                                        label = "Xóa",
                                        icon = Icons.Rounded.DeleteOutline,
                                        tone = SwipeActionTone.ROSE,
                                        onClick = { onDeleteLink(link) }
                                    )
                                )
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.45f else 0.55f))
                                        .padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "Quyền $modeLabel",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            text = if (link.active) "Đang mở" else "Đã tắt",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (link.active) tealColor else MaterialTheme.colorScheme.onSurfaceVariant,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }

                                    Text(
                                        text = "?share=${link.tokenId}",
                                        style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        softWrap = false,
                                        overflow = TextOverflow.Ellipsis
                                    )

                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        if (link.active) {
                                            OutlinedButton(
                                                onClick = {
                                                    copyToClipboard(context, "ChiaNhanh Share", url)
                                                    copiedTokenId = link.tokenId
                                                    onCopied("Đã chép link quyền $modeLabel")
                                                },
                                                shape = RoundedCornerShape(12.dp),
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 7.dp),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Icon(
                                                    imageVector = if (copiedTokenId == link.tokenId) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(15.dp)
                                                )
                                                Spacer(Modifier.width(4.dp))
                                                Text("Chép", maxLines = 1, softWrap = false)
                                            }

                                            OutlinedButton(
                                                onClick = {
                                                    sharePlainText(
                                                        context,
                                                        "Mời bạn vào nhóm \"${group.name}\" (Quyền $modeLabel): $url"
                                                    )
                                                },
                                                shape = RoundedCornerShape(12.dp),
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 7.dp),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("Gửi", maxLines = 1, softWrap = false)
                                            }
                                        }

                                        OutlinedButton(
                                            enabled = !busy,
                                            onClick = { onToggleLink(link) },
                                            shape = RoundedCornerShape(12.dp),
                                            colors = ButtonDefaults.outlinedButtonColors(
                                                contentColor = if (link.active) ChiaColors.AmberAccent else tealColor
                                            ),
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 7.dp),
                                            modifier = Modifier.weight(if (link.active) 0.9f else 1.2f)
                                        ) {
                                            Icon(Icons.Rounded.PowerSettingsNew, contentDescription = null, modifier = Modifier.size(15.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text(
                                                text = if (link.active) "Tắt" else "Bật lại",
                                                maxLines = 1,
                                                softWrap = false
                                            )
                                        }

                                        OutlinedButton(
                                            enabled = !busy,
                                            onClick = { onDeleteLink(link) },
                                            shape = RoundedCornerShape(12.dp),
                                            colors = ButtonDefaults.outlinedButtonColors(
                                                contentColor = MaterialTheme.colorScheme.error
                                            ),
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 7.dp)
                                        ) {
                                            Icon(
                                                Icons.Rounded.DeleteOutline,
                                                contentDescription = "Xóa đường dẫn",
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Personal Debt Slip Share Bottom Sheet — parity with web PersonalDebtSlipModal:
 * - Live permission toggle: Cho phép tự ghi thêm nợ (+)
 * - View active link, Copy, Share, or Revoke link
 */
@Composable
fun PersonalSlipShareBottomSheet(
    ledger: PersonalDebtLedger,
    busy: Boolean,
    onToggleAllowDebtorAdd: (Boolean) -> Unit,
    onCreateOrGetUrl: (allowDebtorAdd: Boolean, onReady: (String) -> Unit) -> Unit,
    onRevokeSlip: () -> Unit,
    onCopied: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val isTheyOwe = ledger.direction == "they_owe_me"
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val hasActiveLink = ledger.shareToken.isNotBlank()
    val currentUrl = if (hasActiveLink) "${BuildConfig.APP_URL}/?pdebt=${ledger.shareToken}" else ""

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Link phiếu nợ · ${ledger.personName}",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = if (isTheyOwe) {
                            "${ledger.personName} nợ bạn: ${SplittingEngine.formatVND(ledger.currentBalance)}"
                        } else {
                            "Bạn nợ ${ledger.personName}: ${SplittingEngine.formatVND(ledger.currentBalance)}"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (hasActiveLink) {
                    TextButton(
                        enabled = !busy,
                        onClick = onRevokeSlip
                    ) {
                        Icon(
                            Icons.Rounded.LinkOff,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.width(4.dp))
                        Text(
                            text = "Tắt link",
                            color = MaterialTheme.colorScheme.error,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }

            if (hasActiveLink) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.55f else 0.7f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
                ) {
                    Text(
                        text = currentUrl,
                        style = MaterialTheme.typography.labelMedium.copy(fontFamily = FontFamily.Monospace),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)
                    )
                }
            }

            // Live Permission Control (they_owe_me toggle vs i_owe_them automatic rule summary)
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.45f else 0.55f),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f), RoundedCornerShape(16.dp))
            ) {
                if (isTheyOwe) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Cho gửi ghi thêm (+) chờ duyệt",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = if (ledger.allowDebtorAdd) {
                                    "${ledger.personName} được xem sổ, quét VietQR, báo đã trả và gửi ghi thêm nợ (+) chờ bạn duyệt."
                                } else {
                                    "${ledger.personName} chỉ được xem sổ đối chiếu, quét VietQR và gửi báo đã trả chờ duyệt."
                                },
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Spacer(Modifier.width(10.dp))
                        Switch(
                            checked = ledger.allowDebtorAdd,
                            enabled = !busy,
                            onCheckedChange = { onToggleAllowDebtorAdd(it) }
                        )
                    }
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = "Quyền trên link đối chiếu",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${ledger.personName} có thể tự trừ nợ hoặc bấm Đã nhận đủ ngay không cần duyệt. Mọi khoản ghi thêm (+) sẽ gửi yêu cầu chờ bạn duyệt.",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    enabled = !busy,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1f),
                    onClick = {
                        onCreateOrGetUrl(ledger.allowDebtorAdd) { url ->
                            copyToClipboard(context, "ChiaNhanh Phiếu Nợ", url)
                            onCopied("Đã chép link phiếu nợ")
                        }
                    }
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = if (hasActiveLink) "Chép link" else "Tạo & chép",
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Button(
                    enabled = !busy,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1f),
                    onClick = {
                        onCreateOrGetUrl(ledger.allowDebtorAdd) { url ->
                            sharePlainText(
                                context,
                                "Phiếu đối chiếu sổ nợ (${ledger.personName}): $url"
                            )
                        }
                    }
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = "Gửi link",
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}
