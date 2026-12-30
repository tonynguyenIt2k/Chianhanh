package app.chianhanh.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.Balance
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsOff
import androidx.compose.material.icons.rounded.PendingActions
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.model.ActivityLog
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.DebtTransfer
import app.chianhanh.android.model.Expense
import app.chianhanh.android.model.ExpenseSplit
import app.chianhanh.android.model.Group
import app.chianhanh.android.model.GroupFundEntry
import app.chianhanh.android.model.GroupMember
import app.chianhanh.android.model.MemberBalance
import app.chianhanh.android.model.MemberPermissions
import app.chianhanh.android.model.PendingGroupChange
import app.chianhanh.android.model.RecurringExpense
import app.chianhanh.android.model.Settlement
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.model.VietQrModalData
import app.chianhanh.android.ui.components.AnalyticsWrapUpTab
import app.chianhanh.android.ui.components.ChiaBottomSheet
import app.chianhanh.android.ui.components.DockTone
import app.chianhanh.android.ui.components.FilterMenuOption
import app.chianhanh.android.ui.components.LiquidDockItem
import app.chianhanh.android.ui.components.LiquidGlassDock
import app.chianhanh.android.ui.components.PastelAmbientBackground
import app.chianhanh.android.ui.components.RecurringAndFundTab
import app.chianhanh.android.ui.components.SearchFilterBar
import app.chianhanh.android.ui.components.SwipeActionItem
import app.chianhanh.android.ui.components.SwipeActionTone
import app.chianhanh.android.ui.components.SwipeRevealCard
import app.chianhanh.android.ui.components.matchesSearchQuery
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.VietQrGenerator
import kotlin.math.abs
import kotlin.math.roundToInt

private fun expenseCategoryColor(code: String): Color = when (code) {
    "an_uong" -> Color(0xFFF43F5E)
    "di_chuyen" -> Color(0xFFF59E0B)
    "luu_tru" -> Color(0xFF8B5CF6)
    "vui_choi" -> Color(0xFFEC4899)
    "mua_sam" -> Color(0xFF14B8A6)
    else -> Color(0xFF64748B)
}

@Composable
fun GroupDetailScreen(
    group: Group?,
    profile: UserProfile?,
    members: List<GroupMember>,
    expenses: List<Expense>,
    settlements: List<Settlement>,
    activities: List<ActivityLog>,
    pendingApprovals: List<PendingGroupChange>,
    recurringExpenses: List<RecurringExpense>,
    fundEntries: List<GroupFundEntry>,
    isOwner: Boolean,
    busy: Boolean,
    personalBadgeCount: Int,
    groupsBadgeCount: Int,
    settingsBadgeCount: Int = 0,
    onBack: () -> Unit,
    onJumpToPersonal: () -> Unit,
    onJumpToSettings: () -> Unit,
    onShareGroup: () -> Unit,
    onOpenAddExpense: () -> Unit,
    onEditExpense: (Expense) -> Unit,
    onDeleteExpense: (Expense) -> Unit,
    onDeleteSettlement: (Settlement) -> Unit,
    onOpenAddMember: () -> Unit,
    onEditMemberBank: (GroupMember) -> Unit,
    onEditMemberRole: (GroupMember) -> Unit,
    onRemoveMember: (GroupMember) -> Unit,
    onMarkSettled: (DebtTransfer) -> Unit,
    onOpenQr: (VietQrModalData) -> Unit,
    onApprovePendingChange: (PendingGroupChange) -> Unit,
    onRejectPendingChange: (PendingGroupChange) -> Unit,
    onToggleRequireApproval: (Boolean) -> Unit,
    onToggleGuestEdit: (Boolean) -> Unit,
    onAddRecurring: (String, Long, String, GroupMember, String, String, String) -> Unit,
    onGenerateRecurring: (RecurringExpense) -> Unit,
    onToggleRecurring: (RecurringExpense) -> Unit,
    onDeleteRecurring: (RecurringExpense) -> Unit,
    onAddFundEntry: (String, String, Long, GroupMember?, String) -> Unit,
    onDeleteFundEntry: (GroupFundEntry) -> Unit,
    onMessage: (String) -> Unit,
    onDeleteGroup: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    val tabs = listOf("Tổng quan", "Chi tiêu", "Quỹ & Định kỳ", "Thống kê", "Thành viên", "Lịch sử", "Cài đặt")

    val balances = remember(members, expenses, settlements) {
        SplittingEngine.calculateMemberBalances(members, expenses, settlements)
    }
    val transfers = remember(balances) {
        SplittingEngine.simplifyDebts(balances)
    }
    val totalExpense = remember(expenses) { expenses.sumOf { it.amount } }
    val perPerson = remember(totalExpense, members) {
        if (members.isEmpty()) 0L else totalExpense / members.size
    }
    val totalToPay = remember(balances) {
        balances.filter { it.netBalance < -1L }.sumOf { abs(it.netBalance) }
    }
    val totalToReceive = remember(balances) {
        balances.filter { it.netBalance > 1L }.sumOf { it.netBalance }
    }

    PastelAmbientBackground {
        Box(modifier = Modifier.fillMaxSize()) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Sleek Pastel Frosted Top Header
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
                            text = group?.name ?: "Đang tải nhóm...",
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onBackground,
                            fontWeight = FontWeight.ExtraBold
                        )
                        if (group != null) {
                            Text(
                                text = "${CategoryLabels.groupLabel(group.category)} · ${members.size} thành viên",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier
                            .size(40.dp)
                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.7f), CircleShape)
                    ) {
                        IconButton(onClick = onShareGroup) {
                            Icon(
                                Icons.Rounded.Share,
                                contentDescription = "Chia sẻ nhóm",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }

                if (group == null) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                    return@PastelAmbientBackground
                }

                // Cute Segmented Frosted Pill Tabs (horizontally scrollable so 5 tabs never wrap)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.78f))
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(20.dp))
                        .padding(4.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        tabs.forEachIndexed { idx, title ->
                            val selected = selectedTab == idx
                            val label = if (idx == 0 && pendingApprovals.isNotEmpty()) {
                                "$title (${pendingApprovals.size})"
                            } else {
                                title
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(
                                        if (selected) {
                                            Brush.horizontalGradient(
                                                listOf(ChiaColors.RosePrimary, ChiaColors.PinkAccent)
                                            )
                                        } else {
                                            Brush.horizontalGradient(listOf(Color.Transparent, Color.Transparent))
                                        }
                                    )
                                    .clickable { selectedTab = idx }
                                    .padding(horizontal = 14.dp, vertical = 9.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = label,
                                    color = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontSize = 12.sp,
                                    fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }

                // Tab Content
                Box(modifier = Modifier.weight(1f)) {
                    when (selectedTab) {
                        0 -> OverviewTab(
                            group = group,
                            profile = profile,
                            members = members,
                            expenses = expenses,
                            pendingApprovals = pendingApprovals,
                            isOwner = isOwner,
                            busy = busy,
                            totalExpense = totalExpense,
                            perPerson = perPerson,
                            totalToPay = totalToPay,
                            totalToReceive = totalToReceive,
                            transfers = transfers,
                            balances = balances,
                            onMarkSettled = onMarkSettled,
                            onOpenQr = onOpenQr,
                            onApprovePendingChange = onApprovePendingChange,
                            onRejectPendingChange = onRejectPendingChange
                        )
                        1 -> ExpensesTab(
                            expenses = expenses,
                            settlements = settlements,
                            isOwner = isOwner,
                            onEditExpense = onEditExpense,
                            onDeleteExpense = onDeleteExpense,
                            onDeleteSettlement = onDeleteSettlement,
                            onOpenAddExpense = onOpenAddExpense
                        )
                        2 -> RecurringAndFundTab(
                            members = members,
                            recurringExpenses = recurringExpenses,
                            fundEntries = fundEntries,
                            onAddRecurring = onAddRecurring,
                            onGenerateRecurring = onGenerateRecurring,
                            onToggleRecurring = onToggleRecurring,
                            onDeleteRecurring = onDeleteRecurring,
                            onAddFundEntry = onAddFundEntry,
                            onDeleteFundEntry = onDeleteFundEntry
                        )
                        3 -> AnalyticsWrapUpTab(
                            group = group,
                            members = members,
                            expenses = expenses
                        )
                        4 -> MembersTab(
                            members = members,
                            currentUid = profile?.uid.orEmpty(),
                            isOwner = isOwner,
                            onEditMemberBank = onEditMemberBank,
                            onEditMemberRole = onEditMemberRole,
                            onRemoveMember = onRemoveMember,
                            onOpenAddMember = onOpenAddMember
                        )
                        5 -> ActivitiesTab(activities = activities)
                        else -> GroupSettingsTab(
                            group = group,
                            isOwner = isOwner,
                            busy = busy,
                            pendingCount = pendingApprovals.size,
                            onToggleRequireApproval = onToggleRequireApproval,
                            onToggleGuestEdit = onToggleGuestEdit,
                            onShareGroup = onShareGroup,
                            onJumpToSettings = onJumpToSettings,
                            onDeleteGroup = onDeleteGroup
                        )
                    }
                }
            }

            // Floating Liquid Glass Dock (Bạn · Nhóm · + Thêm · Cài đặt)
            LiquidGlassDock(
                items = listOf(
                    LiquidDockItem(
                        id = "personal",
                        label = "Bạn",
                        icon = Icons.Rounded.Person,
                        active = false,
                        badge = personalBadgeCount,
                        tone = DockTone.VIOLET,
                        onClick = onJumpToPersonal
                    ),
                    LiquidDockItem(
                        id = "groups",
                        label = "Nhóm",
                        icon = Icons.Rounded.Groups,
                        active = true,
                        badge = groupsBadgeCount,
                        tone = DockTone.ROSE,
                        onClick = onBack
                    ),
                    LiquidDockItem(
                        id = "add_action",
                        label = if (selectedTab == 4) "Thêm người" else "Thêm chi",
                        icon = if (selectedTab == 4) Icons.Rounded.PersonAdd else Icons.Rounded.Add,
                        active = false,
                        tone = DockTone.AMBER,
                        onClick = {
                            if (selectedTab == 4) onOpenAddMember() else onOpenAddExpense()
                        }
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
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OverviewTab(
    group: Group,
    profile: UserProfile?,
    members: List<GroupMember>,
    expenses: List<Expense>,
    pendingApprovals: List<PendingGroupChange>,
    isOwner: Boolean,
    busy: Boolean,
    totalExpense: Long,
    perPerson: Long,
    totalToPay: Long,
    totalToReceive: Long,
    transfers: List<DebtTransfer>,
    balances: List<MemberBalance>,
    onMarkSettled: (DebtTransfer) -> Unit,
    onOpenQr: (VietQrModalData) -> Unit,
    onApprovePendingChange: (PendingGroupChange) -> Unit,
    onRejectPendingChange: (PendingGroupChange) -> Unit
) {
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive

    val categoryBreakdown = remember(expenses, totalExpense) {
        if (totalExpense <= 0L) emptyList()
        else expenses
            .groupBy { it.category }
            .map { (cat, list) ->
                val sum = list.sumOf { it.amount }
                val pct = ((sum * 100.0) / totalExpense).roundToInt().coerceIn(1, 100)
                Triple(cat, sum, pct)
            }
            .sortedByDescending { it.second }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (pendingApprovals.isNotEmpty()) {
            item(key = "pending_approvals_banner") {
                PendingApprovalsCard(
                    pendingApprovals = pendingApprovals,
                    isOwner = isOwner,
                    busy = busy,
                    onApprove = onApprovePendingChange,
                    onReject = onRejectPendingChange
                )
            }
        }

        // 2x2 Pastel KPI Cards matching web
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                CuteKpiCard(
                    label = "Tổng chi",
                    value = SplittingEngine.formatVND(totalExpense),
                    sub = "${expenses.size} khoản",
                    accent = MaterialTheme.colorScheme.onSurface,
                    icon = Icons.Rounded.AccountBalanceWallet,
                    iconTint = ChiaColors.RosePrimary,
                    modifier = Modifier.weight(1f)
                )
                CuteKpiCard(
                    label = "Mỗi người",
                    value = SplittingEngine.formatVND(perPerson),
                    sub = "${members.size} thành viên",
                    accent = MaterialTheme.colorScheme.onSurface,
                    icon = Icons.Rounded.Groups,
                    iconTint = Color(0xFF8B5CF6),
                    modifier = Modifier.weight(1f)
                )
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                CuteKpiCard(
                    label = "Đóng thêm",
                    value = SplittingEngine.formatVND(totalToPay),
                    sub = "${balances.count { it.netBalance < -1L }} người thiếu",
                    accent = MaterialTheme.colorScheme.primary,
                    icon = Icons.Rounded.QrCode2,
                    iconTint = ChiaColors.AmberAccent,
                    modifier = Modifier.weight(1f)
                )
                CuteKpiCard(
                    label = "Hoàn lại",
                    value = SplittingEngine.formatVND(totalToReceive),
                    sub = "${balances.count { it.netBalance > 1L }} người thừa",
                    accent = tealColor,
                    icon = Icons.Rounded.Balance,
                    iconTint = tealColor,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Cơ cấu chi tiêu (Category Breakdown Card matching web)
        if (categoryBreakdown.isNotEmpty()) {
            item {
                val cardShape = RoundedCornerShape(24.dp)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(
                            elevation = if (isDark) 4.dp else 8.dp,
                            shape = cardShape,
                            ambientColor = ChiaColors.RosePrimary.copy(alpha = 0.12f),
                            spotColor = ChiaColors.RosePrimary.copy(alpha = 0.12f)
                        )
                        .clip(cardShape)
                        .background(MaterialTheme.colorScheme.surface)
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), cardShape)
                        .padding(16.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Cơ cấu chi tiêu",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${categoryBreakdown.size} mục",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false
                            )
                        }

                        // Multi-segment stacked bar
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(10.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.surfaceVariant),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            categoryBreakdown.forEach { (cat, sum, _) ->
                                val weight = (sum.toFloat() / totalExpense.toFloat()).coerceAtLeast(0.03f)
                                Box(
                                    modifier = Modifier
                                        .weight(weight)
                                        .fillMaxHeight()
                                        .clip(CircleShape)
                                        .background(expenseCategoryColor(cat))
                                )
                            }
                        }

                        // Category legend chips
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            categoryBreakdown.forEach { (cat, sum, pct) ->
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(9.dp)
                                            .clip(CircleShape)
                                            .background(expenseCategoryColor(cat))
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Column {
                                        Text(
                                            text = CategoryLabels.expenseLabel(cat),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            softWrap = false,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                            Text(
                                                text = SplittingEngine.formatCompactVND(sum),
                                                style = MaterialTheme.typography.labelLarge,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                fontWeight = FontWeight.Bold,
                                                maxLines = 1,
                                                softWrap = false
                                            )
                                            Text(
                                                text = "$pct%",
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
            }
        }

        // Hoàn tiền section header with "Kéo trái để thao tác" hint
        item {
            Spacer(Modifier.height(2.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Hoàn tiền (${transfers.size})",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (transfers.isNotEmpty()) {
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "Kéo trái để thao tác",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        if (transfers.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(22.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(22.dp))
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = tealColor)
                        Spacer(Modifier.width(12.dp))
                        Text(
                            text = "Nhóm hiện không còn khoản chênh lệch nào cần hoàn tiền.",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }
            }
        } else {
            items(
                items = transfers,
                key = { "${it.fromMemberId}_${it.toMemberId}_${it.amount}" }
            ) { transfer ->
                val creditor = members.firstOrNull { it.id == transfer.toMemberId }
                val bankCode = creditor?.bankCode?.takeIf { it.isNotBlank() }
                    ?: if (creditor?.linkedUid == profile?.uid) profile?.bankCode.orEmpty() else ""
                val bankAccount = creditor?.bankAccount?.takeIf { it.isNotBlank() }
                    ?: if (creditor?.linkedUid == profile?.uid) profile?.bankAccount.orEmpty() else ""
                val bankAccountName = creditor?.bankAccountName?.takeIf { it.isNotBlank() }
                    ?: if (creditor?.linkedUid == profile?.uid) profile?.bankAccountName.orEmpty() else ""

                val openQrAction = {
                    onOpenQr(
                        VietQrModalData(
                            title = "VietQR hoàn tiền",
                            subtitle = "${transfer.fromMemberName} chuyển cho ${transfer.toMemberName}",
                            bankCode = bankCode,
                            bankAccount = bankAccount,
                            bankAccountName = bankAccountName,
                            amount = transfer.amount,
                            description = "ChiaNhanh ${group.name} ${transfer.fromMemberName}"
                        )
                    )
                }

                SwipeRevealCard(
                    rowId = "transfer_${transfer.fromMemberId}_${transfer.toMemberId}",
                    actions = listOf(
                        SwipeActionItem(
                            id = "qr",
                            label = "VietQR",
                            icon = Icons.Rounded.QrCode2,
                            tone = SwipeActionTone.AMBER,
                            onClick = openQrAction
                        ),
                        SwipeActionItem(
                            id = "paid",
                            label = "Đã trả",
                            icon = Icons.Rounded.CheckCircle,
                            tone = SwipeActionTone.TEAL,
                            onClick = { onMarkSettled(transfer) }
                        )
                    ),
                    onClick = openQrAction
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(
                                text = transfer.fromMemberName,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false)
                            )
                            Text(
                                text = " → ",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false
                            )
                            Text(
                                text = transfer.toMemberName,
                                style = MaterialTheme.typography.titleMedium,
                                color = tealColor,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false)
                            )
                        }
                        Spacer(Modifier.width(10.dp))
                        Text(
                            text = SplittingEngine.formatVND(transfer.amount),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }

        // Tổng kết thành viên
        item {
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Tổng kết thành viên",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onBackground,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }

        items(balances, key = { it.memberId }) { b ->
            val cardShape = RoundedCornerShape(22.dp)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), cardShape)
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                if (b.netBalance >= 0L) {
                                    listOf(ChiaColors.TealPositive.copy(alpha = 0.2f), ChiaColors.TealPositive.copy(alpha = 0.08f))
                                } else {
                                    listOf(ChiaColors.RosePrimary.copy(alpha = 0.22f), ChiaColors.PinkAccent.copy(alpha = 0.1f))
                                }
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = b.memberName.take(1).uppercase(),
                        fontWeight = FontWeight.ExtraBold,
                        color = if (b.netBalance >= 0L) tealColor else MaterialTheme.colorScheme.primary,
                        maxLines = 1,
                        softWrap = false
                    )
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = b.memberName,
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Chi ${SplittingEngine.formatCompactVND(b.totalPaid)} · Phần ${SplittingEngine.formatCompactVND(b.totalOwed)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(Modifier.width(8.dp))
                val color = when {
                    b.netBalance > 1L -> tealColor
                    b.netBalance < -1L -> MaterialTheme.colorScheme.primary
                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                }
                val prefix = if (b.netBalance > 1L) "+" else ""
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = "$prefix${SplittingEngine.formatVND(b.netBalance)}",
                        style = MaterialTheme.typography.titleMedium,
                        color = color,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false
                    )
                    Text(
                        text = when {
                            b.netBalance > 1L -> "Được hoàn"
                            b.netBalance < -1L -> "Đóng thêm"
                            else -> "Đã cân"
                        },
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

@Composable
private fun CuteKpiCard(
    label: String,
    value: String,
    sub: String,
    accent: Color,
    icon: ImageVector,
    iconTint: Color,
    modifier: Modifier = Modifier
) {
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val cardShape = RoundedCornerShape(22.dp)
    Box(
        modifier = modifier
            .shadow(
                elevation = if (isDark) 4.dp else 8.dp,
                shape = cardShape,
                ambientColor = ChiaColors.RosePrimary.copy(alpha = 0.12f),
                spotColor = ChiaColors.RosePrimary.copy(alpha = 0.12f)
            )
            .clip(cardShape)
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), cardShape)
            .padding(14.dp)
    ) {
        Column {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis
                )
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(18.dp)
                )
            }
            Spacer(Modifier.height(8.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                color = accent,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = sub,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun ExpensesTab(
    expenses: List<Expense>,
    settlements: List<Settlement>,
    isOwner: Boolean,
    onEditExpense: (Expense) -> Unit,
    onDeleteExpense: (Expense) -> Unit,
    onDeleteSettlement: (Settlement) -> Unit,
    onOpenAddExpense: () -> Unit
) {
    if (expenses.isEmpty() && settlements.isEmpty()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(
                    Icons.Rounded.ReceiptLong,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(48.dp)
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "Chưa có khoản chi nào",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    softWrap = false
                )
                Spacer(Modifier.height(12.dp))
                Button(onClick = onOpenAddExpense, shape = RoundedCornerShape(16.dp)) {
                    Icon(Icons.Rounded.Add, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Thêm khoản chi đầu tiên", maxLines = 1, softWrap = false)
                }
            }
        }
        return
    }

    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive
    var search by remember { mutableStateOf("") }
    var txFilter by remember { mutableStateOf("all") }
    var categoryFilter by remember { mutableStateOf("all") }

    val txFilterOptions = remember(expenses.size, settlements.size) {
        listOf(
            FilterMenuOption("all", "Tất cả", expenses.size + settlements.size),
            FilterMenuOption("expenses", "Chi tiêu", expenses.size),
            FilterMenuOption("settlements", "Hoàn tiền", settlements.size)
        )
    }

    val categoryCounts = remember(expenses) {
        expenses.groupingBy { it.category }.eachCount()
    }

    val filteredExpenses = remember(expenses, search, categoryFilter) {
        expenses.filter { exp ->
            val catOk = categoryFilter == "all" || exp.category == categoryFilter
            val searchOk = matchesSearchQuery(
                search,
                exp.title,
                exp.paidByName,
                exp.note,
                exp.expenseDate,
                CategoryLabels.expenseLabel(exp.category)
            )
            catOk && searchOk
        }
    }

    val filteredSettlements = remember(settlements, search) {
        settlements.filter { s ->
            matchesSearchQuery(
                search,
                s.fromMemberName,
                s.toMemberName,
                s.note,
                s.paidDate
            )
        }
    }

    val showExpensesSection = txFilter == "all" || txFilter == "expenses"
    val showSettlementsSection =
        txFilter == "settlements" || (txFilter == "all" && filteredSettlements.isNotEmpty())
    val hasActiveFilter = search.isNotBlank() || txFilter != "all" || categoryFilter != "all"
    val visibleResultCount =
        (if (showExpensesSection) filteredExpenses.size else 0) +
            (if (showSettlementsSection) filteredSettlements.size else 0)

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            SearchFilterBar(
                query = search,
                onQueryChange = { search = it },
                placeholder = "Tìm khoản chi, người trả...",
                filterHeader = "Loại giao dịch",
                options = txFilterOptions,
                selectedKey = txFilter,
                onSelectKey = { selected ->
                    txFilter = selected
                    if (selected == "settlements") {
                        categoryFilter = "all"
                    }
                }
            )
        }

        if (txFilter != "settlements" && expenses.isNotEmpty()) {
            item {
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    item {
                        FilterChip(
                            selected = categoryFilter == "all",
                            onClick = { categoryFilter = "all" },
                            label = {
                                Text(
                                    text = "Tất cả (${expenses.size})",
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        )
                    }
                    items(
                        CategoryLabels.expenseCategories.filter { (code, _) ->
                            (categoryCounts[code] ?: 0) > 0 || categoryFilter == code
                        },
                        key = { it.first }
                    ) { (code, label) ->
                        val count = categoryCounts[code] ?: 0
                        FilterChip(
                            selected = categoryFilter == code,
                            onClick = {
                                categoryFilter = if (categoryFilter == code) "all" else code
                            },
                            label = {
                                Text(
                                    text = "$label ($count)",
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        )
                    }
                }
            }
        }

        if (visibleResultCount == 0 && hasActiveFilter) {
            item {
                Surface(
                    shape = RoundedCornerShape(22.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(
                            1.dp,
                            MaterialTheme.colorScheme.outline.copy(alpha = 0.65f),
                            RoundedCornerShape(22.dp)
                        )
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            Icons.Rounded.ReceiptLong,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(36.dp)
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Không tìm thấy giao dịch phù hợp",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(Modifier.height(10.dp))
                        OutlinedButton(
                            onClick = {
                                search = ""
                                txFilter = "all"
                                categoryFilter = "all"
                            },
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Text("Đặt lại bộ lọc", maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        }

        if (showExpensesSection && filteredExpenses.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Khoản chi (${filteredExpenses.size})",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false
                    )
                    Text(
                        text = "Kéo trái để sửa / xóa",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }

            items(filteredExpenses, key = { "exp_${it.id}" }) { exp ->
                val catColor = expenseCategoryColor(exp.category)
                SwipeRevealCard(
                    rowId = "exp_${exp.id}",
                    actions = listOf(
                        SwipeActionItem(
                            id = "edit",
                            label = "Sửa",
                            icon = Icons.Rounded.Edit,
                            tone = SwipeActionTone.AMBER,
                            onClick = { onEditExpense(exp) }
                        ),
                        SwipeActionItem(
                            id = "del",
                            label = "Xóa",
                            icon = Icons.Rounded.DeleteOutline,
                            tone = SwipeActionTone.ROSE,
                            onClick = { onDeleteExpense(exp) }
                        )
                    )
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(42.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(catColor.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.ReceiptLong,
                                contentDescription = null,
                                tint = catColor,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = exp.title,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "${exp.paidByName} trả · ${CategoryLabels.expenseLabel(exp.category)} · ${exp.splits.size} người",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (exp.note.isNotBlank()) {
                                Text(
                                    text = exp.note,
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
                                text = SplittingEngine.formatVND(exp.amount),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false
                            )
                            Text(
                                text = exp.expenseDate,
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

        if (showSettlementsSection && filteredSettlements.isNotEmpty()) {
            item {
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Đã hoàn tiền (${filteredSettlements.size})",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    softWrap = false
                )
            }

            items(filteredSettlements, key = { "stl_${it.id}" }) { s ->
                val settleActions = if (isOwner) {
                    listOf(
                        SwipeActionItem(
                            id = "cancel_stl",
                            label = "Hủy",
                            icon = Icons.Rounded.DeleteOutline,
                            tone = SwipeActionTone.ROSE,
                            onClick = { onDeleteSettlement(s) }
                        )
                    )
                } else {
                    emptyList()
                }
                SwipeRevealCard(
                    rowId = "stl_${s.id}",
                    actions = settleActions
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(13.dp))
                                .background(tealColor.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.CheckCircle,
                                contentDescription = null,
                                tint = tealColor,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${s.fromMemberName} → ${s.toMemberName}",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            val methodText = when (s.method) {
                                "vietqr" -> "VietQR"
                                "bank_transfer" -> "Chuyển khoản"
                                else -> "Tiền mặt"
                            }
                            Text(
                                text = if (s.note.isNotBlank()) "$methodText · ${s.note}" else methodText,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = SplittingEngine.formatVND(s.amount),
                                style = MaterialTheme.typography.titleMedium,
                                color = tealColor,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false
                            )
                            if (s.paidDate.isNotBlank()) {
                                Text(
                                    text = s.paidDate,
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
}

@Composable
private fun MembersTab(
    members: List<GroupMember>,
    currentUid: String,
    isOwner: Boolean,
    onEditMemberBank: (GroupMember) -> Unit,
    onEditMemberRole: (GroupMember) -> Unit,
    onRemoveMember: (GroupMember) -> Unit,
    onOpenAddMember: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${members.size} thành viên",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    softWrap = false
                )
                TextButton(onClick = onOpenAddMember) {
                    Icon(Icons.Rounded.PersonAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Thêm mới", maxLines = 1, softWrap = false)
                }
            }
        }

        items(members, key = { it.id }) { m ->
            val isSelf = currentUid.isNotBlank() && (m.id == currentUid || m.linkedUid == currentUid)
            val isMemberOwner = m.role == "owner"
            val actions = buildList {
                if (isSelf || (isOwner && !isMemberOwner)) {
                    add(
                        SwipeActionItem(
                            id = "bank",
                            label = "VietQR",
                            icon = Icons.Rounded.QrCode2,
                            tone = SwipeActionTone.VIOLET,
                            onClick = { onEditMemberBank(m) }
                        )
                    )
                }
                if (isOwner && !isMemberOwner) {
                    add(
                        SwipeActionItem(
                            id = "role",
                            label = "Quyền",
                            icon = Icons.Rounded.AdminPanelSettings,
                            tone = SwipeActionTone.AMBER,
                            onClick = { onEditMemberRole(m) }
                        )
                    )
                    add(
                        SwipeActionItem(
                            id = "remove",
                            label = "Xóa",
                            icon = Icons.Rounded.DeleteOutline,
                            tone = SwipeActionTone.ROSE,
                            onClick = { onRemoveMember(m) }
                        )
                    )
                }
            }

            SwipeRevealCard(
                rowId = "member_${m.id}",
                actions = actions
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(15.dp))
                            .background(
                                Brush.linearGradient(
                                    listOf(ChiaColors.RosePrimary.copy(alpha = 0.2f), ChiaColors.AmberAccent.copy(alpha = 0.16f))
                                )
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = m.name.take(1).uppercase(),
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = m.name,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = buildString {
                                append(CategoryLabels.roleLabel(m.role))
                                if (m.bankAccount.isNotBlank()) {
                                    append(" · ${m.bankCode} ${m.bankAccount}")
                                }
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (actions.isNotEmpty()) {
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Kéo trái",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.65f),
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ActivitiesTab(activities: List<ActivityLog>) {
    if (activities.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Chưa có lịch sử hoạt động", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        items(activities, key = { it.id }) { act ->
            val cardShape = RoundedCornerShape(20.dp)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), cardShape)
                    .padding(14.dp),
                verticalAlignment = Alignment.Top
            ) {
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Rounded.History,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp)
                    )
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = act.summary,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.Medium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(3.dp))
                    Text(
                        text = "${act.actorName} · ${SplittingEngine.formatDateTime(act.createdAtMillis)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
private fun PendingApprovalsCard(
    pendingApprovals: List<PendingGroupChange>,
    isOwner: Boolean,
    busy: Boolean,
    onApprove: (PendingGroupChange) -> Unit,
    onReject: (PendingGroupChange) -> Unit
) {
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val amberBg = if (isDark) Color(0xFF2D2315) else Color(0xFFFFFBEB)
    val amberBorder = if (isDark) Color(0xFF6B4E1D) else Color(0xFFFDE68A)
    val amberText = if (isDark) Color(0xFFFCD34D) else Color(0xFFB45309)
    val tealBtn = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive
    val cardShape = RoundedCornerShape(24.dp)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(cardShape)
            .background(amberBg)
            .border(1.dp, amberBorder, cardShape)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                Icons.Rounded.PendingActions,
                contentDescription = null,
                tint = amberText,
                modifier = Modifier.size(20.dp)
            )
            Text(
                text = "Thay đổi chờ duyệt (${pendingApprovals.size})",
                style = MaterialTheme.typography.titleMedium,
                color = amberText,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
        }

        pendingApprovals.forEach { change ->
            val typeLabel = when (change.changeType) {
                "expense_create" -> "Thêm chi"
                "expense_update" -> "Sửa chi"
                "expense_delete" -> "Xóa chi"
                "settlement_create" -> "Thanh toán"
                else -> "Thay đổi"
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(18.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${change.proposerName}${if (change.proposerIsGuest) " (Khách)" else ""}",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = typeLabel,
                        style = MaterialTheme.typography.labelMedium,
                        color = amberText,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false
                    )
                }

                Text(
                    text = change.summary,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )

                Text(
                    text = SplittingEngine.formatDateTime(change.createdAtMillis),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false
                )

                if (isOwner) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            enabled = !busy,
                            onClick = { onApprove(change) },
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = tealBtn,
                                contentColor = Color.White
                            ),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Duyệt", maxLines = 1, softWrap = false)
                        }
                        OutlinedButton(
                            enabled = !busy,
                            onClick = { onReject(change) },
                            shape = RoundedCornerShape(14.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Close, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Từ chối", maxLines = 1, softWrap = false)
                        }
                    }
                } else {
                    Text(
                        text = "Đang chờ trưởng nhóm duyệt",
                        style = MaterialTheme.typography.labelMedium,
                        color = amberText,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }
    }
}

@Composable
private fun GroupSettingsTab(
    group: Group,
    isOwner: Boolean,
    busy: Boolean,
    pendingCount: Int,
    onToggleRequireApproval: (Boolean) -> Unit,
    onToggleGuestEdit: (Boolean) -> Unit,
    onShareGroup: () -> Unit,
    onJumpToSettings: () -> Unit,
    onDeleteGroup: () -> Unit
) {
    val cardShape = RoundedCornerShape(24.dp)

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Card 1: Kiểm duyệt & Chỉnh sửa qua link
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), cardShape)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        Icons.Rounded.AdminPanelSettings,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = "Kiểm duyệt & Chỉnh sửa qua link",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text(
                            text = "Mọi thay đổi cần trưởng nhóm duyệt",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "Thêm/sửa/xóa chi tiêu hay báo đã trả sẽ chờ trưởng nhóm duyệt trước khi cập nhật.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = group.requireEditApproval,
                        enabled = isOwner && !busy,
                        onCheckedChange = onToggleRequireApproval,
                        colors = SwitchDefaults.colors(checkedTrackColor = ChiaColors.RosePrimary)
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text(
                            text = "Chỉnh sửa không cần đăng nhập",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "Người có link quyền Chỉnh sửa có thể mở web sửa ngay, mọi thay đổi vẫn chờ trưởng nhóm duyệt.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = group.guestEditEnabled,
                        enabled = isOwner && !busy,
                        onCheckedChange = onToggleGuestEdit,
                        colors = SwitchDefaults.colors(checkedTrackColor = ChiaColors.RosePrimary)
                    )
                }

                if (!isOwner) {
                    Text(
                        text = "Chỉ trưởng nhóm mới có thể bật/tắt các quy tắc kiểm duyệt trên.",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                OutlinedButton(
                    onClick = onShareGroup,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (pendingCount > 0) "Quản lý link chia sẻ ($pendingCount chờ duyệt)" else "Quản lý link chia sẻ & phân quyền",
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        // Card 2: Shortcut to unified App Settings on the Dock
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), cardShape)
                    .clickable { onJumpToSettings() }
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Icon(
                    Icons.Rounded.Settings,
                    contentDescription = null,
                    tint = ChiaColors.TealPositive,
                    modifier = Modifier.size(22.dp)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Cài đặt ứng dụng",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Giao diện, VietQR, thông báo & cập nhật",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Icon(
                    Icons.Rounded.ChevronRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        // Card 3: Xóa / Rời nhóm
        item {
            OutlinedButton(
                onClick = onDeleteGroup,
                shape = RoundedCornerShape(18.dp),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(
                    Icons.Rounded.DeleteOutline,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.error,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (isOwner) "Xóa nhóm này" else "Rời khỏi nhóm",
                    color = MaterialTheme.colorScheme.error,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}

@Composable
fun AddExpenseDialog(
    members: List<GroupMember>,
    requiresApproval: Boolean = false,
    initialExpense: Expense? = null,
    onDismiss: () -> Unit,
    onSave: (
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splitType: String,
        splits: List<ExpenseSplit>,
        note: String,
        expenseDate: String
    ) -> Unit
) {
    val isEditing = initialExpense != null
    var title by remember(initialExpense?.id) { mutableStateOf(initialExpense?.title.orEmpty()) }
    var amountText by remember(initialExpense?.id) { mutableStateOf(initialExpense?.amount?.toString().orEmpty()) }
    var category by remember(initialExpense?.id) { mutableStateOf(initialExpense?.category ?: "an_uong") }
    var splitType by remember(initialExpense?.id) { mutableStateOf(initialExpense?.splitType ?: "equal") }
    var note by remember(initialExpense?.id) { mutableStateOf(initialExpense?.note.orEmpty()) }
    var payerId by remember(members, initialExpense?.id) {
        mutableStateOf(initialExpense?.paidByMemberId?.takeIf { id -> members.any { it.id == id } } ?: members.firstOrNull()?.id.orEmpty())
    }
    val selectedMemberIds = remember(members, initialExpense?.id) {
        mutableStateMapOf<String, Boolean>().apply {
            if (initialExpense != null && initialExpense.splits.isNotEmpty()) {
                val included = initialExpense.splits.map { it.memberId }.toSet()
                members.forEach { put(it.id, it.id in included) }
            } else {
                members.forEach { put(it.id, true) }
            }
        }
    }
    val pctInputs = remember(members, initialExpense?.id) {
        mutableStateMapOf<String, String>().apply {
            val defaultPct = if (members.isNotEmpty()) (100 / members.size).toString() else "0"
            members.forEach { m ->
                val existingPct = initialExpense?.splits?.firstOrNull { it.memberId == m.id }?.percentage
                put(m.id, if (existingPct != null && initialExpense.splitType == "percentage") {
                    if (existingPct % 1.0 == 0.0) existingPct.toInt().toString() else "%.1f".format(existingPct)
                } else {
                    defaultPct
                })
            }
        }
    }

    val amount = amountText.filter(Char::isDigit).toLongOrNull() ?: 0L
    val payer = members.firstOrNull { it.id == payerId } ?: members.firstOrNull()
    val participants = members.filter { selectedMemberIds[it.id] == true }

    val pctSum = if (splitType == "percentage") {
        participants.sumOf { pctInputs[it.id]?.toDoubleOrNull() ?: 0.0 }
    } else 100.0

    val canSubmit = title.trim().isNotEmpty() &&
        amount > 0L &&
        payer != null &&
        participants.isNotEmpty() &&
        (splitType == "equal" || abs(pctSum - 100.0) < 0.1)

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = when {
                    isEditing && requiresApproval -> "Đề xuất sửa khoản chi"
                    isEditing -> "Sửa khoản chi"
                    requiresApproval -> "Đề xuất khoản chi mới"
                    else -> "Thêm khoản chi mới"
                },
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            if (requiresApproval) {
                val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
                val noticeBg = if (isDark) Color(0xFF2D2315) else Color(0xFFFFFBEB)
                val noticeText = if (isDark) Color(0xFFFCD34D) else Color(0xFFB45309)
                Text(
                    text = "Khoản chi này sẽ được gửi cho trưởng nhóm duyệt trước khi cộng vào quỹ nhóm.",
                    style = MaterialTheme.typography.bodySmall,
                    color = noticeText,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(noticeBg)
                        .padding(12.dp)
                )
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Tên khoản chi *") },
                placeholder = { Text("VD: Lẩu nướng, Tiền phòng, Grab...") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it.filter(Char::isDigit) },
                label = { Text("Số tiền (VND) *") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                supportingText = {
                    if (amount > 0L) Text(SplittingEngine.formatVND(amount))
                },
                modifier = Modifier.fillMaxWidth()
            )

            Text(
                text = "Danh mục",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(CategoryLabels.expenseCategories) { (code, label) ->
                    FilterChip(
                        selected = category == code,
                        onClick = { category = code },
                        label = { Text(label, maxLines = 1, softWrap = false) }
                    )
                }
            }

            Text(
                text = "Ai đã trả tiền?",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(members) { m ->
                    FilterChip(
                        selected = payerId == m.id,
                        onClick = { payerId = m.id },
                        label = { Text(m.name, maxLines = 1, softWrap = false) }
                    )
                }
            }

            Text(
                text = "Cách chia",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = splitType == "equal",
                    onClick = { splitType = "equal" },
                    label = { Text("Chia đều", maxLines = 1, softWrap = false) }
                )
                FilterChip(
                    selected = splitType == "percentage",
                    onClick = { splitType = "percentage" },
                    label = { Text("Theo %", maxLines = 1, softWrap = false) }
                )
            }

            Text(
                text = "Người tham gia chia (${participants.size})",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            members.forEach { m ->
                val checked = selectedMemberIds[m.id] == true
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { selectedMemberIds[m.id] = !checked },
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Checkbox(
                        checked = checked,
                        onCheckedChange = { selectedMemberIds[m.id] = it }
                    )
                    Text(
                        text = m.name,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    if (splitType == "percentage" && checked) {
                        OutlinedTextField(
                            value = pctInputs[m.id].orEmpty(),
                            onValueChange = { v -> pctInputs[m.id] = v.filter { it.isDigit() || it == '.' } },
                            suffix = { Text("%") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.width(88.dp)
                        )
                    }
                }
            }

            if (splitType == "percentage") {
                Text(
                    text = "Tổng phần trăm: ${"%.1f".format(pctSum)}% (cần đúng 100%)",
                    style = MaterialTheme.typography.labelMedium,
                    color = if (abs(pctSum - 100.0) < 0.1) ChiaColors.TealPositive else MaterialTheme.colorScheme.error
                )
            }

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Ghi chú (không bắt buộc)") },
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
                    enabled = canSubmit,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = {
                        if (payer == null) return@Button
                        val splits = if (splitType == "equal") {
                            SplittingEngine.computeEqualSplits(amount, participants)
                        } else {
                            SplittingEngine.computePercentageSplits(
                                amount,
                                participants.map { it to (pctInputs[it.id]?.toDoubleOrNull() ?: 0.0) }
                            )
                        }
                        onSave(
                            title,
                            amount,
                            category,
                            payer,
                            splitType,
                            splits,
                            note,
                            initialExpense?.expenseDate?.ifBlank { SplittingEngine.todayIso() } ?: SplittingEngine.todayIso()
                        )
                    }
                ) {
                    Text(
                        text = when {
                            requiresApproval -> "Gửi chờ duyệt"
                            isEditing -> "Lưu thay đổi"
                            else -> "Lưu khoản chi"
                        },
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }
    }
}

@Composable
fun AddMemberDialog(
    onDismiss: () -> Unit,
    onAdd: (name: String, bankCode: String, bankAccount: String, bankAccountName: String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var bankCode by remember { mutableStateOf("VCB") }
    var bankAccount by remember { mutableStateOf("") }
    var bankAccountName by remember { mutableStateOf("") }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Thêm thành viên",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Tên thành viên *") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Text(
                text = "Ngân hàng VietQR (tùy chọn)",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(VietQrGenerator.VIETNAM_BANKS) { bank ->
                    FilterChip(
                        selected = bankCode == bank.code,
                        onClick = { bankCode = bank.code },
                        label = { Text(bank.shortName, maxLines = 1, softWrap = false) }
                    )
                }
            }

            OutlinedTextField(
                value = bankAccount,
                onValueChange = { bankAccount = it.filter { ch -> ch.isDigit() || ch.isLetter() } },
                label = { Text("Số tài khoản (tùy chọn)") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = bankAccountName,
                onValueChange = { bankAccountName = it },
                label = { Text("Tên chủ TK (tùy chọn)") },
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
                    enabled = name.trim().isNotEmpty(),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = {
                        onAdd(
                            name,
                            if (bankAccount.isNotBlank()) bankCode else "",
                            bankAccount,
                            bankAccountName
                        )
                    }
                ) {
                    Text("Thêm thành viên", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
fun EditMemberBankDialog(
    member: GroupMember,
    onDismiss: () -> Unit,
    onSave: (bankCode: String, bankAccount: String, bankAccountName: String) -> Unit
) {
    var bankCode by remember(member.id) { mutableStateOf(member.bankCode.ifBlank { "VCB" }) }
    var bankAccount by remember(member.id) { mutableStateOf(member.bankAccount) }
    var bankAccountName by remember(member.id) { mutableStateOf(member.bankAccountName) }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "VietQR · ${member.name}",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(VietQrGenerator.VIETNAM_BANKS) { bank ->
                    FilterChip(
                        selected = bankCode == bank.code,
                        onClick = { bankCode = bank.code },
                        label = { Text(bank.shortName, maxLines = 1, softWrap = false) }
                    )
                }
            }

            OutlinedTextField(
                value = bankAccount,
                onValueChange = { bankAccount = it.filter { ch -> ch.isDigit() || ch.isLetter() } },
                label = { Text("Số tài khoản") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = bankAccountName,
                onValueChange = { bankAccountName = it },
                label = { Text("Tên chủ tài khoản") },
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
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = {
                        onSave(
                            if (bankAccount.isNotBlank()) bankCode else "",
                            bankAccount,
                            bankAccountName
                        )
                    }
                ) {
                    Text("Lưu VietQR", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
fun EditMemberRoleDialog(
    member: GroupMember,
    onDismiss: () -> Unit,
    onSave: (role: String, permissions: MemberPermissions) -> Unit
) {
    var role by remember(member.id) { mutableStateOf(if (member.role in listOf("editor", "tracker", "viewer")) member.role else "viewer") }
    var perms by remember(member.id) { mutableStateOf(member.permissions) }

    fun applyPreset(nextRole: String) {
        role = nextRole
        perms = when (nextRole) {
            "editor" -> MemberPermissions.editor()
            "tracker" -> MemberPermissions.tracker()
            else -> MemberPermissions.viewer()
        }
    }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = "Phân quyền · ${member.name}",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("editor" to "Chỉnh sửa", "tracker" to "Theo dõi", "viewer" to "Chỉ xem").forEach { (code, label) ->
                    FilterChip(
                        selected = role == code,
                        onClick = { applyPreset(code) },
                        label = { Text(label, maxLines = 1, softWrap = false) }
                    )
                }
            }

            listOf<Triple<String, Boolean, (Boolean) -> Unit>>(
                Triple("Thêm khoản chi", perms.canAddExpense, { v -> perms = perms.copy(canAddExpense = v) }),
                Triple("Sửa khoản chi", perms.canEditExpense, { v -> perms = perms.copy(canEditExpense = v) }),
                Triple("Xóa khoản chi", perms.canDeleteExpense, { v -> perms = perms.copy(canDeleteExpense = v) }),
                Triple("Xác nhận thanh toán", perms.canSettleDebt, { v -> perms = perms.copy(canSettleDebt = v) }),
                Triple("Tạo link chia sẻ", perms.canCreateShareLink, { v -> perms = perms.copy(canCreateShareLink = v) }),
                Triple("Xem lịch sử hoạt động", perms.canViewActivityLog, { v -> perms = perms.copy(canViewActivityLog = v) })
            ).forEach { (label, checked, onChange) ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Switch(checked = checked, onCheckedChange = { onChange(it) })
                }
            }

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
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f),
                    onClick = { onSave(role, perms) }
                ) {
                    Text("Lưu quyền", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}
