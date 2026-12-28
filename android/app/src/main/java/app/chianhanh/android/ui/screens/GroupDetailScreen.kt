package app.chianhanh.android.ui.screens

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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsOff
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import app.chianhanh.android.model.ActivityLog
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.DebtTransfer
import app.chianhanh.android.model.Expense
import app.chianhanh.android.model.ExpenseSplit
import app.chianhanh.android.model.Group
import app.chianhanh.android.model.GroupMember
import app.chianhanh.android.model.MemberBalance
import app.chianhanh.android.model.Settlement
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.model.VietQrModalData
import app.chianhanh.android.ui.components.sharePlainText
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.VietQrGenerator
import kotlin.math.abs

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GroupDetailScreen(
    group: Group?,
    profile: UserProfile?,
    members: List<GroupMember>,
    expenses: List<Expense>,
    settlements: List<Settlement>,
    activities: List<ActivityLog>,
    nativeNotificationsEnabled: Boolean,
    onBack: () -> Unit,
    onToggleNotifications: () -> Unit,
    onShareGroup: () -> Unit,
    onOpenAddExpense: () -> Unit,
    onDeleteExpense: (Expense) -> Unit,
    onOpenAddMember: () -> Unit,
    onRemoveMember: (GroupMember) -> Unit,
    onMarkSettled: (DebtTransfer) -> Unit,
    onOpenQr: (VietQrModalData) -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    val tabs = listOf("Tổng quan", "Chi tiêu", "Thành viên", "Lịch sử")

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

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = group?.name ?: "Đang tải nhóm...",
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.titleLarge
                        )
                        if (group != null) {
                            Text(
                                text = "${CategoryLabels.groupLabel(group.category)} · ${members.size} thành viên",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Quay lại")
                    }
                },
                actions = {
                    IconButton(onClick = onToggleNotifications) {
                        Icon(
                            if (nativeNotificationsEnabled) Icons.Rounded.NotificationsActive else Icons.Rounded.NotificationsOff,
                            contentDescription = "Thông báo native",
                            tint = if (nativeNotificationsEnabled) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(onClick = onShareGroup) {
                        Icon(Icons.Rounded.Share, contentDescription = "Chia sẻ nhóm")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background
                )
            )
        },
        floatingActionButton = {
            if (group != null && (selectedTab == 0 || selectedTab == 1)) {
                FloatingActionButton(
                    onClick = onOpenAddExpense,
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    shape = RoundedCornerShape(18.dp)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = "Thêm khoản chi")
                }
            } else if (group != null && selectedTab == 2) {
                FloatingActionButton(
                    onClick = onOpenAddMember,
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    shape = RoundedCornerShape(18.dp)
                ) {
                    Icon(Icons.Rounded.PersonAdd, contentDescription = "Thêm thành viên")
                }
            }
        }
    ) { innerPadding ->
        if (group == null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator()
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            TabRow(
                selectedTabIndex = selectedTab,
                containerColor = MaterialTheme.colorScheme.background
            ) {
                tabs.forEachIndexed { idx, title ->
                    Tab(
                        selected = selectedTab == idx,
                        onClick = { selectedTab = idx },
                        text = {
                            Text(
                                text = title,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                fontWeight = if (selectedTab == idx) FontWeight.Bold else FontWeight.Medium
                            )
                        }
                    )
                }
            }

            when (selectedTab) {
                0 -> OverviewTab(
                    group = group,
                    profile = profile,
                    members = members,
                    expenseCount = expenses.size,
                    totalExpense = totalExpense,
                    perPerson = perPerson,
                    totalToPay = totalToPay,
                    totalToReceive = totalToReceive,
                    transfers = transfers,
                    balances = balances,
                    onMarkSettled = onMarkSettled,
                    onOpenQr = onOpenQr
                )
                1 -> ExpensesTab(
                    expenses = expenses,
                    onDeleteExpense = onDeleteExpense,
                    onOpenAddExpense = onOpenAddExpense
                )
                2 -> MembersTab(
                    members = members,
                    onRemoveMember = onRemoveMember,
                    onOpenAddMember = onOpenAddMember
                )
                else -> ActivitiesTab(activities = activities)
            }
        }
    }
}

@Composable
private fun OverviewTab(
    group: Group,
    profile: UserProfile?,
    members: List<GroupMember>,
    expenseCount: Int,
    totalExpense: Long,
    perPerson: Long,
    totalToPay: Long,
    totalToReceive: Long,
    transfers: List<DebtTransfer>,
    balances: List<MemberBalance>,
    onMarkSettled: (DebtTransfer) -> Unit,
    onOpenQr: (VietQrModalData) -> Unit
) {
    val tealColor = if (MaterialTheme.colorScheme.background == ChiaColors.DarkBg) {
        ChiaColors.TealPositiveDark
    } else {
        ChiaColors.TealPositive
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                KpiCard(
                    label = "Tổng chi",
                    value = SplittingEngine.formatVND(totalExpense),
                    sub = "$expenseCount khoản",
                    accent = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f)
                )
                KpiCard(
                    label = "Mỗi người",
                    value = SplittingEngine.formatVND(perPerson),
                    sub = "${members.size} thành viên",
                    accent = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                KpiCard(
                    label = "Đóng thêm",
                    value = SplittingEngine.formatVND(totalToPay),
                    sub = "${balances.count { it.netBalance < -1L }} người thiếu",
                    accent = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.weight(1f)
                )
                KpiCard(
                    label = "Hoàn lại",
                    value = SplittingEngine.formatVND(totalToReceive),
                    sub = "${balances.count { it.netBalance > 1L }} người thừa",
                    accent = tealColor,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        item {
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Hoàn tiền tối ưu (${transfers.size})",
                style = MaterialTheme.typography.titleMedium
            )
        }

        if (transfers.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(18.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = tealColor)
                        Spacer(Modifier.width(12.dp))
                        Text(
                            text = "Tuyệt vời! Nhóm hiện không còn khoản chênh lệch nào cần hoàn tiền.",
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }
            }
        } else {
            items(transfers) { transfer ->
                val creditor = members.firstOrNull { it.id == transfer.toMemberId }
                val bankCode = creditor?.bankCode?.takeIf { it.isNotBlank() }
                    ?: if (creditor?.linkedUid == profile?.uid) profile?.bankCode.orEmpty() else ""
                val bankAccount = creditor?.bankAccount?.takeIf { it.isNotBlank() }
                    ?: if (creditor?.linkedUid == profile?.uid) profile?.bankAccount.orEmpty() else ""
                val bankAccountName = creditor?.bankAccountName?.takeIf { it.isNotBlank() }
                    ?: if (creditor?.linkedUid == profile?.uid) profile?.bankAccountName.orEmpty() else ""

                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${transfer.fromMemberName} → ${transfer.toMemberName}",
                                    style = MaterialTheme.typography.titleMedium
                                )
                                Text(
                                    text = "Chuyển cho ${transfer.toMemberName}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(
                                text = SplittingEngine.formatVND(transfer.amount),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Spacer(Modifier.height(12.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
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
                                },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Mã VietQR")
                            }
                            Button(
                                onClick = { onMarkSettled(transfer) },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Rounded.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Đã trả")
                            }
                        }
                    }
                }
            }
        }

        item {
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Tổng kết thành viên",
                style = MaterialTheme.typography.titleMedium
            )
        }

        items(balances, key = { it.memberId }) { b ->
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(b.memberName, style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = "Chi ${SplittingEngine.formatCompactVND(b.totalPaid)} · Phần ${SplittingEngine.formatCompactVND(b.totalOwed)}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    val color = when {
                        b.netBalance > 1L -> tealColor
                        b.netBalance < -1L -> MaterialTheme.colorScheme.primary
                        else -> MaterialTheme.colorScheme.onSurfaceVariant
                    }
                    val prefix = if (b.netBalance > 1L) "+" else ""
                    Text(
                        text = "$prefix${SplittingEngine.formatVND(b.netBalance)}",
                        style = MaterialTheme.typography.titleMedium,
                        color = color,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}

@Composable
private fun KpiCard(
    label: String,
    value: String,
    sub: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                color = accent,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = sub,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun ExpensesTab(
    expenses: List<Expense>,
    onDeleteExpense: (Expense) -> Unit,
    onOpenAddExpense: () -> Unit
) {
    if (expenses.isEmpty()) {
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
                Text("Chưa có khoản chi nào", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                Button(onClick = onOpenAddExpense) {
                    Icon(Icons.Rounded.Add, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Thêm khoản chi đầu tiên")
                }
            }
        }
        return
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        items(expenses, key = { it.id }) { exp ->
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(exp.title, style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = "${exp.paidByName} trả · ${CategoryLabels.expenseLabel(exp.category)} · ${exp.splits.size} người chia",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (exp.note.isNotBlank()) {
                            Text(
                                text = exp.note,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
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
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = exp.expenseDate,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(onClick = { onDeleteExpense(exp) }) {
                        Icon(
                            Icons.Rounded.DeleteOutline,
                            contentDescription = "Xóa khoản chi",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MembersTab(
    members: List<GroupMember>,
    onRemoveMember: (GroupMember) -> Unit,
    onOpenAddMember: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            OutlinedButton(
                onClick = onOpenAddMember,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp)
            ) {
                Icon(Icons.Rounded.PersonAdd, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text("Thêm thành viên mới")
            }
        }

        items(members, key = { it.id }) { m ->
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.size(44.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = m.name.take(1).uppercase(),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(m.name, style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = buildString {
                                append(CategoryLabels.roleLabel(m.role))
                                if (m.bankAccount.isNotBlank()) {
                                    append(" · ${m.bankCode} ${m.bankAccount}")
                                }
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (m.role != "owner") {
                        IconButton(onClick = { onRemoveMember(m) }) {
                            Icon(
                                Icons.Rounded.DeleteOutline,
                                contentDescription = "Xóa thành viên",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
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
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        items(activities, key = { it.id }) { act ->
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Icon(
                        Icons.Rounded.History,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.padding(top = 2.dp)
                    )
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(act.summary, style = MaterialTheme.typography.bodyMedium)
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = "${act.actorName} · ${SplittingEngine.formatDateTime(act.createdAtMillis)}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun AddExpenseDialog(
    members: List<GroupMember>,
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
    var title by remember { mutableStateOf("") }
    var amountText by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("an_uong") }
    var splitType by remember { mutableStateOf("equal") }
    var note by remember { mutableStateOf("") }
    var payerId by remember(members) { mutableStateOf(members.firstOrNull()?.id.orEmpty()) }
    val selectedMemberIds = remember(members) {
        mutableStateMapOf<String, Boolean>().apply {
            members.forEach { put(it.id, true) }
        }
    }
    val pctInputs = remember(members) {
        mutableStateMapOf<String, String>().apply {
            val defaultPct = if (members.isNotEmpty()) (100 / members.size).toString() else "0"
            members.forEach { put(it.id, defaultPct) }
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

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("Thêm khoản chi mới", style = MaterialTheme.typography.titleLarge)

                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Tên khoản chi *") },
                    placeholder = { Text("VD: Lẩu nướng, Tiền phòng, Grab...") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it.filter(Char::isDigit) },
                    label = { Text("Số tiền (VND) *") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    supportingText = {
                        if (amount > 0L) Text(SplittingEngine.formatVND(amount))
                    },
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Danh mục", style = MaterialTheme.typography.labelLarge)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(CategoryLabels.expenseCategories) { (code, label) ->
                        FilterChip(
                            selected = category == code,
                            onClick = { category = code },
                            label = { Text(label) }
                        )
                    }
                }

                Text("Ai đã trả tiền?", style = MaterialTheme.typography.labelLarge)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(members) { m ->
                        FilterChip(
                            selected = payerId == m.id,
                            onClick = { payerId = m.id },
                            label = { Text(m.name) }
                        )
                    }
                }

                Text("Cách chia", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = splitType == "equal",
                        onClick = { splitType = "equal" },
                        label = { Text("Chia đều") }
                    )
                    FilterChip(
                        selected = splitType == "percentage",
                        onClick = { splitType = "percentage" },
                        label = { Text("Theo %") }
                    )
                }

                Text("Người tham gia chia (${participants.size})", style = MaterialTheme.typography.labelLarge)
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
                        Text(m.name, modifier = Modifier.weight(1f))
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
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) { Text("Hủy") }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        enabled = canSubmit,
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
                                SplittingEngine.todayIso()
                            )
                        }
                    ) {
                        Text("Lưu khoản chi")
                    }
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

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("Thêm thành viên", style = MaterialTheme.typography.titleLarge)

                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Tên thành viên *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Ngân hàng VietQR (tùy chọn)", style = MaterialTheme.typography.labelLarge)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(VietQrGenerator.VIETNAM_BANKS) { bank ->
                        FilterChip(
                            selected = bankCode == bank.code,
                            onClick = { bankCode = bank.code },
                            label = { Text(bank.shortName) }
                        )
                    }
                }

                OutlinedTextField(
                    value = bankAccount,
                    onValueChange = { bankAccount = it.filter { ch -> ch.isDigit() || ch.isLetter() } },
                    label = { Text("Số tài khoản (tùy chọn)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = bankAccountName,
                    onValueChange = { bankAccountName = it },
                    label = { Text("Tên chủ TK (tùy chọn)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) { Text("Hủy") }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        enabled = name.trim().isNotEmpty(),
                        onClick = {
                            onAdd(
                                name,
                                if (bankAccount.isNotBlank()) bankCode else "",
                                bankAccount,
                                bankAccountName
                            )
                        }
                    ) {
                        Text("Thêm")
                    }
                }
            }
        }
    }
}
