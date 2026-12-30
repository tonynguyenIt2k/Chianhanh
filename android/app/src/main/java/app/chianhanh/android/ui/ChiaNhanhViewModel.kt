package app.chianhanh.android.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.chianhanh.android.BuildConfig
import app.chianhanh.android.ChiaNhanhWidgetProvider
import app.chianhanh.android.data.ChiaNhanhRepository
import app.chianhanh.android.data.FirebaseManager
import app.chianhanh.android.model.ActivityLog
import app.chianhanh.android.model.AppUpdateInfo
import app.chianhanh.android.model.ConfirmDialogData
import app.chianhanh.android.model.Expense
import app.chianhanh.android.model.ExpenseSplit
import app.chianhanh.android.model.Group
import app.chianhanh.android.model.GroupFundEntry
import app.chianhanh.android.model.GroupMember
import app.chianhanh.android.model.MemberPermissions
import app.chianhanh.android.model.PendingBankMatch
import app.chianhanh.android.model.PendingGroupChange
import app.chianhanh.android.model.PersonalDebtEntry
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.PersonalDebtPaymentRequest
import app.chianhanh.android.model.RecurringExpense
import app.chianhanh.android.model.Settlement
import app.chianhanh.android.model.ShareLink
import app.chianhanh.android.model.UpdateDownloadState
import app.chianhanh.android.model.UserMembership
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.model.VietQrModalData
import app.chianhanh.android.util.BankMatchStore
import app.chianhanh.android.util.NativeNotificationHelper
import app.chianhanh.android.util.ParsedNaturalInput
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.UpdateChecker
import app.chianhanh.android.util.VietQrGenerator
import app.chianhanh.android.util.WidgetDataStore
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class WorkspaceTab {
    GROUPS,
    PERSONAL_DEBTS,
    SETTINGS
}

data class ChiaNhanhUiState(
    val authChecked: Boolean = false,
    val authLoading: Boolean = false,
    val uid: String? = null,
    val profile: UserProfile? = null,
    val darkThemeOverride: Boolean? = null,
    val activeTab: WorkspaceTab = WorkspaceTab.GROUPS,

    // Groups
    val memberships: List<UserMembership> = emptyList(),
    val selectedGroupId: String? = null,
    val activeGroup: Group? = null,
    val members: List<GroupMember> = emptyList(),
    val expenses: List<Expense> = emptyList(),
    val settlements: List<Settlement> = emptyList(),
    val activities: List<ActivityLog> = emptyList(),
    val shareLinks: List<ShareLink> = emptyList(),
    val pendingChanges: List<PendingGroupChange> = emptyList(),
    val recurringExpenses: List<RecurringExpense> = emptyList(),
    val fundEntries: List<GroupFundEntry> = emptyList(),

    // Personal Debts & Auto Bank Matcher
    val personalLedgers: List<PersonalDebtLedger> = emptyList(),
    val selectedLedgerId: String? = null,
    val ledgerEntries: List<PersonalDebtEntry> = emptyList(),
    val pendingPaymentRequests: List<PersonalDebtPaymentRequest> = emptyList(),
    val pendingBankMatches: List<PendingBankMatch> = emptyList(),
    val bankListenerEnabled: Boolean = false,

    // Modals & Deep Links
    val openCreateGroupModal: Boolean = false,
    val openAddExpenseModal: Boolean = false,
    val openBillScannerModal: Boolean = false,
    val openAiAssistantModal: Boolean = false,
    val pendingScanGroupId: String? = null,
    val openAddMemberModal: Boolean = false,
    val openShareLinksModal: Boolean = false,
    val openPersonalSlipModal: Boolean = false,
    val openCreateLedgerModal: Boolean = false,
    val openBankSettingsModal: Boolean = false,
    val openReminderLedgerId: String? = null,
    val editingGroupMembership: UserMembership? = null,
    val editingExpense: Expense? = null,
    val editingLedger: PersonalDebtLedger? = null,
    val editingMemberBank: GroupMember? = null,
    val editingMemberRole: GroupMember? = null,
    val qrModal: VietQrModalData? = null,
    val confirmDialog: ConfirmDialogData? = null,

    // Alerts & Updates
    val nativeNotificationsEnabled: Boolean = true,
    val snackbarMessage: String? = null,
    val updateInfo: AppUpdateInfo? = null,
    val showUpdateDialog: Boolean = false,
    val checkingUpdate: Boolean = false,
    val updateDownload: UpdateDownloadState = UpdateDownloadState(),
    val busy: Boolean = false
) {
    val selectedLedger: PersonalDebtLedger?
        get() = personalLedgers.firstOrNull { it.id == selectedLedgerId }

    val currentMember: GroupMember?
        get() = members.firstOrNull { it.id == uid || (uid != null && it.linkedUid == uid) }

    val isActiveGroupOwner: Boolean
        get() = (activeGroup != null && activeGroup.ownerId == uid) ||
            currentMember?.role == "owner"

    val requiresApproval: Boolean
        get() = !isActiveGroupOwner && (activeGroup?.requireEditApproval ?: true)

    val pendingApprovals: List<PendingGroupChange>
        get() = pendingChanges.filter { it.status == "pending" }

    val canCreateShareLink: Boolean
        get() = isActiveGroupOwner ||
            currentMember?.permissions?.canCreateShareLink == true

    val totalPendingRequests: Int
        get() = personalLedgers.sumOf { it.pendingRequestCount }
}

class ChiaNhanhViewModel(application: Application) : AndroidViewModel(application) {

    private val repo = ChiaNhanhRepository()

    private val _uiState = MutableStateFlow(ChiaNhanhUiState())
    val uiState: StateFlow<ChiaNhanhUiState> = _uiState.asStateFlow()

    private var userJobs: MutableList<Job> = mutableListOf()
    private var groupJobs: MutableList<Job> = mutableListOf()
    private var ledgerJobs: MutableList<Job> = mutableListOf()

    private var seenActivityIds = mutableSetOf<String>()
    private var initialActivityLoadedForGroup: String? = null
    private var prevPendingCounts = mutableMapOf<String, Int>()
    private var pendingWidgetAction: String? = null
    private var pendingDeepLinkGroupId: String? = null
    private var pendingDeepLinkLedgerId: String? = null
    private var pendingConfirmBankMatchId: String? = null
    private var notifiedDueReminderThisSession: Boolean = false

    private var updateDownloadJob: Job? = null

    init {
        FirebaseManager.init(application)
        NativeNotificationHelper.ensureChannel(application)
        refreshBankMatcherState()

        checkForUpdates(manual = false)

        viewModelScope.launch {
            repo.observeAuthUser().collect { user ->
                cancelUserSubscriptions()
                if (user == null) {
                    WidgetDataStore.clearAll(getApplication())
                    BankMatchStore.clearAll(getApplication())
                    ChiaNhanhWidgetProvider.refreshAllWidgets(getApplication())
                    _uiState.update {
                        it.copy(
                            authChecked = true,
                            authLoading = false,
                            uid = null,
                            profile = null,
                            memberships = emptyList(),
                            selectedGroupId = null,
                            activeGroup = null,
                            members = emptyList(),
                            expenses = emptyList(),
                            settlements = emptyList(),
                            activities = emptyList(),
                            personalLedgers = emptyList(),
                            selectedLedgerId = null,
                            ledgerEntries = emptyList(),
                            pendingPaymentRequests = emptyList()
                        )
                    }
                } else {
                    _uiState.update { it.copy(authChecked = true, authLoading = false, uid = user.uid) }
                    launch {
                        try {
                            val profile = repo.ensureUserProfile(user)
                            _uiState.update { it.copy(profile = profile) }
                        } catch (e: Exception) {
                            showMessage("Lỗi tải hồ sơ: ${e.message}")
                        }
                    }
                    subscribeUserData(user.uid)
                }
            }
        }
    }

    private fun cancelUserSubscriptions() {
        userJobs.forEach { it.cancel() }
        userJobs.clear()
        cancelGroupSubscriptions()
        cancelLedgerSubscriptions()
    }

    private fun cancelGroupSubscriptions() {
        groupJobs.forEach { it.cancel() }
        groupJobs.clear()
    }

    private fun cancelLedgerSubscriptions() {
        ledgerJobs.forEach { it.cancel() }
        ledgerJobs.clear()
    }

    private fun subscribeUserData(uid: String) {
        userJobs += viewModelScope.launch {
            repo.observeUserProfile(uid).collect { prof ->
                if (prof != null) _uiState.update { it.copy(profile = prof) }
            }
        }

        userJobs += viewModelScope.launch {
            repo.observeMemberships(uid).collect { list ->
                _uiState.update { it.copy(memberships = list) }
                WidgetDataStore.saveGroups(getApplication(), list)
                ChiaNhanhWidgetProvider.refreshAllWidgets(getApplication())

                val targetGroupId = pendingDeepLinkGroupId
                if (!targetGroupId.isNullOrBlank() && list.any { it.groupId == targetGroupId }) {
                    pendingDeepLinkGroupId = null
                    _uiState.update { it.copy(activeTab = WorkspaceTab.GROUPS) }
                    openGroup(targetGroupId)
                } else if (pendingWidgetAction == "add-expense" && list.isNotEmpty()) {
                    pendingWidgetAction = null
                    openGroup(list.first().groupId)
                    _uiState.update { it.copy(openAddExpenseModal = true) }
                }
            }
        }

        userJobs += viewModelScope.launch {
            repo.observePersonalLedgers(uid).collect { ledgers ->
                val state = _uiState.value
                if (prevPendingCounts.isNotEmpty() && state.nativeNotificationsEnabled) {
                    for (ledger in ledgers) {
                        val oldCount = prevPendingCounts[ledger.id] ?: 0
                        if (ledger.pendingRequestCount > oldCount) {
                            val isTheyOwe = ledger.direction == "they_owe_me"
                            NativeNotificationHelper.showNotification(
                                context = getApplication<Application>(),
                                title = if (isTheyOwe) "Có yêu cầu báo đã trả mới" else "Có yêu cầu ghi thêm nợ mới",
                                body = if (isTheyOwe) {
                                    "${ledger.personName} vừa báo đã trả trên sổ cá nhân. Chạm để duyệt."
                                } else {
                                    "${ledger.personName} vừa yêu cầu ghi thêm nợ trên sổ cá nhân. Chạm để duyệt."
                                },
                                deepLink = "chianhanh://open?mode=personal"
                            )
                        }
                    }
                }
                prevPendingCounts = ledgers.associate { it.id to it.pendingRequestCount }.toMutableMap()
                _uiState.update { it.copy(personalLedgers = ledgers) }
                WidgetDataStore.saveDebts(getApplication(), ledgers)
                BankMatchStore.syncOpenDebts(getApplication(), ledgers)
                ChiaNhanhWidgetProvider.refreshAllWidgets(getApplication())

                if (!notifiedDueReminderThisSession && state.nativeNotificationsEnabled) {
                    val today = SplittingEngine.todayIso()
                    val dueLedgers = ledgers.filter {
                        it.direction == "they_owe_me" &&
                            it.currentBalance > 0L &&
                            it.dueDate.isNotBlank() &&
                            it.dueDate <= today
                    }
                    if (dueLedgers.isNotEmpty()) {
                        notifiedDueReminderThisSession = true
                        val first = dueLedgers.first()
                        val bodyText = if (dueLedgers.size == 1) {
                            "${first.personName} đến hẹn thanh toán ${SplittingEngine.formatVND(first.currentBalance)} (${first.dueDate})."
                        } else {
                            "${dueLedgers.size} khoản nợ đã đến/quá hẹn thanh toán (gồm ${first.personName})."
                        }
                        NativeNotificationHelper.showNotification(
                            context = getApplication<Application>(),
                            title = "Nhắc hẹn thanh toán sổ nợ",
                            body = bodyText,
                            deepLink = "chianhanh://open?mode=personal&ledgerId=${first.id}"
                        )
                    }
                }

                val pendingMatchId = pendingConfirmBankMatchId
                if (!pendingMatchId.isNullOrBlank()) {
                    val match = BankMatchStore.getPendingMatches(getApplication()).firstOrNull { it.id == pendingMatchId }
                    if (match != null && ledgers.any { it.id == match.matchedLedgerId }) {
                        pendingConfirmBankMatchId = null
                        confirmBankMatch(match)
                    }
                }

                val targetLedgerId = pendingDeepLinkLedgerId
                if (!targetLedgerId.isNullOrBlank() && ledgers.any { it.id == targetLedgerId }) {
                    pendingDeepLinkLedgerId = null
                    _uiState.update {
                        it.copy(activeTab = WorkspaceTab.PERSONAL_DEBTS, selectedGroupId = null)
                    }
                    openLedger(targetLedgerId)
                }

                val currentLedgerId = _uiState.value.selectedLedgerId
                if (currentLedgerId != null && ledgers.none { it.id == currentLedgerId }) {
                    closeLedger()
                } else if (currentLedgerId != null) {
                    val active = ledgers.firstOrNull { it.id == currentLedgerId }
                    if (active != null && active.shareToken.isNotBlank()) {
                        subscribeLedgerPaymentRequests(active.shareToken)
                    }
                }
            }
        }
    }

    fun handleGoogleAuthCallback(idToken: String?, accessToken: String?) {
        if (idToken.isNullOrBlank() && accessToken.isNullOrBlank()) {
            showMessage("Đăng nhập Google chưa hoàn tất.")
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(authLoading = true) }
            try {
                repo.signInWithGoogleTokens(idToken, accessToken)
                showMessage("Đăng nhập thành công!")
            } catch (e: Exception) {
                _uiState.update { it.copy(authLoading = false) }
                showMessage("Không thể đăng nhập: ${e.message}")
            }
        }
    }

    fun handleDeepLink(
        mode: String?,
        action: String?,
        groupId: String? = null,
        ledgerId: String? = null,
        matchId: String? = null
    ) {
        refreshBankMatcherState()
        when (mode) {
            "personal" -> {
                _uiState.update {
                    it.copy(
                        activeTab = WorkspaceTab.PERSONAL_DEBTS,
                        selectedGroupId = null,
                        openCreateLedgerModal = action == "add-debt"
                    )
                }
                if (action == "confirm-bank-match" && !matchId.isNullOrBlank()) {
                    val match = BankMatchStore.getPendingMatches(getApplication()).firstOrNull { it.id == matchId }
                    if (match != null) {
                        if (_uiState.value.personalLedgers.any { it.id == match.matchedLedgerId }) {
                            confirmBankMatch(match)
                        } else {
                            pendingConfirmBankMatchId = matchId
                        }
                    }
                } else if (action == "bank-match" && !matchId.isNullOrBlank()) {
                    showMessage("Có giao dịch ngân hàng khớp sổ nợ — bấm xác nhận để tự gạch nợ.")
                }
                if (!ledgerId.isNullOrBlank()) {
                    if (_uiState.value.personalLedgers.any { it.id == ledgerId }) {
                        openLedger(ledgerId)
                    } else {
                        pendingDeepLinkLedgerId = ledgerId
                    }
                }
            }
            "group" -> {
                _uiState.update { it.copy(activeTab = WorkspaceTab.GROUPS) }
                if (!groupId.isNullOrBlank()) {
                    if (_uiState.value.memberships.any { it.groupId == groupId }) {
                        openGroup(groupId)
                    } else {
                        pendingDeepLinkGroupId = groupId
                    }
                } else if (action == "add-expense") {
                    val currentGroup = _uiState.value.selectedGroupId
                    val firstGroup = _uiState.value.memberships.firstOrNull()?.groupId
                    when {
                        currentGroup != null -> _uiState.update { it.copy(openAddExpenseModal = true) }
                        firstGroup != null -> {
                            openGroup(firstGroup)
                            _uiState.update { it.copy(openAddExpenseModal = true) }
                        }
                        else -> pendingWidgetAction = "add-expense"
                    }
                }
            }
        }
    }

    fun signOut() {
        repo.signOut()
    }

    fun toggleTheme(currentlyDark: Boolean) {
        _uiState.update { it.copy(darkThemeOverride = !currentlyDark) }
    }

    fun setTab(tab: WorkspaceTab) {
        _uiState.update { it.copy(activeTab = tab) }
    }

    fun toggleNativeNotifications(enabled: Boolean) {
        _uiState.update { it.copy(nativeNotificationsEnabled = enabled) }
        if (enabled) {
            NativeNotificationHelper.showNotification(
                context = getApplication<Application>(),
                title = "Đã bật thông báo ChiaNhanh",
                body = "Bạn sẽ nhận thông báo tức thì khi nhóm có chi tiêu mới hoặc sổ nợ cần duyệt."
            )
            showMessage("Đã bật thông báo native Android")
        } else {
            showMessage("Đã tắt thông báo tức thì")
        }
    }

    fun clearSnackbar() {
        _uiState.update { it.copy(snackbarMessage = null) }
    }

    fun showMessage(msg: String) {
        _uiState.update { it.copy(snackbarMessage = msg) }
    }

    fun checkForUpdates(manual: Boolean = false) {
        if (_uiState.value.checkingUpdate) return
        viewModelScope.launch {
            _uiState.update { it.copy(checkingUpdate = true) }
            try {
                val update = UpdateChecker.checkLatestRelease()
                if (update != null) {
                    _uiState.update {
                        it.copy(
                            updateInfo = update,
                            showUpdateDialog = manual || it.showUpdateDialog,
                            openBankSettingsModal = if (manual) false else it.openBankSettingsModal
                        )
                    }
                } else if (manual) {
                    showMessage("Bạn đang dùng bản mới nhất (v${BuildConfig.VERSION_NAME})")
                }
            } catch (_: Exception) {
                if (manual) {
                    showMessage("Không kiểm tra được bản mới. Hãy kiểm tra mạng.")
                }
            } finally {
                _uiState.update { it.copy(checkingUpdate = false) }
            }
        }
    }

    fun openUpdateDialog() {
        if (_uiState.value.updateInfo != null) {
            _uiState.update { it.copy(showUpdateDialog = true) }
        }
    }

    fun dismissUpdateDialog() {
        updateDownloadJob?.cancel()
        updateDownloadJob = null
        _uiState.update {
            it.copy(
                showUpdateDialog = false,
                updateDownload = it.updateDownload.copy(isDownloading = false)
            )
        }
    }

    fun dismissUpdateBanner() {
        _uiState.update { it.copy(updateInfo = null, showUpdateDialog = false) }
    }

    fun startUpdateDownloadAndInstall() {
        val info = _uiState.value.updateInfo ?: return
        val existingPath = _uiState.value.updateDownload.downloadedApkPath
        val existingFile = existingPath?.let { File(it) }
        if (existingFile != null && existingFile.exists() && existingFile.length() > 100_000L) {
            triggerApkInstall(existingFile)
            return
        }

        if (_uiState.value.updateDownload.isDownloading) return

        updateDownloadJob?.cancel()
        updateDownloadJob = viewModelScope.launch {
            _uiState.update {
                it.copy(
                    updateDownload = UpdateDownloadState(
                        isDownloading = true,
                        progress = 0f,
                        downloadedBytes = 0L,
                        totalBytes = info.fileSizeBytes
                    )
                )
            }
            try {
                val ctx = getApplication<Application>()
                val apkFile = UpdateChecker.downloadApk(
                    context = ctx,
                    info = info,
                    onProgress = { downloaded, total ->
                        val ratio = if (total > 0L) (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f
                        _uiState.update { st ->
                            st.copy(
                                updateDownload = st.updateDownload.copy(
                                    isDownloading = true,
                                    progress = ratio,
                                    downloadedBytes = downloaded,
                                    totalBytes = total
                                )
                            )
                        }
                    }
                )
                _uiState.update {
                    it.copy(
                        updateDownload = UpdateDownloadState(
                            isDownloading = false,
                            progress = 1f,
                            downloadedBytes = apkFile.length(),
                            totalBytes = apkFile.length(),
                            downloadedApkPath = apkFile.absolutePath
                        )
                    )
                }
                triggerApkInstall(apkFile)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        updateDownload = UpdateDownloadState(
                            isDownloading = false,
                            errorMessage = e.message ?: "Không thể tải file APK."
                        )
                    )
                }
            }
        }
    }

    fun onAppResumed() {
        refreshBankMatcherState()
        val dl = _uiState.value.updateDownload
        if (dl.needsInstallPermission && !dl.downloadedApkPath.isNullOrBlank()) {
            val ctx = getApplication<Application>()
            if (UpdateChecker.canRequestPackageInstalls(ctx)) {
                triggerPendingApkInstall()
            }
        }
    }

    fun refreshBankMatcherState() {
        val ctx = getApplication<Application>()
        _uiState.update {
            it.copy(
                bankListenerEnabled = BankMatchStore.isNotificationListenerEnabled(ctx),
                pendingBankMatches = BankMatchStore.getPendingMatches(ctx)
            )
        }
    }

    fun triggerPendingApkInstall() {
        val path = _uiState.value.updateDownload.downloadedApkPath ?: return
        val file = File(path)
        if (file.exists()) {
            triggerApkInstall(file)
        } else {
            _uiState.update { it.copy(updateDownload = UpdateDownloadState()) }
            startUpdateDownloadAndInstall()
        }
    }

    private fun triggerApkInstall(apkFile: File) {
        val ctx = getApplication<Application>()
        if (!UpdateChecker.canRequestPackageInstalls(ctx)) {
            _uiState.update {
                it.copy(
                    updateDownload = it.updateDownload.copy(
                        needsInstallPermission = true,
                        errorMessage = null
                    )
                )
            }
            UpdateChecker.openUnknownSourcesSettings(ctx)
            return
        }

        _uiState.update {
            it.copy(
                updateDownload = it.updateDownload.copy(
                    needsInstallPermission = false,
                    errorMessage = null
                )
            )
        }
        val launched = UpdateChecker.launchApkInstaller(ctx, apkFile)
        if (!launched) {
            _uiState.update {
                it.copy(
                    updateDownload = it.updateDownload.copy(
                        errorMessage = "Không mở được trình cài đặt Android. Hãy dùng nút mở trình duyệt."
                    )
                )
            }
        }
    }

    // -------------------------------------------------------------------------
    // Group Navigation & Actions
    // -------------------------------------------------------------------------

    fun openGroup(groupId: String) {
        cancelGroupSubscriptions()
        seenActivityIds.clear()
        initialActivityLoadedForGroup = null

        _uiState.update {
            it.copy(
                selectedGroupId = groupId,
                activeGroup = null,
                members = emptyList(),
                expenses = emptyList(),
                settlements = emptyList(),
                activities = emptyList(),
                shareLinks = emptyList(),
                recurringExpenses = emptyList(),
                fundEntries = emptyList(),
                openShareLinksModal = false
            )
        }

        groupJobs += viewModelScope.launch {
            repo.observeGroup(groupId).collect { g ->
                _uiState.update { it.copy(activeGroup = g) }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeGroupMembers(groupId).collect { m ->
                _uiState.update { cur ->
                    val shouldOpenScanner = cur.pendingScanGroupId == groupId && m.isNotEmpty()
                    cur.copy(
                        members = m,
                        openBillScannerModal = if (shouldOpenScanner) true else cur.openBillScannerModal,
                        pendingScanGroupId = if (shouldOpenScanner) null else cur.pendingScanGroupId
                    )
                }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeGroupExpenses(groupId).collect { e ->
                _uiState.update { it.copy(expenses = e) }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeGroupSettlements(groupId).collect { s ->
                _uiState.update { it.copy(settlements = s) }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeRecurringExpenses(groupId).collect { rec ->
                _uiState.update { it.copy(recurringExpenses = rec) }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeGroupFundEntries(groupId).collect { f ->
                _uiState.update { it.copy(fundEntries = f) }
            }
        }
        val uid = _uiState.value.uid
        if (!uid.isNullOrBlank()) {
            groupJobs += viewModelScope.launch {
                repo.observeGroupShareLinks(uid, groupId).collect { links ->
                    _uiState.update { it.copy(shareLinks = links) }
                }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeGroupPendingChanges(groupId).collect { changes ->
                _uiState.update { it.copy(pendingChanges = changes) }
            }
        }
        groupJobs += viewModelScope.launch {
            repo.observeGroupActivities(groupId).collect { acts ->
                val state = _uiState.value
                if (initialActivityLoadedForGroup != groupId) {
                    seenActivityIds.addAll(acts.map { it.id })
                    initialActivityLoadedForGroup = groupId
                } else if (state.nativeNotificationsEnabled) {
                    val fresh = acts.filter { it.id !in seenActivityIds }
                    for (act in fresh) {
                        seenActivityIds.add(act.id)
                        if (act.actorUid != state.uid) {
                            NativeNotificationHelper.showNotification(
                                context = getApplication<Application>(),
                                title = state.activeGroup?.name ?: "ChiaNhanh",
                                body = act.summary,
                                deepLink = "chianhanh://open?mode=group"
                            )
                        }
                    }
                }
                _uiState.update { it.copy(activities = acts) }
            }
        }
    }

    fun closeGroup() {
        cancelGroupSubscriptions()
        _uiState.update {
            it.copy(
                selectedGroupId = null,
                activeGroup = null,
                members = emptyList(),
                expenses = emptyList(),
                settlements = emptyList(),
                activities = emptyList(),
                shareLinks = emptyList(),
                pendingChanges = emptyList(),
                recurringExpenses = emptyList(),
                fundEntries = emptyList(),
                openShareLinksModal = false,
                openBillScannerModal = false
            )
        }
    }

    fun setCreateGroupModal(open: Boolean) = _uiState.update { it.copy(openCreateGroupModal = open) }
    fun setAddExpenseModal(open: Boolean) = _uiState.update { it.copy(openAddExpenseModal = open) }
    fun setBillScannerModal(open: Boolean) = _uiState.update { it.copy(openBillScannerModal = open) }
    fun setAiAssistantModal(open: Boolean) = _uiState.update { it.copy(openAiAssistantModal = open) }

    fun openGroupAndScanBill(groupId: String) {
        val state = _uiState.value
        if (state.selectedGroupId == groupId && state.members.isNotEmpty()) {
            _uiState.update { it.copy(openBillScannerModal = true, openAiAssistantModal = false) }
            return
        }
        _uiState.update { it.copy(openAiAssistantModal = false, pendingScanGroupId = groupId) }
        openGroup(groupId)
    }

    fun setAddMemberModal(open: Boolean) = _uiState.update { it.copy(openAddMemberModal = open) }
    fun setShareLinksModal(open: Boolean) = _uiState.update { it.copy(openShareLinksModal = open) }
    fun setPersonalSlipModal(open: Boolean) = _uiState.update { it.copy(openPersonalSlipModal = open) }
    fun setCreateLedgerModal(open: Boolean) = _uiState.update { it.copy(openCreateLedgerModal = open) }
    fun setBankSettingsModal(open: Boolean) = _uiState.update { it.copy(openBankSettingsModal = open) }
    fun setReminderLedgerId(ledgerId: String?) = _uiState.update { it.copy(openReminderLedgerId = ledgerId) }
    fun setEditingGroupMembership(membership: UserMembership?) = _uiState.update { it.copy(editingGroupMembership = membership) }
    fun setEditingExpense(expense: Expense?) = _uiState.update { it.copy(editingExpense = expense) }
    fun setEditingLedger(ledger: PersonalDebtLedger?) = _uiState.update { it.copy(editingLedger = ledger) }
    fun setEditingMemberBank(member: GroupMember?) = _uiState.update { it.copy(editingMemberBank = member) }
    fun setEditingMemberRole(member: GroupMember?) = _uiState.update { it.copy(editingMemberRole = member) }
    fun showQrModal(data: VietQrModalData?) = _uiState.update { it.copy(qrModal = data) }
    fun showConfirmDialog(data: ConfirmDialogData?) = _uiState.update { it.copy(confirmDialog = data) }

    fun createGroup(name: String, description: String, category: String, rawMembers: String) {
        val profile = _uiState.value.profile ?: return
        val guestList = rawMembers.split(",", "\n").map { it.trim() }.filter { it.isNotEmpty() }
        runBusy {
            val id = repo.createGroup(profile, name, description, category, guestList)
            _uiState.update { it.copy(openCreateGroupModal = false) }
            openGroup(id)
            showMessage("Đã tạo nhóm \"$name\"")
        }
    }

    fun requestDeleteGroup(membership: UserMembership) {
        val uid = _uiState.value.uid ?: return
        val isOwner = membership.role == "owner"
        showConfirmDialog(
            ConfirmDialogData(
                title = if (isOwner) "Xóa nhóm \"${membership.groupName}\"?" else "Rời khỏi nhóm?",
                message = if (isOwner) {
                    "Nhóm này sẽ bị xóa khỏi danh sách của bạn. Hành động này không thể hoàn tác."
                } else {
                    "Bạn sẽ rời khỏi nhóm \"${membership.groupName}\"."
                },
                confirmLabel = if (isOwner) "Xóa nhóm" else "Rời nhóm",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.deleteGroup(uid, membership.groupId, isOwner)
                        if (_uiState.value.selectedGroupId == membership.groupId) closeGroup()
                        showMessage(if (isOwner) "Đã xóa nhóm" else "Đã rời nhóm")
                    }
                }
            )
        )
    }

    fun updateGroupMeta(membership: UserMembership, name: String, description: String, category: String) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val cleanName = name.trim()
        if (cleanName.isEmpty()) return
        runBusy {
            repo.updateGroupMeta(
                uid = profile.uid,
                actorName = profile.displayName.ifBlank { "Trưởng nhóm" },
                groupId = membership.groupId,
                name = cleanName,
                description = description,
                category = category
            )
            _uiState.update { it.copy(editingGroupMembership = null) }
            showMessage("Đã cập nhật nhóm \"$cleanName\"")
        }
    }

    fun addMember(name: String, bankCode: String, bankAccount: String, bankAccountName: String) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        runBusy {
            repo.addGuestMember(
                groupId = group.id,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                memberName = name,
                currentMemberCount = state.members.size,
                bankCode = bankCode,
                bankAccount = bankAccount,
                bankAccountName = bankAccountName
            )
            _uiState.update { it.copy(openAddMemberModal = false) }
            showMessage("Đã thêm $name vào nhóm")
        }
    }

    fun requestRemoveMember(member: GroupMember) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Xóa ${member.name} khỏi nhóm?",
                message = "Thành viên này sẽ được loại khỏi các phép tính chia tiền và số dư hiện tại của nhóm.",
                confirmLabel = "Xóa thành viên",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.removeMember(
                            groupId = group.id,
                            actorUid = profile.uid,
                            actorName = profile.displayName.ifBlank { "Bạn" },
                            member = member,
                            currentMemberCount = state.members.size
                        )
                        showMessage("Đã xóa ${member.name} khỏi nhóm")
                    }
                }
            )
        )
    }

    fun updateMemberBank(member: GroupMember, bankCode: String, bankAccount: String, bankAccountName: String) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        runBusy {
            repo.updateMemberBank(
                groupId = group.id,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                member = member,
                bankCode = bankCode,
                bankAccount = bankAccount,
                bankAccountName = bankAccountName
            )
            _uiState.update { it.copy(editingMemberBank = null) }
            showMessage("Đã cập nhật VietQR cho ${member.name}")
        }
    }

    fun updateMemberRole(member: GroupMember, role: String, permissions: MemberPermissions) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (member.role == "owner") return
        runBusy {
            repo.updateMemberRole(
                groupId = group.id,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                member = member,
                role = role,
                permissions = permissions
            )
            _uiState.update { it.copy(editingMemberRole = null) }
            showMessage("Đã cập nhật quyền cho ${member.name}")
        }
    }

    fun addExpense(
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splitType: String,
        splits: List<ExpenseSplit>,
        note: String,
        expenseDate: String
    ) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        val actorName = profile.displayName.ifBlank { "Bạn" }
        runBusy {
            if (state.requiresApproval) {
                repo.submitPendingGroupChange(
                    groupId = group.id,
                    changeType = "expense_create",
                    proposerUid = profile.uid,
                    proposerName = actorName,
                    summary = "Thêm \"$title\" (${SplittingEngine.formatVND(amount)})",
                    payload = mapOf(
                        "title" to title.trim().take(120),
                        "amount" to amount,
                        "category" to category,
                        "paidByMemberId" to payer.id,
                        "paidByName" to payer.name.take(80),
                        "splitType" to splitType,
                        "splits" to splits.map { it.toFirestoreMap() },
                        "note" to note.trim().take(300),
                        "expenseDate" to expenseDate
                    )
                )
                _uiState.update { it.copy(openAddExpenseModal = false) }
                showMessage("Đã gửi đề xuất chờ trưởng nhóm duyệt")
            } else {
                repo.addExpense(
                    groupId = group.id,
                    actorUid = profile.uid,
                    actorName = actorName,
                    title = title,
                    amount = amount,
                    category = category,
                    payer = payer,
                    splitType = splitType,
                    splits = splits,
                    note = note,
                    expenseDate = expenseDate,
                    currentGroupTotal = state.expenses.sumOf { it.amount }
                )
                _uiState.update { it.copy(openAddExpenseModal = false) }
                showMessage("Đã thêm khoản chi \"$title\"")
            }
        }
    }

    fun updateExpense(
        existing: Expense,
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splitType: String,
        splits: List<ExpenseSplit>,
        note: String,
        expenseDate: String
    ) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        val actorName = profile.displayName.ifBlank { "Bạn" }
        runBusy {
            if (state.requiresApproval) {
                repo.submitPendingGroupChange(
                    groupId = group.id,
                    changeType = "expense_update",
                    proposerUid = profile.uid,
                    proposerName = actorName,
                    targetExpenseId = existing.id,
                    summary = "Sửa \"${existing.title}\" → \"$title\" (${SplittingEngine.formatVND(amount)})",
                    payload = mapOf(
                        "title" to title.trim().take(120),
                        "amount" to amount,
                        "category" to category,
                        "paidByMemberId" to payer.id,
                        "paidByName" to payer.name.take(80),
                        "splitType" to splitType,
                        "splits" to splits.map { it.toFirestoreMap() },
                        "note" to note.trim().take(300),
                        "expenseDate" to expenseDate.ifBlank { existing.expenseDate }
                    )
                )
                _uiState.update { it.copy(editingExpense = null) }
                showMessage("Đã gửi đề xuất sửa chờ trưởng nhóm duyệt")
            } else {
                repo.updateExpense(
                    groupId = group.id,
                    actorUid = profile.uid,
                    actorName = actorName,
                    existing = existing,
                    title = title,
                    amount = amount,
                    category = category,
                    payer = payer,
                    splitType = splitType,
                    splits = splits,
                    note = note,
                    expenseDate = expenseDate,
                    currentGroupTotal = state.expenses.sumOf { it.amount }
                )
                _uiState.update { it.copy(editingExpense = null) }
                showMessage("Đã cập nhật khoản chi \"$title\"")
            }
        }
    }

    fun requestDeleteSettlement(settlement: Settlement) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (!state.isActiveGroupOwner) return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Hủy xác nhận hoàn tiền?",
                message = "Khoản ${settlement.fromMemberName} → ${settlement.toMemberName} (${SplittingEngine.formatVND(settlement.amount)}) sẽ được hủy và tính lại công nợ.",
                confirmLabel = "Hủy hoàn tiền",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.deleteSettlement(
                            groupId = group.id,
                            actorUid = profile.uid,
                            actorName = profile.displayName.ifBlank { "Bạn" },
                            settlement = settlement
                        )
                        showMessage("Đã hủy xác nhận hoàn tiền")
                    }
                }
            )
        )
    }

    fun requestDeleteExpense(expense: Expense) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        val needsApproval = state.requiresApproval
        showConfirmDialog(
            ConfirmDialogData(
                title = if (needsApproval) "Gửi đề xuất xóa khoản chi?" else "Xóa khoản chi này?",
                message = if (needsApproval) {
                    "Đề xuất xóa \"${expense.title}\" (${SplittingEngine.formatVND(expense.amount)}) sẽ chờ trưởng nhóm duyệt."
                } else {
                    "\"${expense.title}\" (${SplittingEngine.formatVND(expense.amount)}) sẽ bị xóa vĩnh viễn và tính lại số dư nhóm."
                },
                confirmLabel = if (needsApproval) "Gửi duyệt xóa" else "Xóa khoản chi",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        if (needsApproval) {
                            repo.submitPendingGroupChange(
                                groupId = group.id,
                                changeType = "expense_delete",
                                proposerUid = profile.uid,
                                proposerName = profile.displayName.ifBlank { "Bạn" },
                                targetExpenseId = expense.id,
                                summary = "Xóa khoản chi \"${expense.title}\" (${SplittingEngine.formatVND(expense.amount)})",
                                payload = mapOf(
                                    "title" to expense.title.take(120),
                                    "amount" to expense.amount
                                )
                            )
                            showMessage("Đã gửi đề xuất xóa chờ trưởng nhóm duyệt")
                        } else {
                            repo.deleteExpense(
                                groupId = group.id,
                                actorUid = profile.uid,
                                actorName = profile.displayName.ifBlank { "Bạn" },
                                expense = expense,
                                currentGroupTotal = state.expenses.sumOf { it.amount }
                            )
                            showMessage("Đã xóa khoản chi")
                        }
                    }
                }
            )
        )
    }

    fun markTransferSettled(
        fromMemberId: String,
        fromMemberName: String,
        toMemberId: String,
        toMemberName: String,
        amount: Long
    ) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        val needsApproval = state.requiresApproval
        showConfirmDialog(
            ConfirmDialogData(
                title = if (needsApproval) "Gửi báo đã thanh toán?" else "Xác nhận đã thanh toán?",
                message = if (needsApproval) {
                    "Gửi đề xuất $fromMemberName đã chuyển ${SplittingEngine.formatVND(amount)} cho $toMemberName chờ trưởng nhóm duyệt."
                } else {
                    "Ghi nhận $fromMemberName đã chuyển ${SplittingEngine.formatVND(amount)} cho $toMemberName."
                },
                confirmLabel = if (needsApproval) "Gửi duyệt" else "Đã thanh toán",
                isDestructive = false,
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        if (needsApproval) {
                            repo.submitPendingGroupChange(
                                groupId = group.id,
                                changeType = "settlement_create",
                                proposerUid = profile.uid,
                                proposerName = profile.displayName.ifBlank { "Bạn" },
                                summary = "Báo đã trả: $fromMemberName → $toMemberName (${SplittingEngine.formatVND(amount)})",
                                payload = mapOf(
                                    "fromMemberId" to fromMemberId,
                                    "fromMemberName" to fromMemberName.take(80),
                                    "toMemberId" to toMemberId,
                                    "toMemberName" to toMemberName.take(80),
                                    "amount" to amount,
                                    "method" to "vietqr",
                                    "note" to "Đề xuất xác nhận thanh toán"
                                )
                            )
                            showMessage("Đã gửi báo thanh toán chờ trưởng nhóm duyệt")
                        } else {
                            repo.recordSettlement(
                                groupId = group.id,
                                actorUid = profile.uid,
                                actorName = profile.displayName.ifBlank { "Bạn" },
                                fromMemberId = fromMemberId,
                                fromMemberName = fromMemberName,
                                toMemberId = toMemberId,
                                toMemberName = toMemberName,
                                amount = amount
                            )
                            showMessage("Đã ghi nhận tất toán!")
                        }
                    }
                }
            )
        )
    }

    fun updateGroupSettings(requireEditApproval: Boolean? = null, guestEditEnabled: Boolean? = null) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        if (!state.isActiveGroupOwner) {
            showMessage("Chỉ trưởng nhóm mới có thể đổi cài đặt này")
            return
        }
        runBusy {
            repo.updateGroupSettings(
                groupId = group.id,
                requireEditApproval = requireEditApproval,
                guestEditEnabled = guestEditEnabled
            )
            val msg = when {
                requireEditApproval == true -> "Đã bật: Mọi thay đổi cần trưởng nhóm duyệt"
                requireEditApproval == false -> "Đã tắt yêu cầu duyệt cho thành viên đã đăng nhập"
                guestEditEnabled == true -> "Đã bật chỉnh sửa không cần đăng nhập qua link"
                guestEditEnabled == false -> "Đã tạm tắt chỉnh sửa không cần đăng nhập"
                else -> "Đã lưu cài đặt nhóm"
            }
            showMessage(msg)
        }
    }

    fun approvePendingChange(change: PendingGroupChange) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (!state.isActiveGroupOwner) return
        runBusy {
            repo.approvePendingGroupChange(
                groupId = group.id,
                currentGroupTotal = state.expenses.sumOf { it.amount },
                change = change,
                existingExpenses = state.expenses,
                ownerUid = profile.uid,
                ownerName = profile.displayName.ifBlank { "Trưởng nhóm" }
            )
            showMessage("Đã duyệt đề xuất của ${change.proposerName}")
        }
    }

    fun rejectPendingChange(change: PendingGroupChange) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (!state.isActiveGroupOwner) return
        runBusy {
            repo.rejectPendingGroupChange(
                groupId = group.id,
                change = change,
                ownerUid = profile.uid,
                ownerName = profile.displayName.ifBlank { "Trưởng nhóm" }
            )
            showMessage("Đã từ chối đề xuất của ${change.proposerName}")
        }
    }

    fun createGroupShareLink(accessMode: String, onReady: (String) -> Unit) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (!state.canCreateShareLink) {
            showMessage("Bạn không có quyền tạo link chia sẻ nhóm này")
            return
        }
        runBusy {
            val url = repo.createShareLink(
                group = group,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                accessMode = accessMode
            )
            onReady(url)
        }
    }

    fun toggleGroupShareLink(link: ShareLink) {
        val state = _uiState.value
        val profile = state.profile ?: return
        if (!state.canCreateShareLink) return
        val nextActive = !link.active
        runBusy {
            repo.toggleShareLinkStatus(
                link = link,
                nextActive = nextActive,
                allGroupLinks = state.shareLinks,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" }
            )
            showMessage(if (nextActive) "Đã mở lại link chia sẻ" else "Đã thu hồi link chia sẻ")
        }
    }

    fun deleteGroupShareLink(link: ShareLink) {
        val state = _uiState.value
        val profile = state.profile ?: return
        if (!state.canCreateShareLink) return
        runBusy {
            repo.deleteShareLink(
                link = link,
                allGroupLinks = state.shareLinks,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" }
            )
            showMessage("Đã xóa đường dẫn chia sẻ")
        }
    }

    fun saveBankSettings(displayName: String, bankCode: String, bankAccount: String, bankAccountName: String) {
        val uid = _uiState.value.uid ?: return
        runBusy {
            repo.updateBankSettings(uid, displayName, bankCode, bankAccount, bankAccountName)
            _uiState.update { it.copy(openBankSettingsModal = false) }
            showMessage("Đã lưu thông tin ngân hàng VietQR")
        }
    }

    fun refreshWidgetsNow() {
        val state = _uiState.value
        WidgetDataStore.saveGroups(getApplication(), state.memberships)
        WidgetDataStore.saveDebts(getApplication(), state.personalLedgers)
        ChiaNhanhWidgetProvider.refreshAllWidgets(getApplication())
        showMessage("Đã làm mới Widget màn hình chính")
    }

    // -------------------------------------------------------------------------
    // Personal Debts
    // -------------------------------------------------------------------------

    fun openLedger(ledgerId: String) {
        val uid = _uiState.value.uid ?: return
        cancelLedgerSubscriptions()
        _uiState.update {
            it.copy(
                selectedLedgerId = ledgerId,
                ledgerEntries = emptyList(),
                pendingPaymentRequests = emptyList()
            )
        }
        ledgerJobs += viewModelScope.launch {
            repo.observePersonalEntries(uid, ledgerId).collect { entries ->
                _uiState.update { it.copy(ledgerEntries = entries) }
            }
        }
        val token = _uiState.value.personalLedgers.firstOrNull { it.id == ledgerId }?.shareToken.orEmpty()
        if (token.isNotBlank()) {
            subscribeLedgerPaymentRequests(token)
        }
    }

    private var activePaymentReqToken: String? = null
    private var paymentReqJob: Job? = null

    private fun subscribeLedgerPaymentRequests(tokenId: String) {
        if (activePaymentReqToken == tokenId && paymentReqJob?.isActive == true) return
        paymentReqJob?.cancel()
        activePaymentReqToken = tokenId
        paymentReqJob = viewModelScope.launch {
            repo.observePendingPaymentRequests(tokenId).collect { reqs ->
                _uiState.update { it.copy(pendingPaymentRequests = reqs) }
            }
        }
        ledgerJobs += paymentReqJob!!
    }

    fun closeLedger() {
        cancelLedgerSubscriptions()
        activePaymentReqToken = null
        paymentReqJob = null
        _uiState.update {
            it.copy(
                selectedLedgerId = null,
                ledgerEntries = emptyList(),
                pendingPaymentRequests = emptyList()
            )
        }
    }

    fun createPersonalLedger(
        personName: String,
        direction: String,
        initialAmount: Long,
        note: String,
        dueDate: String = ""
    ) {
        val uid = _uiState.value.uid ?: return
        runBusy {
            val id = repo.createPersonalLedger(uid, personName, direction, initialAmount, note, dueDate)
            _uiState.update { it.copy(openCreateLedgerModal = false) }
            openLedger(id)
            showMessage("Đã tạo sổ nợ với $personName")
        }
    }

    fun updatePersonalDueDate(ledger: PersonalDebtLedger, dueDate: String) {
        val uid = _uiState.value.uid ?: return
        runBusy {
            repo.updatePersonalDebtDueDate(uid, ledger, dueDate)
            showMessage(if (dueDate.isBlank()) "Đã xóa ngày hẹn thanh toán" else "Đã lưu hạn thanh toán $dueDate")
        }
    }

    fun addPersonalEntry(type: String, amount: Long, note: String) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val ledger = state.selectedLedger ?: return
        runBusy {
            repo.addPersonalEntry(
                profile = profile,
                ledger = ledger,
                existingEntries = state.ledgerEntries,
                type = type,
                amount = amount,
                note = note
            )
            showMessage(if (type == "add") "Đã cộng thêm vào sổ nợ" else "Đã trừ khoản thanh toán")
        }
    }

    fun requestDeletePersonalLedger(ledger: PersonalDebtLedger) {
        val uid = _uiState.value.uid ?: return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Xóa sổ nợ \"${ledger.personName}\"?",
                message = "Toàn bộ sổ nợ và phiếu chia sẻ công khai liên kết sẽ bị xóa vĩnh viễn.",
                confirmLabel = "Xóa sổ nợ",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.deletePersonalLedger(uid, ledger)
                        if (_uiState.value.selectedLedgerId == ledger.id) closeLedger()
                        showMessage("Đã xóa sổ nợ")
                    }
                }
            )
        )
    }

    fun openLedgerSlip(ledger: PersonalDebtLedger) {
        if (_uiState.value.selectedLedgerId != ledger.id) {
            openLedger(ledger.id)
        }
        _uiState.update { it.copy(openPersonalSlipModal = true) }
    }

    fun updatePersonalLedgerMeta(
        ledger: PersonalDebtLedger,
        personName: String,
        direction: String,
        note: String,
        dueDate: String
    ) {
        val uid = _uiState.value.uid ?: return
        val cleanName = personName.trim()
        if (cleanName.isEmpty()) return
        runBusy {
            repo.updatePersonalDebtMeta(uid, ledger, cleanName, direction, note, dueDate)
            _uiState.update { it.copy(editingLedger = null) }
            showMessage("Đã cập nhật sổ nợ \"$cleanName\"")
        }
    }

    fun requestDeletePersonalEntry(entry: PersonalDebtEntry) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val ledger = state.selectedLedger ?: return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Xóa dòng ghi này?",
                message = "${if (entry.type == "add") "+" else "-"}${SplittingEngine.formatVND(entry.amount)} sẽ bị xóa và tự động tính lại số dư còn lại.",
                confirmLabel = "Xóa dòng",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.deletePersonalEntry(
                            profile = profile,
                            ledger = ledger,
                            existingEntries = state.ledgerEntries,
                            entryId = entry.id
                        )
                        showMessage("Đã xóa dòng ghi và tính lại số dư")
                    }
                }
            )
        )
    }

    fun sharePersonalSlip(allowDebtorAdd: Boolean, onReady: (String) -> Unit) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val ledger = state.selectedLedger ?: return
        runBusy {
            val url = repo.createOrGetPersonalSlipUrl(profile, ledger, state.ledgerEntries, allowDebtorAdd)
            onReady(url)
        }
    }

    fun updatePersonalSlipPermission(allowDebtorAdd: Boolean) {
        val state = _uiState.value
        val uid = state.uid ?: return
        val ledger = state.selectedLedger ?: return
        runBusy {
            repo.updatePersonalDebtAllowDebtorAdd(uid, ledger, allowDebtorAdd)
            showMessage(
                if (allowDebtorAdd) "Đã bật: khách được gửi ghi thêm (+) chờ bạn duyệt"
                else "Đã tắt quyền gửi ghi thêm (+) trên link"
            )
        }
    }

    fun requestRevokePersonalSlip() {
        val state = _uiState.value
        val uid = state.uid ?: return
        val ledger = state.selectedLedger ?: return
        if (ledger.shareToken.isBlank()) return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Tắt link phiếu nợ?",
                message = "Link cũ đã gửi cho ${ledger.personName} sẽ ngừng hoạt động ngay lập tức.",
                confirmLabel = "Tắt link",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.revokePersonalDebtSlip(uid, ledger)
                        _uiState.update { it.copy(openPersonalSlipModal = false) }
                        showMessage("Đã tắt link phiếu nợ công khai")
                    }
                }
            )
        )
    }

    fun approvePaymentRequest(request: PersonalDebtPaymentRequest) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val ledger = state.selectedLedger ?: return
        val isAddReq = request.requestType == "add"
        runBusy {
            repo.approvePaymentRequest(profile, ledger, state.ledgerEntries, request)
            showMessage(
                if (isAddReq) "Đã duyệt cộng +${SplittingEngine.formatVND(request.amount)}"
                else "Đã duyệt khoản báo trả -${SplittingEngine.formatVND(request.amount)}"
            )
        }
    }

    fun rejectPaymentRequest(request: PersonalDebtPaymentRequest) {
        val state = _uiState.value
        val uid = state.uid ?: return
        val ledger = state.selectedLedger ?: return
        val isAddReq = request.requestType == "add"
        showConfirmDialog(
            ConfirmDialogData(
                title = if (isAddReq) "Từ chối yêu cầu ghi thêm nợ?" else "Từ chối yêu cầu trừ nợ?",
                message = if (isAddReq) {
                    "Yêu cầu ghi thêm +${SplittingEngine.formatVND(request.amount)} sẽ bị từ chối và giữ nguyên số dư."
                } else {
                    "Khoản báo trả -${SplittingEngine.formatVND(request.amount)} sẽ bị từ chối và không trừ vào số dư."
                },
                confirmLabel = "Từ chối",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.rejectPaymentRequest(uid, ledger, request)
                        showMessage(
                            if (isAddReq) "Đã từ chối yêu cầu ghi thêm nợ"
                            else "Đã từ chối yêu cầu trừ nợ"
                        )
                    }
                }
            )
        )
    }

    // -------------------------------------------------------------------------
    // Smart Features: Auto Bank Matcher, AI Quick Add, Recurring Bills, Fund
    // -------------------------------------------------------------------------

    fun confirmBankMatch(match: PendingBankMatch) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val ledger = state.personalLedgers.firstOrNull { it.id == match.matchedLedgerId }
        if (ledger == null) {
            dismissBankMatch(match.id)
            showMessage("Không tìm thấy sổ nợ khớp với giao dịch này")
            return
        }
        runBusy {
            val entries = if (state.selectedLedgerId == ledger.id) {
                state.ledgerEntries
            } else {
                repo.fetchPersonalEntries(profile.uid, ledger.id)
            }
            val deduct = minOf(match.amount, ledger.currentBalance).coerceAtLeast(1L)
            val isOutgoing = match.direction == "i_owe_them" || ledger.direction == "i_owe_them"
            repo.addPersonalEntry(
                profile = profile,
                ledger = ledger,
                existingEntries = entries,
                type = "subtract",
                amount = deduct,
                note = if (isOutgoing) "Tự khớp CK đi ${match.bankName}" else "Tự khớp CK ${match.bankName}"
            )
            BankMatchStore.removePendingMatch(getApplication(), match.id)
            refreshBankMatcherState()
            showMessage(
                if (isOutgoing) "Đã gạch nợ bạn trả ${SplittingEngine.formatVND(deduct)} cho ${ledger.personName}!"
                else "Đã gạch nợ ${SplittingEngine.formatVND(deduct)} từ ${ledger.personName}!"
            )
        }
    }

    fun dismissBankMatch(matchId: String) {
        BankMatchStore.removePendingMatch(getApplication(), matchId)
        refreshBankMatcherState()
    }

    fun applySmartGroupInput(parsed: ParsedNaturalInput) {
        val state = _uiState.value
        if (state.members.isEmpty() || parsed.amount <= 0L) {
            showMessage("Chưa nhận diện được số tiền hợp lệ")
            return
        }
        fun matchMember(query: String): GroupMember? {
            val norm = VietQrGenerator.stripVietnameseAccents(query).lowercase().trim()
            if (norm.isBlank()) return null
            return state.members.firstOrNull {
                val mn = VietQrGenerator.stripVietnameseAccents(it.name).lowercase()
                mn == norm || mn.contains(norm) || norm.contains(mn)
            }
        }
        val payer = matchMember(parsed.paidByName)
            ?: state.currentMember
            ?: state.members.first()

        val excludedIds = parsed.excludedNames.mapNotNull { matchMember(it)?.id }.toSet()
        val explicitParticipants = parsed.participantNames.mapNotNull { matchMember(it) }.distinctBy { it.id }
        val participants = when {
            explicitParticipants.isNotEmpty() -> explicitParticipants.filterNot { it.id in excludedIds }
            excludedIds.isNotEmpty() -> state.members.filterNot { it.id in excludedIds }
            else -> state.members
        }.ifEmpty { state.members }

        val splits = SplittingEngine.computeEqualSplits(parsed.amount, participants)
        addExpense(
            title = parsed.title.ifBlank { "Khoản chi nhanh" },
            amount = parsed.amount,
            category = parsed.category.ifBlank { "an_uong" },
            payer = payer,
            splitType = "equal",
            splits = splits,
            note = parsed.note,
            expenseDate = SplittingEngine.todayIso()
        )
    }

    fun applySmartGroupInputForGroup(groupId: String?, parsed: ParsedNaturalInput) {
        val state = _uiState.value
        val targetId = (groupId?.takeIf { it.isNotBlank() }
            ?: state.selectedGroupId
            ?: state.memberships.firstOrNull()?.groupId).orEmpty()
        if (targetId.isBlank()) {
            showMessage("Hãy tạo một nhóm trước khi lưu khoản chi")
            return
        }
        if (state.selectedGroupId == targetId && state.members.isNotEmpty()) {
            applySmartGroupInput(parsed)
            return
        }
        val profile = state.profile ?: return
        if (parsed.amount <= 0L) {
            showMessage("Chưa nhận diện được số tiền hợp lệ")
            return
        }
        runBusy {
            val targetMembers = repo.fetchGroupMembers(targetId)
            if (targetMembers.isEmpty()) {
                showMessage("Nhóm chưa có thành viên để chia khoản chi")
                return@runBusy
            }
            fun matchMember(query: String): GroupMember? {
                val norm = VietQrGenerator.stripVietnameseAccents(query).lowercase().trim()
                if (norm.isBlank()) return null
                return targetMembers.firstOrNull {
                    val mn = VietQrGenerator.stripVietnameseAccents(it.name).lowercase()
                    mn == norm || mn.contains(norm) || norm.contains(mn)
                }
            }
            val currentMem = targetMembers.firstOrNull { it.linkedUid == profile.uid }
            val payer = matchMember(parsed.paidByName) ?: currentMem ?: targetMembers.first()
            val excludedIds = parsed.excludedNames.mapNotNull { matchMember(it)?.id }.toSet()
            val explicitParticipants = parsed.participantNames.mapNotNull { matchMember(it) }.distinctBy { it.id }
            val participants = when {
                explicitParticipants.isNotEmpty() -> explicitParticipants.filterNot { it.id in excludedIds }
                excludedIds.isNotEmpty() -> targetMembers.filterNot { it.id in excludedIds }
                else -> targetMembers
            }.ifEmpty { targetMembers }
            val splits = SplittingEngine.computeEqualSplits(parsed.amount, participants)
            val membership = state.memberships.firstOrNull { it.groupId == targetId }
            val currentGroupTotal = repo.fetchGroupTotalExpense(targetId)
            repo.addExpense(
                groupId = targetId,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                title = parsed.title.ifBlank { "Khoản chi nhanh" },
                amount = parsed.amount,
                category = parsed.category.ifBlank { "an_uong" },
                payer = payer,
                splitType = "equal",
                splits = splits,
                note = parsed.note,
                expenseDate = SplittingEngine.todayIso(),
                currentGroupTotal = currentGroupTotal
            )
            showMessage("Đã thêm \"${parsed.title.ifBlank { "Khoản chi nhanh" }}\" vào ${membership?.groupName ?: "nhóm"}")
        }
    }

    fun applySmartPersonalInput(parsed: ParsedNaturalInput) {
        val state = _uiState.value
        val profile = state.profile ?: return
        val personName = parsed.personName.trim()
        if (personName.isBlank() || parsed.amount <= 0L) {
            showMessage("Hãy nêu rõ tên người và số tiền")
            return
        }
        val normQuery = VietQrGenerator.stripVietnameseAccents(personName).lowercase()
        val existing = state.personalLedgers.firstOrNull {
            val ln = VietQrGenerator.stripVietnameseAccents(it.personName).lowercase()
            ln == normQuery || ln.contains(normQuery) || normQuery.contains(ln)
        }
        runBusy {
            if (existing != null) {
                val entries = if (state.selectedLedgerId == existing.id) {
                    state.ledgerEntries
                } else {
                    repo.fetchPersonalEntries(profile.uid, existing.id)
                }
                val entryType = if (parsed.entryType == "subtract") "subtract" else "add"
                repo.addPersonalEntry(
                    profile = profile,
                    ledger = existing,
                    existingEntries = entries,
                    type = entryType,
                    amount = parsed.amount,
                    note = parsed.note.ifBlank { parsed.title }
                )
                if (parsed.dueDate.isNotBlank()) {
                    repo.updatePersonalDebtDueDate(profile.uid, existing, parsed.dueDate)
                }
                showMessage(
                    if (entryType == "add") "Đã cộng ${SplittingEngine.formatVND(parsed.amount)} vào sổ ${existing.personName}"
                    else "Đã trừ ${SplittingEngine.formatVND(parsed.amount)} khỏi sổ ${existing.personName}"
                )
            } else {
                val dir = if (parsed.direction == "i_owe_them") "i_owe_them" else "they_owe_me"
                val id = repo.createPersonalLedger(
                    uid = profile.uid,
                    personName = personName,
                    direction = dir,
                    initialAmount = parsed.amount,
                    note = parsed.note.ifBlank { parsed.title },
                    dueDate = parsed.dueDate
                )
                openLedger(id)
                showMessage("Đã tạo sổ nợ $personName (${SplittingEngine.formatVND(parsed.amount)})")
            }
        }
    }

    fun addRecurringExpense(
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        cadence: String,
        nextDueDate: String,
        note: String
    ) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (state.members.isEmpty() || amount <= 0L) return
        val splits = SplittingEngine.computeEqualSplits(amount, state.members)
        runBusy {
            repo.addRecurringExpense(
                groupId = group.id,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                title = title,
                amount = amount,
                category = category,
                payer = payer,
                splits = splits,
                cadence = cadence,
                nextDueDate = nextDueDate,
                note = note
            )
            showMessage("Đã thêm lịch chi định kỳ \"$title\"")
        }
    }

    fun generateRecurringExpense(recurring: RecurringExpense) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        runBusy {
            repo.generateExpenseFromRecurring(
                groupId = group.id,
                currentGroupTotal = state.expenses.sumOf { it.amount },
                recurring = recurring,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" }
            )
            showMessage("Đã chốt kỳ \"${recurring.title}\" vào chi tiêu nhóm!")
        }
    }

    fun toggleRecurringActive(recurring: RecurringExpense) {
        val group = _uiState.value.activeGroup ?: return
        val next = !recurring.active
        runBusy {
            repo.toggleRecurringActive(group.id, recurring.id, next)
            showMessage(if (next) "Đã bật lại lịch định kỳ" else "Đã tạm dừng lịch định kỳ")
        }
    }

    fun requestDeleteRecurringExpense(recurring: RecurringExpense) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Xóa lịch định kỳ?",
                message = "Mẫu \"${recurring.title}\" sẽ bị xóa. Các khoản chi đã tạo trước đó vẫn được giữ nguyên.",
                confirmLabel = "Xóa",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.deleteRecurringExpense(
                            groupId = group.id,
                            recurring = recurring,
                            actorUid = profile.uid,
                            actorName = profile.displayName.ifBlank { "Bạn" }
                        )
                        showMessage("Đã xóa lịch chi định kỳ")
                    }
                }
            )
        )
    }

    fun addGroupFundEntry(
        type: String,
        title: String,
        amount: Long,
        member: GroupMember?,
        note: String = ""
    ) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        if (amount <= 0L) return
        runBusy {
            repo.addGroupFundEntry(
                groupId = group.id,
                actorUid = profile.uid,
                actorName = profile.displayName.ifBlank { "Bạn" },
                type = type,
                title = title,
                amount = amount,
                memberId = member?.id.orEmpty(),
                memberName = member?.name.orEmpty(),
                note = note
            )
            val msg = when (type) {
                "contribute" -> "Đã ghi nhận đóng quỹ ${SplittingEngine.formatVND(amount)}"
                "refund" -> "Đã hoàn quỹ ${SplittingEngine.formatVND(amount)}"
                else -> "Đã chi từ quỹ ${SplittingEngine.formatVND(amount)}"
            }
            showMessage(msg)
        }
    }

    fun requestDeleteGroupFundEntry(entry: GroupFundEntry) {
        val state = _uiState.value
        val group = state.activeGroup ?: return
        val profile = state.profile ?: return
        showConfirmDialog(
            ConfirmDialogData(
                title = "Xóa giao dịch quỹ?",
                message = "Xóa \"${entry.title}\" (${SplittingEngine.formatVND(entry.amount)}) và tính lại số dư quỹ chung.",
                confirmLabel = "Xóa",
                onConfirm = {
                    showConfirmDialog(null)
                    runBusy {
                        repo.deleteGroupFundEntry(
                            groupId = group.id,
                            entry = entry,
                            actorUid = profile.uid,
                            actorName = profile.displayName.ifBlank { "Bạn" }
                        )
                        showMessage("Đã xóa giao dịch quỹ")
                    }
                }
            )
        )
    }

    private fun runBusy(block: suspend () -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(busy = true) }
            try {
                block()
            } catch (e: Exception) {
                showMessage("Có lỗi xảy ra: ${e.message ?: "Vui lòng thử lại"}")
            } finally {
                _uiState.update { it.copy(busy = false) }
            }
        }
    }
}
