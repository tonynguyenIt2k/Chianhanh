package app.chianhanh.android.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.chianhanh.android.model.ConfirmDialogData
import app.chianhanh.android.ui.components.BankSettingsDialog
import app.chianhanh.android.ui.components.BrandMark
import app.chianhanh.android.ui.components.ConfirmActionDialog
import app.chianhanh.android.ui.components.UpdateAvailableBanner
import app.chianhanh.android.ui.components.VietQrDialog
import app.chianhanh.android.ui.components.sharePlainText
import app.chianhanh.android.ui.screens.AddExpenseDialog
import app.chianhanh.android.ui.screens.AddMemberDialog
import app.chianhanh.android.ui.screens.CreateGroupDialog
import app.chianhanh.android.ui.screens.CreatePersonalLedgerDialog
import app.chianhanh.android.ui.screens.GroupDetailScreen
import app.chianhanh.android.ui.screens.GroupsScreen
import app.chianhanh.android.ui.screens.LoginScreen
import app.chianhanh.android.ui.screens.PersonalDebtsListScreen
import app.chianhanh.android.ui.screens.PersonalLedgerDetailScreen
import app.chianhanh.android.ui.theme.ChiaNhanhTheme

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChiaNhanhApp(
    viewModel: ChiaNhanhViewModel,
    onLaunchGoogleSignIn: () -> Unit,
    onRequestNotificationPermission: () -> Unit,
    onThemeChanged: (Boolean) -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val systemDark = isSystemInDarkTheme()
    val isDark = state.darkThemeOverride ?: systemDark
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current

    LaunchedEffect(isDark) {
        onThemeChanged(isDark)
    }

    LaunchedEffect(state.snackbarMessage) {
        val msg = state.snackbarMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            viewModel.clearSnackbar()
        }
    }

    ChiaNhanhTheme(darkThemeOverride = state.darkThemeOverride) {
        Box(modifier = Modifier.fillMaxSize()) {
            when {
                !state.authChecked -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            BrandMark(size = 72.dp)
                            Spacer(Modifier.height(16.dp))
                            CircularProgressIndicator()
                        }
                    }
                }

                state.uid == null -> {
                    LoginScreen(
                        loading = state.authLoading,
                        onGoogleSignIn = onLaunchGoogleSignIn
                    )
                }

                state.selectedGroupId != null -> {
                    BackHandler { viewModel.closeGroup() }
                    GroupDetailScreen(
                        group = state.activeGroup,
                        profile = state.profile,
                        members = state.members,
                        expenses = state.expenses,
                        settlements = state.settlements,
                        activities = state.activities,
                        nativeNotificationsEnabled = state.nativeNotificationsEnabled,
                        onBack = { viewModel.closeGroup() },
                        onToggleNotifications = {
                            val next = !state.nativeNotificationsEnabled
                            if (next) onRequestNotificationPermission()
                            viewModel.toggleNativeNotifications(next)
                        },
                        onShareGroup = {
                            viewModel.createGroupShareLink { url ->
                                sharePlainText(
                                    context,
                                    "Xem chi tiêu nhóm \"${state.activeGroup?.name ?: "ChiaNhanh"}\": $url"
                                )
                            }
                        },
                        onOpenAddExpense = { viewModel.setAddExpenseModal(true) },
                        onDeleteExpense = { viewModel.requestDeleteExpense(it) },
                        onOpenAddMember = { viewModel.setAddMemberModal(true) },
                        onRemoveMember = { viewModel.requestRemoveMember(it) },
                        onMarkSettled = { t ->
                            viewModel.markTransferSettled(
                                fromMemberId = t.fromMemberId,
                                fromMemberName = t.fromMemberName,
                                toMemberId = t.toMemberId,
                                toMemberName = t.toMemberName,
                                amount = t.amount
                            )
                        },
                        onOpenQr = { viewModel.showQrModal(it) }
                    )
                }

                state.selectedLedger != null -> {
                    BackHandler { viewModel.closeLedger() }
                    val ledger = state.selectedLedger!!
                    PersonalLedgerDetailScreen(
                        ledger = ledger,
                        profile = state.profile,
                        entries = state.ledgerEntries,
                        pendingRequests = state.pendingPaymentRequests,
                        onBack = { viewModel.closeLedger() },
                        onAddEntry = { type, amount, note -> viewModel.addPersonalEntry(type, amount, note) },
                        onShareSlip = { allowAdd ->
                            viewModel.sharePersonalSlip(allowAdd) { url ->
                                sharePlainText(
                                    context,
                                    "Phiếu đối chiếu sổ nợ (${ledger.personName}): $url"
                                )
                            }
                        },
                        onOpenQr = { viewModel.showQrModal(it) },
                        onApproveRequest = { viewModel.approvePaymentRequest(it) },
                        onRejectRequest = { viewModel.rejectPaymentRequest(it) },
                        onDeleteLedger = { viewModel.requestDeletePersonalLedger(ledger) }
                    )
                }

                else -> {
                    Scaffold(
                        topBar = {
                            TopAppBar(
                                title = {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        BrandMark(size = 34.dp)
                                        Spacer(Modifier.width(10.dp))
                                        Column {
                                            Text(
                                                text = "ChiaNhanh",
                                                style = MaterialTheme.typography.titleLarge,
                                                fontWeight = FontWeight.ExtraBold
                                            )
                                            state.profile?.displayName?.takeIf { it.isNotBlank() }?.let { name ->
                                                Text(
                                                    text = name,
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                    }
                                },
                                actions = {
                                    IconButton(onClick = { viewModel.toggleTheme(isDark) }) {
                                        Icon(
                                            if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                            contentDescription = "Đổi giao diện Sáng/Tối"
                                        )
                                    }
                                    IconButton(onClick = { viewModel.setBankSettingsModal(true) }) {
                                        Icon(
                                            Icons.Rounded.AccountBalance,
                                            contentDescription = "Ngân hàng VietQR"
                                        )
                                    }
                                    IconButton(
                                        onClick = {
                                            viewModel.showConfirmDialog(
                                                ConfirmDialogData(
                                                    title = "Đăng xuất?",
                                                    message = "Bạn có chắc muốn đăng xuất khỏi tài khoản hiện tại?",
                                                    confirmLabel = "Đăng xuất",
                                                    onConfirm = {
                                                        viewModel.showConfirmDialog(null)
                                                        viewModel.signOut()
                                                    }
                                                )
                                            )
                                        }
                                    ) {
                                        Icon(
                                            Icons.AutoMirrored.Rounded.Logout,
                                            contentDescription = "Đăng xuất"
                                        )
                                    }
                                },
                                colors = TopAppBarDefaults.topAppBarColors(
                                    containerColor = MaterialTheme.colorScheme.background
                                )
                            )
                        },
                        bottomBar = {
                            NavigationBar(
                                containerColor = MaterialTheme.colorScheme.surface
                            ) {
                                NavigationBarItem(
                                    selected = state.activeTab == WorkspaceTab.GROUPS,
                                    onClick = { viewModel.setTab(WorkspaceTab.GROUPS) },
                                    icon = {
                                        BadgedBox(
                                            badge = {
                                                if (state.memberships.isNotEmpty()) {
                                                    Badge { Text(state.memberships.size.toString()) }
                                                }
                                            }
                                        ) {
                                            Icon(Icons.Rounded.Groups, contentDescription = "Chia nhóm")
                                        }
                                    },
                                    label = { Text("Chia nhóm") }
                                )
                                NavigationBarItem(
                                    selected = state.activeTab == WorkspaceTab.PERSONAL_DEBTS,
                                    onClick = { viewModel.setTab(WorkspaceTab.PERSONAL_DEBTS) },
                                    icon = {
                                        BadgedBox(
                                            badge = {
                                                if (state.totalPendingRequests > 0) {
                                                    Badge { Text(state.totalPendingRequests.toString()) }
                                                }
                                            }
                                        ) {
                                            Icon(Icons.Rounded.AccountBalanceWallet, contentDescription = "Sổ nợ")
                                        }
                                    },
                                    label = { Text("Sổ nợ") }
                                )
                            }
                        },
                        floatingActionButton = {
                            FloatingActionButton(
                                onClick = {
                                    if (state.activeTab == WorkspaceTab.GROUPS) {
                                        viewModel.setCreateGroupModal(true)
                                    } else {
                                        viewModel.setCreateLedgerModal(true)
                                    }
                                },
                                containerColor = MaterialTheme.colorScheme.primary,
                                contentColor = MaterialTheme.colorScheme.onPrimary,
                                shape = RoundedCornerShape(18.dp)
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = "Tạo mới")
                            }
                        }
                    ) { innerPadding ->
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding)
                        ) {
                            state.updateInfo?.let { update ->
                                UpdateAvailableBanner(
                                    info = update,
                                    onDismiss = { viewModel.dismissUpdateBanner() }
                                )
                            }

                            if (state.activeTab == WorkspaceTab.GROUPS) {
                                GroupsScreen(
                                    memberships = state.memberships,
                                    onOpenGroup = { viewModel.openGroup(it) },
                                    onDeleteGroup = { viewModel.requestDeleteGroup(it) },
                                    onOpenCreateGroup = { viewModel.setCreateGroupModal(true) }
                                )
                            } else {
                                PersonalDebtsListScreen(
                                    ledgers = state.personalLedgers,
                                    onOpenLedger = { viewModel.openLedger(it) },
                                    onDeleteLedger = { viewModel.requestDeletePersonalLedger(it) },
                                    onOpenCreateLedger = { viewModel.setCreateLedgerModal(true) }
                                )
                            }
                        }
                    }
                }
            }

            // Global Snackbar overlay
            SnackbarHost(
                hostState = snackbarHostState,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 84.dp, start = 16.dp, end = 16.dp)
            )

            // Global Modals
            if (state.openCreateGroupModal) {
                CreateGroupDialog(
                    onDismiss = { viewModel.setCreateGroupModal(false) },
                    onCreate = { name, desc, cat, rawMembers ->
                        viewModel.createGroup(name, desc, cat, rawMembers)
                    }
                )
            }

            if (state.openAddExpenseModal && state.members.isNotEmpty()) {
                AddExpenseDialog(
                    members = state.members,
                    onDismiss = { viewModel.setAddExpenseModal(false) },
                    onSave = { title, amount, cat, payer, splitType, splits, note, date ->
                        viewModel.addExpense(title, amount, cat, payer, splitType, splits, note, date)
                    }
                )
            }

            if (state.openAddMemberModal) {
                AddMemberDialog(
                    onDismiss = { viewModel.setAddMemberModal(false) },
                    onAdd = { name, bankCode, bankAccount, bankAccountName ->
                        viewModel.addMember(name, bankCode, bankAccount, bankAccountName)
                    }
                )
            }

            if (state.openCreateLedgerModal) {
                CreatePersonalLedgerDialog(
                    onDismiss = { viewModel.setCreateLedgerModal(false) },
                    onCreate = { personName, dir, amt, note ->
                        viewModel.createPersonalLedger(personName, dir, amt, note)
                    }
                )
            }

            if (state.openBankSettingsModal && state.profile != null) {
                BankSettingsDialog(
                    profile = state.profile!!,
                    onDismiss = { viewModel.setBankSettingsModal(false) },
                    onSave = { name, code, acc, accName ->
                        viewModel.saveBankSettings(name, code, acc, accName)
                    }
                )
            }

            state.qrModal?.let { qr ->
                VietQrDialog(
                    data = qr,
                    onDismiss = { viewModel.showQrModal(null) },
                    onCopied = { viewModel.showMessage(it) }
                )
            }

            state.confirmDialog?.let { dlg ->
                ConfirmActionDialog(
                    data = dlg,
                    onDismiss = { viewModel.showConfirmDialog(null) }
                )
            }
        }
    }
}
