package app.chianhanh.android.ui.screens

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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Settings
import app.chianhanh.android.model.PendingBankMatch
import app.chianhanh.android.model.PersonalDebtEntry
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.PersonalDebtPaymentRequest
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.model.VietQrModalData
import app.chianhanh.android.ui.components.ChiaBottomSheet
import app.chianhanh.android.ui.components.DockTone
import app.chianhanh.android.ui.components.FilterMenuOption
import app.chianhanh.android.ui.components.LiquidDockItem
import app.chianhanh.android.ui.components.LiquidGlassDock
import app.chianhanh.android.ui.components.PastelAmbientBackground
import app.chianhanh.android.ui.components.SearchFilterBar
import app.chianhanh.android.ui.components.SwipeActionItem
import app.chianhanh.android.ui.components.SwipeActionTone
import app.chianhanh.android.ui.components.SwipeRevealCard
import app.chianhanh.android.ui.components.matchesSearchQuery
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.SplittingEngine

@Composable
fun PersonalDebtsListScreen(
    ledgers: List<PersonalDebtLedger>,
    profile: UserProfile?,
    pendingBankMatches: List<PendingBankMatch>,
    onConfirmBankMatch: (PendingBankMatch) -> Unit,
    onDismissBankMatch: (String) -> Unit,
    onOpenLedger: (String) -> Unit,
    onOpenSlip: (PersonalDebtLedger) -> Unit,
    onEditLedger: (PersonalDebtLedger) -> Unit,
    onDeleteLedger: (PersonalDebtLedger) -> Unit,
    onOpenQr: (VietQrModalData) -> Unit,
    onOpenCreateLedger: () -> Unit
) {
    val today = remember { SplittingEngine.todayIso() }
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive

    var search by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("open") } // open | they_owe_me | i_owe_them | settled | all

    val totalTheyOwe = remember(ledgers) {
        ledgers.filter { it.direction == "they_owe_me" && it.currentBalance > 0L }.sumOf { it.currentBalance }
    }
    val countTheyOwe = remember(ledgers) {
        ledgers.count { it.direction == "they_owe_me" && it.currentBalance > 0L }
    }
    val totalIOwe = remember(ledgers) {
        ledgers.filter { it.direction == "i_owe_them" && it.currentBalance > 0L }.sumOf { it.currentBalance }
    }
    val countIOwe = remember(ledgers) {
        ledgers.count { it.direction == "i_owe_them" && it.currentBalance > 0L }
    }
    val countOpen = remember(ledgers) {
        ledgers.count { it.currentBalance > 0L }
    }
    val countSettled = remember(ledgers) {
        ledgers.count { it.currentBalance <= 0L || it.status == "settled" }
    }

    val filterOptions = remember(ledgers, countOpen, countTheyOwe, countIOwe, countSettled) {
        listOf(
            FilterMenuOption("open", "Đang nợ", countOpen),
            FilterMenuOption("they_owe_me", "Họ nợ mình", countTheyOwe),
            FilterMenuOption("i_owe_them", "Mình nợ họ", countIOwe),
            FilterMenuOption("settled", "Đã tất toán", countSettled),
            FilterMenuOption("all", "Tất cả", ledgers.size)
        )
    }

    val filteredLedgers = remember(ledgers, search, statusFilter) {
        ledgers.filter { l ->
            when (statusFilter) {
                "open" -> if (l.currentBalance <= 0L) return@filter false
                "they_owe_me" -> if (l.direction != "they_owe_me" || l.currentBalance <= 0L) return@filter false
                "i_owe_them" -> if (l.direction != "i_owe_them" || l.currentBalance <= 0L) return@filter false
                "settled" -> if (l.currentBalance > 0L) return@filter false
            }
            matchesSearchQuery(search, l.personName, l.note, l.dueDate)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Search Bar + Filter Funnel Dropdown (matching web)
        item {
            SearchFilterBar(
                query = search,
                onQueryChange = { search = it },
                placeholder = "Tìm tên người hoặc ghi chú...",
                filterHeader = "Lọc theo trạng thái",
                options = filterOptions,
                selectedKey = statusFilter,
                defaultKey = "open",
                onSelectKey = { statusFilter = it }
            )
        }

        // Interactive 2x2 KPI Filter Grid (matching web PersonalDebtsWorkspace)
        item {
            val cardShape = RoundedCornerShape(20.dp)
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    val activeTheyOwe = statusFilter == "they_owe_me"
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .shadow(
                                elevation = if (isDark) 4.dp else 7.dp,
                                shape = cardShape,
                                ambientColor = ChiaColors.TealPositive.copy(alpha = 0.14f),
                                spotColor = ChiaColors.TealPositive.copy(alpha = 0.14f)
                            )
                            .clip(cardShape)
                            .background(MaterialTheme.colorScheme.surface)
                            .border(
                                width = if (activeTheyOwe) 1.8.dp else 1.dp,
                                color = if (activeTheyOwe) Color(0xFFF59E0B) else MaterialTheme.colorScheme.outline.copy(alpha = 0.65f),
                                shape = cardShape
                            )
                            .clickable { statusFilter = if (activeTheyOwe) "open" else "they_owe_me" }
                            .padding(13.dp)
                    ) {
                        Column {
                            Text(
                                "Họ nợ mình",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = SplittingEngine.formatVND(totalTheyOwe),
                                style = MaterialTheme.typography.titleMedium,
                                color = if (totalTheyOwe > 0L) Color(0xFFD97706) else tealColor,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "$countTheyOwe người",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }

                    val activeIOwe = statusFilter == "i_owe_them"
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .shadow(
                                elevation = if (isDark) 4.dp else 7.dp,
                                shape = cardShape,
                                ambientColor = ChiaColors.RosePrimary.copy(alpha = 0.14f),
                                spotColor = ChiaColors.RosePrimary.copy(alpha = 0.14f)
                            )
                            .clip(cardShape)
                            .background(MaterialTheme.colorScheme.surface)
                            .border(
                                width = if (activeIOwe) 1.8.dp else 1.dp,
                                color = if (activeIOwe) ChiaColors.RosePrimary else MaterialTheme.colorScheme.outline.copy(alpha = 0.65f),
                                shape = cardShape
                            )
                            .clickable { statusFilter = if (activeIOwe) "open" else "i_owe_them" }
                            .padding(13.dp)
                    ) {
                        Column {
                            Text(
                                "Mình nợ họ",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = SplittingEngine.formatVND(totalIOwe),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "$countIOwe sổ",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    val activeAll = statusFilter == "all"
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(cardShape)
                            .background(MaterialTheme.colorScheme.surface)
                            .border(
                                width = if (activeAll) 1.8.dp else 1.dp,
                                color = if (activeAll) Color(0xFF8B5CF6) else MaterialTheme.colorScheme.outline.copy(alpha = 0.65f),
                                shape = cardShape
                            )
                            .clickable { statusFilter = if (activeAll) "open" else "all" }
                            .padding(horizontal = 13.dp, vertical = 10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    "Tổng sổ",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                                Text(
                                    "$countOpen đang mở",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            Text(
                                text = "${ledgers.size}",
                                style = MaterialTheme.typography.titleLarge,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }

                    val activeSettled = statusFilter == "settled"
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(cardShape)
                            .background(MaterialTheme.colorScheme.surface)
                            .border(
                                width = if (activeSettled) 1.8.dp else 1.dp,
                                color = if (activeSettled) tealColor else MaterialTheme.colorScheme.outline.copy(alpha = 0.65f),
                                shape = cardShape
                            )
                            .clickable { statusFilter = if (activeSettled) "open" else "settled" }
                            .padding(horizontal = 13.dp, vertical = 10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    "Tất toán",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                                Text(
                                    "Đã xong",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            Text(
                                text = "$countSettled",
                                style = MaterialTheme.typography.titleLarge,
                                color = tealColor,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                }
            }
        }

        // Auto Bank Notification Matcher (Detected incoming & outgoing transfers)
        if (pendingBankMatches.isNotEmpty()) {
            items(pendingBankMatches, key = { "bm_${it.id}" }) { match ->
                val isOutgoing = match.direction == "i_owe_them"
                val shape = RoundedCornerShape(22.dp)
                val bg = if (isOutgoing) {
                    if (isDark) Color(0xFF332615) else Color(0xFFFFFBEB)
                } else {
                    if (isDark) Color(0xFF14302B) else Color(0xFFECFDF5)
                }
                val borderCol = if (isOutgoing) {
                    if (isDark) Color(0xFF78511C) else Color(0xFFFCD34D)
                } else {
                    if (isDark) Color(0xFF1F6E5F) else Color(0xFF99F6E4)
                }
                val accentColor = if (isOutgoing) ChiaColors.AmberAccent else tealColor
                val buttonColor = if (isOutgoing) ChiaColors.AmberAccent else ChiaColors.TealPositive
                Surface(
                    shape = shape,
                    color = bg,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, borderCol, shape)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (isOutgoing) {
                                    "Chuyển đi ${match.bankName} · Khớp trả nợ ${match.matchedPersonName}"
                                } else {
                                    "Tự khớp ${match.bankName} · ${match.matchedPersonName}"
                                },
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = "${if (isOutgoing) "-" else "+"}${SplittingEngine.formatVND(match.amount)}",
                                style = MaterialTheme.typography.titleMedium,
                                color = accentColor,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                        if (match.rawText.isNotBlank()) {
                            Text(
                                text = match.rawText,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onConfirmBankMatch(match) },
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1.2f),
                                colors = ButtonDefaults.buttonColors(containerColor = buttonColor, contentColor = Color.White),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                            ) {
                                Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Xác nhận đã trả", maxLines = 1, softWrap = false)
                            }
                            OutlinedButton(
                                onClick = { onDismissBankMatch(match.id) },
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(0.8f),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                            ) {
                                Text("Bỏ qua", maxLines = 1, softWrap = false)
                            }
                        }
                    }
                }
            }
        }

        if (filteredLedgers.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Sổ nợ cá nhân (${filteredLedgers.size})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "Kéo trái để thao tác",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        if (filteredLedgers.isEmpty()) {
            item {
                val hasLedgers = ledgers.isNotEmpty()
                Surface(
                    shape = RoundedCornerShape(26.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp)
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), RoundedCornerShape(26.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(66.dp)
                                .clip(RoundedCornerShape(22.dp))
                                .background(
                                    Brush.linearGradient(
                                        listOf(Color(0xFF8B5CF6), ChiaColors.PinkAccent)
                                    )
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.AccountBalanceWallet,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(34.dp)
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = if (hasLedgers) "Không có sổ nợ khớp bộ lọc" else "Chưa có sổ nợ cá nhân nào",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = if (hasLedgers) {
                                "Thử đổi từ khóa tìm kiếm hoặc chuyển bộ lọc sang Tất cả để xem toàn bộ sổ nợ."
                            } else {
                                "Ghi nhận các khoản vay mượn 1-1, chia sẻ phiếu đối chiếu công khai & duyệt yêu cầu báo trả."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(16.dp))
                        if (hasLedgers) {
                            OutlinedButton(
                                onClick = {
                                    search = ""
                                    statusFilter = "all"
                                },
                                shape = RoundedCornerShape(16.dp)
                            ) {
                                Text("Xem tất cả sổ nợ", maxLines = 1, softWrap = false)
                            }
                        } else {
                            Button(onClick = onOpenCreateLedger, shape = RoundedCornerShape(16.dp)) {
                                Icon(Icons.Rounded.Add, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text("Tạo sổ nợ mới")
                            }
                        }
                    }
                }
            }
        } else {
            items(filteredLedgers, key = { it.id }) { ledger ->
                val isTheyOwe = ledger.direction == "they_owe_me"
                val swipeActions = listOf(
                    SwipeActionItem(
                        id = "slip",
                        label = "Phiếu",
                        icon = Icons.Rounded.QrCode2,
                        tone = SwipeActionTone.DARK,
                        onClick = { onOpenSlip(ledger) }
                    ),
                    SwipeActionItem(
                        id = "edit",
                        label = "Sửa",
                        icon = Icons.Rounded.Edit,
                        tone = SwipeActionTone.AMBER,
                        onClick = { onEditLedger(ledger) }
                    ),
                    SwipeActionItem(
                        id = "del",
                        label = "Xóa",
                        icon = Icons.Rounded.DeleteOutline,
                        tone = SwipeActionTone.ROSE,
                        onClick = { onDeleteLedger(ledger) }
                    )
                )

                SwipeRevealCard(
                    rowId = "ledger_${ledger.id}",
                    actions = swipeActions,
                    onClick = { onOpenLedger(ledger.id) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(
                                    Brush.linearGradient(
                                        if (isTheyOwe) {
                                            listOf(ChiaColors.TealPositive.copy(alpha = 0.22f), ChiaColors.TealPositive.copy(alpha = 0.08f))
                                        } else {
                                            listOf(ChiaColors.RosePrimary.copy(alpha = 0.22f), ChiaColors.PinkAccent.copy(alpha = 0.1f))
                                        }
                                    )
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = ledger.personName.take(1).uppercase(),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (isTheyOwe) tealColor else MaterialTheme.colorScheme.primary
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = ledger.personName,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f, fill = false)
                                )
                                if (ledger.pendingRequestCount > 0) {
                                    Spacer(Modifier.width(6.dp))
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = MaterialTheme.colorScheme.tertiaryContainer
                                    ) {
                                        Text(
                                            text = "${ledger.pendingRequestCount} duyệt",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onTertiaryContainer,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            softWrap = false,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                            }
                            Spacer(Modifier.height(3.dp))
                            Text(
                                text = if (isTheyOwe) "Họ nợ mình · ${ledger.entryCount} mục"
                                else "Mình nợ họ · ${ledger.entryCount} mục",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (ledger.dueDate.isNotBlank() && ledger.currentBalance > 0L) {
                                val isOverdue = ledger.dueDate < today
                                val isDueToday = ledger.dueDate == today
                                Text(
                                    text = when {
                                        isOverdue -> "Quá hẹn: ${ledger.dueDate}"
                                        isDueToday -> "Đến hẹn hôm nay (${ledger.dueDate})"
                                        else -> "Hẹn trả: ${ledger.dueDate}"
                                    },
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (isOverdue) MaterialTheme.colorScheme.error
                                    else if (isDueToday) ChiaColors.AmberAccent
                                    else MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontWeight = if (isOverdue || isDueToday) FontWeight.Bold else FontWeight.Medium,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            } else if (ledger.lastEntrySummary.isNotBlank()) {
                                Text(
                                    text = ledger.lastEntrySummary,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = SplittingEngine.formatVND(ledger.currentBalance),
                                style = MaterialTheme.typography.titleMedium,
                                color = if (ledger.currentBalance == 0L) {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                } else if (isTheyOwe) tealColor else MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false
                            )
                            Text(
                                text = if (ledger.currentBalance == 0L) "Đã xong" else "Đang mở",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun PersonalLedgerDetailScreen(
    ledger: PersonalDebtLedger,
    profile: UserProfile?,
    entries: List<PersonalDebtEntry>,
    pendingRequests: List<PersonalDebtPaymentRequest>,
    personalBadgeCount: Int,
    groupsBadgeCount: Int,
    settingsBadgeCount: Int = 0,
    onBack: () -> Unit,
    onJumpToGroups: () -> Unit,
    onJumpToSettings: () -> Unit,
    onAddEntry: (type: String, amount: Long, note: String) -> Unit,
    onToggleAllowDebtorAdd: (Boolean) -> Unit,
    onOpenShareSlip: () -> Unit,
    onOpenReminder: () -> Unit,
    onOpenQr: (VietQrModalData) -> Unit,
    onApproveRequest: (PersonalDebtPaymentRequest) -> Unit,
    onRejectRequest: (PersonalDebtPaymentRequest) -> Unit,
    onDeleteEntry: (PersonalDebtEntry) -> Unit,
    onEditLedger: () -> Unit,
    onDeleteLedger: () -> Unit
) {
    var entryModalType by remember { mutableStateOf<String?>(null) }
    val isTheyOwe = ledger.direction == "they_owe_me"
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive

    PastelAmbientBackground {
        Box(modifier = Modifier.fillMaxSize()) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Frosted Top Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier
                            .size(40.dp)
                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.7f), CircleShape)
                    ) {
                        IconButton(onClick = onBack) {
                            Icon(
                                Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "Quay lại",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            ledger.personName,
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onBackground,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (ledger.direction == "they_owe_me") "Họ nợ mình" else "Mình nợ họ",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier
                            .size(40.dp)
                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.7f), CircleShape)
                    ) {
                        IconButton(onClick = onEditLedger) {
                            Icon(
                                Icons.Rounded.Edit,
                                contentDescription = "Sửa sổ nợ",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(19.dp)
                            )
                        }
                    }
                    Spacer(Modifier.width(6.dp))
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier
                            .size(40.dp)
                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.7f), CircleShape)
                    ) {
                        IconButton(onClick = onDeleteLedger) {
                            Icon(
                                Icons.Rounded.DeleteOutline,
                                contentDescription = "Xóa sổ nợ",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 116.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Balance Hero Card
                    item {
                        val heroShape = RoundedCornerShape(26.dp)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .shadow(
                                    elevation = if (isDark) 6.dp else 10.dp,
                                    shape = heroShape,
                                    ambientColor = ChiaColors.RosePrimary.copy(alpha = 0.14f),
                                    spotColor = ChiaColors.RosePrimary.copy(alpha = 0.14f)
                                )
                                .clip(heroShape)
                                .background(MaterialTheme.colorScheme.surface)
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), heroShape)
                                .padding(18.dp)
                        ) {
                            Column {
                                Text(
                                    text = when {
                                        ledger.currentBalance <= 0L -> "Đã thanh toán hết"
                                        isTheyOwe -> "${ledger.personName} đang nợ bạn"
                                        else -> "Bạn đang nợ ${ledger.personName}"
                                    },
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = SplittingEngine.formatVND(ledger.currentBalance),
                                    style = MaterialTheme.typography.headlineLarge,
                                    color = if (isTheyOwe) tealColor else MaterialTheme.colorScheme.primary,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                                if (ledger.dueDate.isNotBlank()) {
                                    Spacer(Modifier.height(4.dp))
                                    val todayIso = SplittingEngine.todayIso()
                                    val overdue = ledger.currentBalance > 0L && ledger.dueDate < todayIso
                                    Text(
                                        text = if (overdue) "Quá hẹn thanh toán: ${ledger.dueDate}"
                                        else "Hẹn thanh toán: ${ledger.dueDate}",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = if (overdue) MaterialTheme.colorScheme.error else ChiaColors.AmberAccent,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                                Spacer(Modifier.height(14.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Button(
                                        onClick = { entryModalType = "add" },
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(16.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 11.dp)
                                    ) {
                                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(17.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text(
                                            text = if (isTheyOwe) "Ghi thêm" else "Nợ thêm",
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    OutlinedButton(
                                        onClick = { entryModalType = "subtract" },
                                        enabled = ledger.currentBalance > 0L,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(16.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 11.dp)
                                    ) {
                                        Icon(Icons.Rounded.Remove, contentDescription = null, modifier = Modifier.size(17.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text(
                                            text = if (isTheyOwe) "Họ đã trả" else "Mình đã trả",
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }

                                Spacer(Modifier.height(12.dp))
                                if (isTheyOwe) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = "Cho ${ledger.personName} gửi ghi thêm (+) chờ duyệt",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Switch(
                                            checked = ledger.allowDebtorAdd,
                                            onCheckedChange = { onToggleAllowDebtorAdd(it) }
                                        )
                                    }
                                } else {
                                    Text(
                                        text = "Trên link: ${ledger.personName} tự trừ nợ khi đã nhận tiền; mọi khoản ghi thêm (+) gửi chờ bạn duyệt.",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }

                                Spacer(Modifier.height(8.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = onOpenShareSlip,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(16.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 11.dp)
                                    ) {
                                        Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(5.dp))
                                        Text(
                                            text = "Link phiếu nợ",
                                            style = MaterialTheme.typography.labelLarge,
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    if (ledger.direction == "they_owe_me" && ledger.currentBalance > 0L) {
                                        OutlinedButton(
                                            onClick = {
                                                onOpenQr(
                                                    VietQrModalData(
                                                        title = "VietQR thanh toán sổ nợ",
                                                        subtitle = "${ledger.personName} thanh toán cho bạn",
                                                        bankCode = profile?.bankCode.orEmpty(),
                                                        bankAccount = profile?.bankAccount.orEmpty(),
                                                        bankAccountName = profile?.bankAccountName.orEmpty(),
                                                        amount = ledger.currentBalance,
                                                        description = "Tra no ${ledger.personName}"
                                                    )
                                                )
                                            },
                                            modifier = Modifier.weight(1f),
                                            shape = RoundedCornerShape(16.dp),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 11.dp)
                                        ) {
                                            Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(5.dp))
                                            Text(
                                                text = "Mã VietQR",
                                                style = MaterialTheme.typography.labelLarge,
                                                maxLines = 1,
                                                softWrap = false,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                }
                                if (ledger.direction == "they_owe_me" && ledger.currentBalance > 0L) {
                                    Spacer(Modifier.height(8.dp))
                                    Button(
                                        onClick = onOpenReminder,
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(16.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = ChiaColors.AmberAccent,
                                            contentColor = Color.White
                                        ),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 11.dp)
                                    ) {
                                        Icon(Icons.Rounded.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text(
                                            text = "Nhắc nợ khéo & Đặt lịch hẹn",
                                            style = MaterialTheme.typography.labelLarge,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Pending approval requests from shared link
                    if (pendingRequests.isNotEmpty()) {
                        val hasOnlyAddReqs = pendingRequests.all { it.requestType == "add" }
                        val hasOnlySubReqs = pendingRequests.all { it.requestType != "add" }
                        item {
                            Text(
                                text = when {
                                    hasOnlyAddReqs -> "Chờ duyệt ghi thêm nợ (${pendingRequests.size})"
                                    hasOnlySubReqs -> "Chờ duyệt báo đã trả (${pendingRequests.size})"
                                    else -> "Chờ phê duyệt từ link (${pendingRequests.size})"
                                },
                                style = MaterialTheme.typography.titleMedium,
                                color = if (hasOnlyAddReqs) ChiaColors.AmberAccent else MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        items(pendingRequests, key = { it.id }) { req ->
                            val isAddReq = req.requestType == "add"
                            val pendingBg = if (isDark) Color(0xFF332615) else Color(0xFFFEF7DC)
                            val pendingBorder = if (isDark) Color(0xFF6B4E20) else Color(0xFFF5D98B)
                            Surface(
                                shape = RoundedCornerShape(22.dp),
                                color = pendingBg,
                                contentColor = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, pendingBorder, RoundedCornerShape(22.dp))
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = if (isAddReq) {
                                                "${ledger.personName} yêu cầu ghi thêm nợ"
                                            } else {
                                                "${ledger.personName} báo đã trả"
                                            },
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
                                            text = "${if (isAddReq) "+" else "-"}${SplittingEngine.formatVND(req.amount)}",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = if (isAddReq) ChiaColors.AmberAccent else tealColor,
                                            fontWeight = FontWeight.ExtraBold,
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                    if (req.note.isNotBlank()) {
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = req.note,
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Text(
                                        text = "Ngày ${req.entryDate}",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                    Spacer(Modifier.height(10.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(
                                            onClick = { onApproveRequest(req) },
                                            modifier = Modifier.weight(1f),
                                            shape = RoundedCornerShape(14.dp),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                                            colors = ButtonDefaults.buttonColors(
                                                containerColor = if (isAddReq) ChiaColors.AmberAccent else ChiaColors.TealPositive,
                                                contentColor = Color.White
                                            )
                                        ) {
                                            Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text(
                                                text = if (isAddReq) "Duyệt cộng nợ" else "Duyệt trừ nợ",
                                                style = MaterialTheme.typography.labelLarge,
                                                maxLines = 1,
                                                softWrap = false,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        OutlinedButton(
                                            onClick = { onRejectRequest(req) },
                                            modifier = Modifier.weight(1f),
                                            shape = RoundedCornerShape(14.dp),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp)
                                        ) {
                                            Icon(Icons.Rounded.Close, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text(
                                                text = "Từ chối",
                                                style = MaterialTheme.typography.labelLarge,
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

                    item {
                        Text(
                            text = "Lịch sử giao dịch (${entries.size})",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }

                    items(entries, key = { it.id }) { e ->
                        val isAdd = e.type == "add"
                        SwipeRevealCard(
                            rowId = "pentry_${e.id}",
                            actions = listOf(
                                SwipeActionItem(
                                    id = "del",
                                    label = "Xóa",
                                    icon = Icons.Rounded.DeleteOutline,
                                    tone = SwipeActionTone.ROSE,
                                    onClick = { onDeleteEntry(e) }
                                )
                            )
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = e.note.ifBlank {
                                            if (isAdd) {
                                                if (isTheyOwe) "Ghi thêm nợ" else "Nợ thêm"
                                            } else {
                                                if (isTheyOwe) "${ledger.personName} đã trả" else "Đã trả ${ledger.personName}"
                                            }
                                        },
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        softWrap = false,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "${e.entryDate} · Dư sau: ${SplittingEngine.formatVND(e.balanceAfter)}" +
                                            if (e.addedBy == "debtor") " · ${ledger.personName} gửi" else "",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        softWrap = false,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = "${if (isAdd) "+" else "-"}${SplittingEngine.formatVND(e.amount)}",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = if (isAdd) MaterialTheme.colorScheme.primary else tealColor,
                                    fontWeight = FontWeight.ExtraBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                    }
                }
            }

            // Floating Liquid Glass Dock
            LiquidGlassDock(
                items = listOf(
                    LiquidDockItem(
                        id = "personal",
                        label = "Bạn",
                        icon = Icons.Rounded.Person,
                        active = true,
                        badge = personalBadgeCount,
                        tone = DockTone.VIOLET,
                        onClick = onBack
                    ),
                    LiquidDockItem(
                        id = "groups",
                        label = "Nhóm",
                        icon = Icons.Rounded.Groups,
                        active = false,
                        badge = groupsBadgeCount,
                        tone = DockTone.ROSE,
                        onClick = onJumpToGroups
                    ),
                    LiquidDockItem(
                        id = "add_entry",
                        label = "Ghi thêm",
                        icon = Icons.Rounded.Add,
                        active = false,
                        tone = DockTone.AMBER,
                        onClick = { entryModalType = "add" }
                    ),
                    LiquidDockItem(
                        id = "settings",
                        label = "Cài đặt",
                        icon = Icons.Rounded.Settings,
                        active = false,
                        badge = settingsBadgeCount,
                        tone = DockTone.TEAL,
                        onClick = onJumpToSettings
                    )
                ),
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }

    val activeEntryModalType = entryModalType
    if (activeEntryModalType != null) {
        AddPersonalEntryDialog(
            type = activeEntryModalType,
            isTheyOwe = isTheyOwe,
            personName = ledger.personName,
            maxSubtract = ledger.currentBalance,
            onDismiss = { entryModalType = null },
            onSave = { amount, note ->
                entryModalType = null
                onAddEntry(activeEntryModalType, amount, note)
            }
        )
    }
}

@Composable
fun CreatePersonalLedgerDialog(
    onDismiss: () -> Unit,
    onCreate: (personName: String, direction: String, initialAmount: Long, note: String, dueDate: String) -> Unit
) {
    var personName by remember { mutableStateOf("") }
    var direction by remember { mutableStateOf("they_owe_me") }
    var amountText by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var dueDate by remember { mutableStateOf("") }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Tạo sổ nợ cá nhân",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            OutlinedTextField(
                value = personName,
                onValueChange = { personName = it },
                label = { Text("Tên người liên quan *") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = direction == "they_owe_me",
                    onClick = { direction = "they_owe_me" },
                    label = { Text("Họ nợ mình", maxLines = 1, softWrap = false) }
                )
                FilterChip(
                    selected = direction == "i_owe_them",
                    onClick = { direction = "i_owe_them" },
                    label = { Text("Mình nợ họ", maxLines = 1, softWrap = false) }
                )
            }

            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it.filter(Char::isDigit) },
                label = { Text("Số tiền ban đầu (VND)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Ghi chú") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = dueDate,
                onValueChange = { dueDate = it.take(10) },
                label = { Text("Hẹn thanh toán (YYYY-MM-DD, tùy chọn)") },
                placeholder = { Text("VD: ${SplittingEngine.todayIso()}") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(0.9f)
                ) {
                    Text("Hủy", maxLines = 1, softWrap = false)
                }
                Button(
                    enabled = personName.trim().isNotEmpty(),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = {
                        val amt = amountText.filter(Char::isDigit).toLongOrNull() ?: 0L
                        onCreate(personName, direction, amt, note, dueDate)
                    }
                ) {
                    Text("Tạo sổ", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
fun EditPersonalLedgerDialog(
    ledger: PersonalDebtLedger,
    onDismiss: () -> Unit,
    onSave: (personName: String, direction: String, note: String, dueDate: String) -> Unit
) {
    var personName by remember(ledger.id) { mutableStateOf(ledger.personName) }
    var direction by remember(ledger.id) { mutableStateOf(ledger.direction) }
    var note by remember(ledger.id) { mutableStateOf(ledger.note) }
    var dueDate by remember(ledger.id) { mutableStateOf(ledger.dueDate) }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Sửa sổ nợ cá nhân",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            OutlinedTextField(
                value = personName,
                onValueChange = { personName = it },
                label = { Text("Tên người liên quan *") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = direction == "they_owe_me",
                    onClick = { direction = "they_owe_me" },
                    label = { Text("Họ nợ mình", maxLines = 1, softWrap = false) }
                )
                FilterChip(
                    selected = direction == "i_owe_them",
                    onClick = { direction = "i_owe_them" },
                    label = { Text("Mình nợ họ", maxLines = 1, softWrap = false) }
                )
            }

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Ghi chú") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = dueDate,
                onValueChange = { dueDate = it.take(10) },
                label = { Text("Hẹn thanh toán (YYYY-MM-DD, tùy chọn)") },
                placeholder = { Text("VD: ${SplittingEngine.todayIso()}") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(0.9f)
                ) {
                    Text("Hủy", maxLines = 1, softWrap = false)
                }
                Button(
                    enabled = personName.trim().isNotEmpty(),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = { onSave(personName, direction, note, dueDate) }
                ) {
                    Text("Lưu thay đổi", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
private fun AddPersonalEntryDialog(
    type: String,
    isTheyOwe: Boolean,
    personName: String,
    maxSubtract: Long,
    onDismiss: () -> Unit,
    onSave: (amount: Long, note: String) -> Unit
) {
    var amountText by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    val amount = amountText.filter(Char::isDigit).toLongOrNull() ?: 0L
    val isAdd = type == "add"

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = if (isAdd) {
                    if (isTheyOwe) "Ghi thêm (+) vào sổ nợ" else "Ghi thêm (+) khoản mình nợ"
                } else {
                    if (isTheyOwe) "Ghi nhận $personName đã trả (-)" else "Ghi nhận mình đã trả (-)"
                },
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it.filter(Char::isDigit) },
                label = { Text("Số tiền (VND) *") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                supportingText = {
                    if (!isAdd && maxSubtract > 0L) {
                        Text(
                            if (isTheyOwe) "$personName hiện còn nợ: ${SplittingEngine.formatVND(maxSubtract)}"
                            else "Bạn hiện còn nợ $personName: ${SplittingEngine.formatVND(maxSubtract)}"
                        )
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )

            if (!isAdd && maxSubtract > 0L) {
                TextButton(onClick = { amountText = maxSubtract.toString() }) {
                    Text(
                        text = "${if (isTheyOwe) "Trả hết" else "Đã trả hết"} (${SplittingEngine.formatVND(maxSubtract)})",
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Nội dung") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(0.9f)
                ) {
                    Text("Hủy", maxLines = 1, softWrap = false)
                }
                Button(
                    enabled = amount > 0L,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = { onSave(amount, note) }
                ) {
                    Text(if (isAdd) "Cộng nợ" else "Trừ nợ", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}
