package app.chianhanh.android.model

data class MemberPermissions(
    val canAddExpense: Boolean = false,
    val canEditExpense: Boolean = false,
    val canDeleteExpense: Boolean = false,
    val canSettleDebt: Boolean = false,
    val canManageMembers: Boolean = false,
    val canCreateShareLink: Boolean = false,
    val canViewActivityLog: Boolean = false
) {
    fun toFirestoreMap(): Map<String, Any> = mapOf(
        "canAddExpense" to canAddExpense,
        "canEditExpense" to canEditExpense,
        "canDeleteExpense" to canDeleteExpense,
        "canSettleDebt" to canSettleDebt,
        "canManageMembers" to canManageMembers,
        "canCreateShareLink" to canCreateShareLink,
        "canViewActivityLog" to canViewActivityLog
    )

    companion object {
        fun owner() = MemberPermissions(
            canAddExpense = true,
            canEditExpense = true,
            canDeleteExpense = true,
            canSettleDebt = true,
            canManageMembers = true,
            canCreateShareLink = true,
            canViewActivityLog = true
        )

        fun editor() = MemberPermissions(
            canAddExpense = true,
            canEditExpense = true,
            canDeleteExpense = true,
            canSettleDebt = true,
            canManageMembers = false,
            canCreateShareLink = false,
            canViewActivityLog = true
        )

        fun tracker() = MemberPermissions(
            canAddExpense = false,
            canEditExpense = false,
            canDeleteExpense = false,
            canSettleDebt = false,
            canManageMembers = false,
            canCreateShareLink = false,
            canViewActivityLog = true
        )

        fun viewer() = MemberPermissions()

        fun fromMap(map: Map<*, *>?): MemberPermissions {
            if (map == null) return viewer()
            return MemberPermissions(
                canAddExpense = map["canAddExpense"] as? Boolean ?: false,
                canEditExpense = map["canEditExpense"] as? Boolean ?: false,
                canDeleteExpense = map["canDeleteExpense"] as? Boolean ?: false,
                canSettleDebt = map["canSettleDebt"] as? Boolean ?: false,
                canManageMembers = map["canManageMembers"] as? Boolean ?: false,
                canCreateShareLink = map["canCreateShareLink"] as? Boolean ?: false,
                canViewActivityLog = map["canViewActivityLog"] as? Boolean ?: false
            )
        }
    }
}

data class UserProfile(
    val uid: String = "",
    val displayName: String = "",
    val email: String = "",
    val bankCode: String = "",
    val bankAccount: String = "",
    val bankAccountName: String = ""
)

data class UserMembership(
    val groupId: String = "",
    val groupName: String = "",
    val category: String = "an_uong",
    val role: String = "owner",
    val updatedAtMillis: Long = 0L
)

data class Group(
    val id: String = "",
    val name: String = "",
    val description: String = "",
    val category: String = "an_uong",
    val currency: String = "VND",
    val ownerId: String = "",
    val ownerName: String = "",
    val totalExpense: Long = 0L,
    val memberCount: Int = 1,
    val guestViewEnabled: Boolean = false,
    val guestTrackEnabled: Boolean = false,
    val guestEditEnabled: Boolean = false,
    val requireEditApproval: Boolean = true,
    val updatedAtMillis: Long = 0L
)

data class GroupMember(
    val id: String = "",
    val groupId: String = "",
    val name: String = "",
    val linkedUid: String = "",
    val role: String = "viewer",
    val permissions: MemberPermissions = MemberPermissions(),
    val bankCode: String = "",
    val bankAccount: String = "",
    val bankAccountName: String = "",
    val joinToken: String = ""
)

data class ExpenseSplit(
    val memberId: String = "",
    val memberName: String = "",
    val amount: Long = 0L,
    val percentage: Double = 0.0
) {
    fun toFirestoreMap(): Map<String, Any> = mapOf(
        "memberId" to memberId,
        "memberName" to memberName,
        "amount" to amount,
        "percentage" to percentage
    )
}

data class Expense(
    val id: String = "",
    val groupId: String = "",
    val title: String = "",
    val amount: Long = 0L,
    val category: String = "an_uong",
    val paidByMemberId: String = "",
    val paidByName: String = "",
    val splitType: String = "equal",
    val splits: List<ExpenseSplit> = emptyList(),
    val note: String = "",
    val expenseDate: String = "",
    val createdByUid: String = "",
    val createdByName: String = "",
    val lastEditedByUid: String = "",
    val lastEditedByName: String = "",
    val editCount: Int = 0,
    val createdAtMillis: Long = 0L
)

data class Settlement(
    val id: String = "",
    val groupId: String = "",
    val fromMemberId: String = "",
    val fromMemberName: String = "",
    val toMemberId: String = "",
    val toMemberName: String = "",
    val amount: Long = 0L,
    val method: String = "vietqr",
    val note: String = "",
    val paidDate: String = "",
    val recordedByUid: String = "",
    val recordedByName: String = "",
    val createdAtMillis: Long = 0L
)

data class ActivityLog(
    val id: String = "",
    val groupId: String = "",
    val action: String = "",
    val actorUid: String = "",
    val actorName: String = "",
    val targetId: String = "",
    val targetLabel: String = "",
    val summary: String = "",
    val createdAtMillis: Long = 0L
)

data class MemberBalance(
    val memberId: String,
    val memberName: String,
    val totalPaid: Long,
    val totalOwed: Long,
    val settledOut: Long,
    val settledIn: Long,
    val netBalance: Long
)

data class DebtTransfer(
    val fromMemberId: String,
    val fromMemberName: String,
    val toMemberId: String,
    val toMemberName: String,
    val amount: Long
)

data class PersonalDebtLedger(
    val id: String = "",
    val ownerUid: String = "",
    val personName: String = "",
    val direction: String = "they_owe_me",
    val note: String = "",
    val currentBalance: Long = 0L,
    val status: String = "open",
    val entryCount: Int = 0,
    val lastEntrySummary: String = "",
    val shareToken: String = "",
    val allowDebtorAdd: Boolean = false,
    val pendingRequestCount: Int = 0,
    val dueDate: String = "",
    val reminderNote: String = "",
    val updatedAtMillis: Long = 0L
)

data class RecurringExpense(
    val id: String = "",
    val groupId: String = "",
    val title: String = "",
    val amount: Long = 0L,
    val category: String = "luu_tru",
    val paidByMemberId: String = "",
    val paidByName: String = "",
    val splitType: String = "equal",
    val splits: List<ExpenseSplit> = emptyList(),
    val cadence: String = "monthly",
    val dayOfPeriod: Int = 1,
    val nextDueDate: String = "",
    val lastGeneratedDate: String = "",
    val active: Boolean = true,
    val note: String = "",
    val lastGeneratedAtMillis: Long = 0L
)

data class GroupFundEntry(
    val id: String = "",
    val groupId: String = "",
    val type: String = "contribute",
    val memberId: String = "",
    val memberName: String = "",
    val amount: Long = 0L,
    val title: String = "",
    val category: String = "khac",
    val entryDate: String = "",
    val note: String = "",
    val createdByUid: String = "",
    val createdByName: String = "",
    val createdAtMillis: Long = 0L
)

data class PendingBankMatch(
    val id: String = "",
    val bankName: String = "",
    val amount: Long = 0L,
    val rawText: String = "",
    val matchedLedgerId: String = "",
    val matchedPersonName: String = "",
    val matchedBalance: Long = 0L,
    val direction: String = "they_owe_me",
    val detectedAtMillis: Long = 0L
)

data class PersonalDebtEntry(
    val id: String = "",
    val ledgerId: String = "",
    val ownerUid: String = "",
    val type: String = "add",
    val amount: Long = 0L,
    val entryDate: String = "",
    val note: String = "",
    val balanceAfter: Long = 0L,
    val addedBy: String = "owner",
    val createdAtMillis: Long = 0L
)

data class PersonalDebtPaymentRequest(
    val id: String = "",
    val tokenId: String = "",
    val ownerUid: String = "",
    val ledgerId: String = "",
    val requestType: String = "subtract",
    val amount: Long = 0L,
    val entryDate: String = "",
    val note: String = "",
    val status: String = "pending",
    val createdAtMillis: Long = 0L
)

data class VietQrModalData(
    val title: String,
    val subtitle: String,
    val bankCode: String,
    val bankAccount: String,
    val bankAccountName: String,
    val amount: Long,
    val description: String
)

data class ConfirmDialogData(
    val title: String,
    val message: String,
    val confirmLabel: String = "Xóa",
    val isDestructive: Boolean = true,
    val onConfirm: () -> Unit
)

data class ShareLink(
    val tokenId: String = "",
    val groupId: String = "",
    val groupName: String = "",
    val groupCategory: String = "an_uong",
    val accessMode: String = "track",
    val active: Boolean = true,
    val createdByUid: String = "",
    val createdByName: String = "",
    val createdAtMillis: Long = 0L
)

data class PendingGroupChange(
    val id: String = "",
    val groupId: String = "",
    val changeType: String = "expense_create",
    val status: String = "pending",
    val shareToken: String = "",
    val proposerUid: String = "",
    val proposerName: String = "",
    val targetExpenseId: String = "",
    val summary: String = "",
    val payload: Map<String, Any?> = emptyMap(),
    val reviewedByUid: String = "",
    val reviewedByName: String = "",
    val createdAtMillis: Long = 0L
) {
    val proposerIsGuest: Boolean
        get() = proposerUid.isBlank()
}

data class AppUpdateInfo(
    val latestVersion: String,
    val currentVersion: String = "",
    val apkUrl: String,
    val releaseUrl: String = "",
    val releaseNotes: String = "",
    val fileSizeBytes: Long = 0L
)

data class UpdateDownloadState(
    val isDownloading: Boolean = false,
    val progress: Float = 0f,
    val downloadedBytes: Long = 0L,
    val totalBytes: Long = 0L,
    val downloadedApkPath: String? = null,
    val needsInstallPermission: Boolean = false,
    val errorMessage: String? = null
)

object CategoryLabels {
    val shareAccessModes = listOf(
        Triple(
            "view",
            "Chỉ xem",
            "Xem tổng chi tiêu, công nợ và mã VietQR ngay lập tức — không cần đăng nhập tài khoản."
        ),
        Triple(
            "track",
            "Theo dõi",
            "Theo dõi trực tiếp mọi thay đổi, nhận thông báo tức thì và xem lịch sử hoạt động — không cần đăng nhập."
        ),
        Triple(
            "edit",
            "Chỉnh sửa",
            "Không cần đăng nhập — được đề xuất thêm, sửa, xóa khoản chi và báo thanh toán, mọi thay đổi chờ trưởng nhóm duyệt."
        )
    )

    fun shareModeLabel(mode: String): String =
        shareAccessModes.firstOrNull { it.first == mode }?.second ?: "Chỉ xem"

    fun shareModeDesc(mode: String): String =
        shareAccessModes.firstOrNull { it.first == mode }?.third ?: ""
    val groupCategories = listOf(
        "an_uong" to "Ăn uống",
        "du_lich" to "Du lịch",
        "vui_choi" to "Vui chơi",
        "khac" to "Khác"
    )

    val expenseCategories = listOf(
        "an_uong" to "Ăn uống",
        "di_chuyen" to "Di chuyển",
        "luu_tru" to "Lưu trú",
        "vui_choi" to "Vui chơi",
        "mua_sam" to "Mua sắm",
        "khac" to "Khác"
    )

    fun groupLabel(code: String): String =
        groupCategories.firstOrNull { it.first == code }?.second ?: "Khác"

    fun expenseLabel(code: String): String =
        expenseCategories.firstOrNull { it.first == code }?.second ?: "Khác"

    fun roleLabel(role: String): String = when (role) {
        "owner" -> "Trưởng nhóm"
        "editor" -> "Chỉnh sửa"
        "tracker" -> "Theo dõi"
        else -> "Chỉ xem"
    }
}
