package app.chianhanh.android.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.chianhanh.android.model.ConfirmDialogData
import app.chianhanh.android.ui.components.AppUpdateDialog
import app.chianhanh.android.ui.components.BankSettingsDialog
import app.chianhanh.android.ui.components.BillScannerBottomSheet
import app.chianhanh.android.ui.components.BrandMark
import app.chianhanh.android.ui.components.ConfirmActionDialog
import app.chianhanh.android.ui.components.DockTone
import app.chianhanh.android.ui.components.LiquidDockItem
import app.chianhanh.android.ui.components.LiquidGlassDock
import app.chianhanh.android.ui.components.PastelAmbientBackground
import app.chianhanh.android.ui.components.PersonalSlipShareBottomSheet
import app.chianhanh.android.ui.components.ShareLinksBottomSheet
import app.chianhanh.android.ui.components.SmartReminderBottomSheet
import app.chianhanh.android.ui.components.UpdateAvailableBanner
import app.chianhanh.android.ui.components.VietQrDialog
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

    val personalBadge = remember(state.personalLedgers, state.totalPendingRequests) {
        if (state.totalPendingRequests > 0) state.totalPendingRequests
        else state.personalLedgers.count { it.currentBalance > 0L }
    }
    val groupsBadge = state.memberships.size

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
                    PastelAmbientBackground {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                BrandMark(size = 74.dp)
                                Spacer(Modifier.height(18.dp))
                                CircularProgressIndicator()
                            }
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
                        pendingApprovals = state.pendingApprovals,
                        recurringExpenses = state.recurringExpenses,
                        fundEntries = state.fundEntries,
                        isOwner = state.isActiveGroupOwner,
                        isDarkTheme = isDark,
                        busy = state.busy,
                        nativeNotificationsEnabled = state.nativeNotificationsEnabled,
                        personalBadgeCount = personalBadge,
                        groupsBadgeCount = groupsBadge,
                        onBack = { viewModel.closeGroup() },
                        onJumpToPersonal = {
                            viewModel.closeGroup()
                            viewModel.setTab(WorkspaceTab.PERSONAL_DEBTS)
                        },
                        onToggleNotifications = {
                            val next = !state.nativeNotificationsEnabled
                            if (next) onRequestNotificationPermission()
                            viewModel.toggleNativeNotifications(next)
                        },
                        onToggleTheme = { viewModel.toggleTheme(isDark) },
                        onOpenBankSettings = { viewModel.setBankSettingsModal(true) },
                        onShareGroup = { viewModel.setShareLinksModal(true) },
                        onOpenBillScanner = {
                            if (state.members.isEmpty()) {
                                viewModel.showMessage("Nhóm chưa có thành viên để chia hóa đơn")
                            } else {
                                viewModel.setBillScannerModal(true)
                            }
                        },
                        onApplySmartGroupInput = { viewModel.applySmartGroupInput(it) },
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
                        onOpenQr = { viewModel.showQrModal(it) },
                        onApprovePendingChange = { viewModel.approvePendingChange(it) },
                        onRejectPendingChange = { viewModel.rejectPendingChange(it) },
                        onToggleRequireApproval = { enabled ->
                            viewModel.updateGroupSettings(requireEditApproval = enabled)
                        },
                        onToggleGuestEdit = { enabled ->
                            viewModel.updateGroupSettings(guestEditEnabled = enabled)
                        },
                        onAddRecurring = { title, amt, cat, payer, cadence, due, note ->
                            viewModel.addRecurringExpense(title, amt, cat, payer, cadence, due, note)
                        },
                        onGenerateRecurring = { viewModel.generateRecurringExpense(it) },
                        onToggleRecurring = { viewModel.toggleRecurringActive(it) },
                        onDeleteRecurring = { viewModel.requestDeleteRecurringExpense(it) },
                        onAddFundEntry = { type, title, amt, member, note ->
                            viewModel.addGroupFundEntry(type, title, amt, member, note)
                        },
                        onDeleteFundEntry = { viewModel.requestDeleteGroupFundEntry(it) },
                        onMessage = { viewModel.showMessage(it) },
                        onDeleteGroup = {
                            state.memberships.firstOrNull { it.groupId == state.selectedGroupId }?.let {
                                viewModel.requestDeleteGroup(it)
                            }
                        }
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
                        personalBadgeCount = personalBadge,
                        groupsBadgeCount = groupsBadge,
                        onBack = { viewModel.closeLedger() },
                        onJumpToGroups = {
                            viewModel.closeLedger()
                            viewModel.setTab(WorkspaceTab.GROUPS)
                        },
                        onAddEntry = { type, amount, note -> viewModel.addPersonalEntry(type, amount, note) },
                        onToggleAllowDebtorAdd = { allow -> viewModel.updatePersonalSlipPermission(allow) },
                        onOpenShareSlip = { viewModel.setPersonalSlipModal(true) },
                        onOpenReminder = { viewModel.setReminderLedgerId(ledger.id) },
                        onOpenQr = { viewModel.showQrModal(it) },
                        onApproveRequest = { viewModel.approvePaymentRequest(it) },
                        onRejectRequest = { viewModel.rejectPaymentRequest(it) },
                        onDeleteLedger = { viewModel.requestDeletePersonalLedger(ledger) }
                    )
                }

                else -> {
                    PastelAmbientBackground {
                        Box(modifier = Modifier.fillMaxSize()) {
                            Column(modifier = Modifier.fillMaxSize()) {
                                // Frosted Pastel Top Header
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .statusBarsPadding()
                                        .padding(horizontal = 16.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    BrandMark(size = 38.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "ChiaNhanh",
                                            style = MaterialTheme.typography.titleLarge,
                                            color = MaterialTheme.colorScheme.onBackground,
                                            fontWeight = FontWeight.ExtraBold,
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                        state.profile?.displayName?.takeIf { it.isNotBlank() }?.let { name ->
                                            Text(
                                                text = name,
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                softWrap = false,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }

                                    HeaderCircleButton(
                                        onClick = { viewModel.toggleTheme(isDark) },
                                        contentDescription = "Đổi giao diện Sáng/Tối",
                                        icon = if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    HeaderCircleButton(
                                        onClick = { viewModel.setBankSettingsModal(true) },
                                        contentDescription = "Ngân hàng VietQR",
                                        icon = Icons.Rounded.AccountBalance
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    HeaderCircleButton(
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
                                        },
                                        contentDescription = "Đăng xuất",
                                        icon = Icons.AutoMirrored.Rounded.Logout
                                    )
                                }

                                state.updateInfo?.let { update ->
                                    UpdateAvailableBanner(
                                        info = update,
                                        isDownloading = state.updateDownload.isDownloading,
                                        progress = state.updateDownload.progress,
                                        onOpenUpdate = { viewModel.openUpdateDialog() },
                                        onDismiss = { viewModel.dismissUpdateBanner() }
                                    )
                                }

                                Box(modifier = Modifier.weight(1f)) {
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
                                            profile = state.profile,
                                            pendingBankMatches = state.pendingBankMatches,
                                            bankListenerEnabled = state.bankListenerEnabled,
                                            onConfirmBankMatch = { viewModel.confirmBankMatch(it) },
                                            onDismissBankMatch = { viewModel.dismissBankMatch(it) },
                                            onApplySmartPersonalInput = { viewModel.applySmartPersonalInput(it) },
                                            onMessage = { viewModel.showMessage(it) },
                                            onOpenLedger = { viewModel.openLedger(it) },
                                            onDeleteLedger = { viewModel.requestDeletePersonalLedger(it) },
                                            onOpenQr = { viewModel.showQrModal(it) },
                                            onOpenCreateLedger = { viewModel.setCreateLedgerModal(true) }
                                        )
                                    }
                                }
                            }

                            // Floating Liquid Glass Dock matching web (Bạn · Nhóm · + Tạo mới)
                            LiquidGlassDock(
                                items = listOf(
                                    LiquidDockItem(
                                        id = "personal",
                                        label = "Bạn",
                                        icon = Icons.Rounded.Person,
                                        active = state.activeTab == WorkspaceTab.PERSONAL_DEBTS,
                                        badge = personalBadge,
                                        tone = DockTone.VIOLET,
                                        onClick = { viewModel.setTab(WorkspaceTab.PERSONAL_DEBTS) }
                                    ),
                                    LiquidDockItem(
                                        id = "groups",
                                        label = "Nhóm",
                                        icon = Icons.Rounded.Groups,
                                        active = state.activeTab == WorkspaceTab.GROUPS,
                                        badge = groupsBadge,
                                        tone = DockTone.ROSE,
                                        onClick = { viewModel.setTab(WorkspaceTab.GROUPS) }
                                    ),
                                    LiquidDockItem(
                                        id = "create",
                                        label = if (state.activeTab == WorkspaceTab.GROUPS) "Tạo nhóm" else "Ghi nợ",
                                        icon = Icons.Rounded.Add,
                                        active = false,
                                        tone = DockTone.AMBER,
                                        onClick = {
                                            if (state.activeTab == WorkspaceTab.GROUPS) {
                                                viewModel.setCreateGroupModal(true)
                                            } else {
                                                viewModel.setCreateLedgerModal(true)
                                            }
                                        }
                                    )
                                ),
                                modifier = Modifier.align(Alignment.BottomCenter)
                            )
                        }
                    }
                }
            }

            // Global Snackbar overlay positioned above the floating Liquid Glass Dock
            SnackbarHost(
                hostState = snackbarHostState,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 96.dp, start = 16.dp, end = 16.dp)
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
                    requiresApproval = state.requiresApproval,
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

            if (state.openShareLinksModal && state.activeGroup != null) {
                ShareLinksBottomSheet(
                    group = state.activeGroup!!,
                    shareLinks = state.shareLinks,
                    canCreateShareLink = state.canCreateShareLink,
                    busy = state.busy,
                    onCreateLink = { mode, onReady ->
                        viewModel.createGroupShareLink(mode, onReady)
                    },
                    onToggleLink = { link -> viewModel.toggleGroupShareLink(link) },
                    onDeleteLink = { link -> viewModel.deleteGroupShareLink(link) },
                    onCopied = { viewModel.showMessage(it) },
                    onDismiss = { viewModel.setShareLinksModal(false) }
                )
            }

            if (state.openPersonalSlipModal && state.selectedLedger != null) {
                PersonalSlipShareBottomSheet(
                    ledger = state.selectedLedger!!,
                    busy = state.busy,
                    onToggleAllowDebtorAdd = { allow -> viewModel.updatePersonalSlipPermission(allow) },
                    onCreateOrGetUrl = { allow, onReady -> viewModel.sharePersonalSlip(allow, onReady) },
                    onRevokeSlip = { viewModel.requestRevokePersonalSlip() },
                    onCopied = { viewModel.showMessage(it) },
                    onDismiss = { viewModel.setPersonalSlipModal(false) }
                )
            }

            if (state.openBillScannerModal && state.members.isNotEmpty()) {
                BillScannerBottomSheet(
                    members = state.members,
                    defaultPayer = state.currentMember ?: state.members.firstOrNull(),
                    onDismiss = { viewModel.setBillScannerModal(false) },
                    onConfirmExpense = { title, amount, cat, payer, splitType, splits, note, date ->
                        viewModel.addExpense(title, amount, cat, payer, splitType, splits, note, date)
                    },
                    onMessage = { viewModel.showMessage(it) }
                )
            }

            state.openReminderLedgerId?.let { remId ->
                val remLedger = state.personalLedgers.firstOrNull { it.id == remId }
                if (remLedger != null) {
                    SmartReminderBottomSheet(
                        ledger = remLedger,
                        profile = state.profile,
                        onSaveDueDate = { due -> viewModel.updatePersonalDueDate(remLedger, due) },
                        onDismiss = { viewModel.setReminderLedgerId(null) },
                        onMessage = { viewModel.showMessage(it) }
                    )
                }
            }

            if (state.openCreateLedgerModal) {
                CreatePersonalLedgerDialog(
                    onDismiss = { viewModel.setCreateLedgerModal(false) },
                    onCreate = { personName, dir, amt, note, dueDate ->
                        viewModel.createPersonalLedger(personName, dir, amt, note, dueDate)
                    }
                )
            }

            if (state.openBankSettingsModal && state.profile != null) {
                BankSettingsDialog(
                    profile = state.profile!!,
                    checkingUpdate = state.checkingUpdate,
                    hasUpdate = state.updateInfo != null,
                    onCheckForUpdates = { viewModel.checkForUpdates(manual = true) },
                    onDismiss = { viewModel.setBankSettingsModal(false) },
                    onSave = { name, code, acc, accName ->
                        viewModel.saveBankSettings(name, code, acc, accName)
                    }
                )
            }

            if (state.showUpdateDialog && state.updateInfo != null) {
                AppUpdateDialog(
                    info = state.updateInfo!!,
                    downloadState = state.updateDownload,
                    onStartDownload = { viewModel.startUpdateDownloadAndInstall() },
                    onInstallDownloaded = { viewModel.triggerPendingApkInstall() },
                    onDismiss = { viewModel.dismissUpdateDialog() }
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

@Composable
private fun HeaderCircleButton(
    onClick: () -> Unit,
    contentDescription: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector
) {
    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        modifier = Modifier
            .size(38.dp)
            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.7f), CircleShape)
    ) {
        IconButton(onClick = onClick) {
            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.size(19.dp)
            )
        }
    }
}
