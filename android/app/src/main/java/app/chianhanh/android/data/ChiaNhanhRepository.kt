package app.chianhanh.android.data

import app.chianhanh.android.BuildConfig
import app.chianhanh.android.model.ActivityLog
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.Expense
import app.chianhanh.android.model.ExpenseSplit
import app.chianhanh.android.model.Group
import app.chianhanh.android.model.GroupFundEntry
import app.chianhanh.android.model.GroupMember
import app.chianhanh.android.model.MemberPermissions
import app.chianhanh.android.model.PendingGroupChange
import app.chianhanh.android.model.PersonalDebtEntry
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.PersonalDebtPaymentRequest
import app.chianhanh.android.model.RecurringExpense
import app.chianhanh.android.model.Settlement
import app.chianhanh.android.model.ShareLink
import app.chianhanh.android.model.UserMembership
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.util.SplittingEngine
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.security.SecureRandom

class ChiaNhanhRepository {

    private val auth get() = FirebaseManager.auth
    private val db get() = FirebaseManager.db

    fun observeAuthUser(): Flow<FirebaseUser?> = callbackFlow {
        val listener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        auth.addAuthStateListener(listener)
        trySend(auth.currentUser)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    suspend fun signInWithGoogleTokens(idToken: String?, accessToken: String?): FirebaseUser {
        val credential = GoogleAuthProvider.getCredential(
            idToken?.takeIf { it.isNotBlank() },
            accessToken?.takeIf { it.isNotBlank() }
        )
        val result = auth.signInWithCredential(credential).await()
        return result.user ?: throw IllegalStateException("Không thể xác thực tài khoản Google.")
    }

    fun signOut() {
        auth.signOut()
    }

    suspend fun ensureUserProfile(user: FirebaseUser): UserProfile {
        val ref = db.collection("users").document(user.uid)
        val snap = ref.get().await()
        val fallbackName = (user.displayName?.trim().takeIf { !it.isNullOrBlank() }
            ?: user.email?.substringBefore("@")
            ?: "Người dùng").take(80)
        val fallbackEmail = (user.email?.trim().takeIf { !it.isNullOrBlank() }
            ?: "${user.uid}@chianhanh.app").take(160)

        if (!snap.exists()) {
            val data = hashMapOf<String, Any>(
                "uid" to user.uid,
                "displayName" to fallbackName,
                "email" to fallbackEmail,
                "bankCode" to "",
                "bankAccount" to "",
                "bankAccountName" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            ref.set(data).await()
            return UserProfile(
                uid = user.uid,
                displayName = fallbackName,
                email = fallbackEmail
            )
        }

        return UserProfile(
            uid = user.uid,
            displayName = snap.getString("displayName") ?: fallbackName,
            email = snap.getString("email") ?: fallbackEmail,
            bankCode = snap.getString("bankCode") ?: "",
            bankAccount = snap.getString("bankAccount") ?: "",
            bankAccountName = snap.getString("bankAccountName") ?: ""
        )
    }

    fun observeUserProfile(uid: String): Flow<UserProfile?> = callbackFlow {
        val reg = db.collection("users").document(uid)
            .addSnapshotListener { snap, _ ->
                if (snap != null && snap.exists()) {
                    trySend(
                        UserProfile(
                            uid = uid,
                            displayName = snap.getString("displayName") ?: "",
                            email = snap.getString("email") ?: "",
                            bankCode = snap.getString("bankCode") ?: "",
                            bankAccount = snap.getString("bankAccount") ?: "",
                            bankAccountName = snap.getString("bankAccountName") ?: ""
                        )
                    )
                }
            }
        awaitClose { reg.remove() }
    }

    suspend fun updateBankSettings(
        uid: String,
        displayName: String,
        bankCode: String,
        bankAccount: String,
        bankAccountName: String
    ) {
        val cleanName = displayName.trim().ifBlank { "Người dùng" }.take(80)
        db.collection("users").document(uid).update(
            mapOf(
                "displayName" to cleanName,
                "bankCode" to bankCode.trim().take(30),
                "bankAccount" to bankAccount.trim().take(40),
                "bankAccountName" to bankAccountName.trim().uppercase().take(80),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    // -------------------------------------------------------------------------
    // Groups & Memberships
    // -------------------------------------------------------------------------

    fun observeMemberships(uid: String): Flow<List<UserMembership>> = callbackFlow {
        val reg = db.collection("users").document(uid)
            .collection("memberships")
            .orderBy("updatedAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    UserMembership(
                        groupId = doc.getString("groupId") ?: doc.id,
                        groupName = doc.getString("groupName") ?: "Nhóm",
                        category = doc.getString("category") ?: "an_uong",
                        role = doc.getString("role") ?: "owner",
                        updatedAtMillis = doc.getTimestamp("updatedAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observeGroup(groupId: String): Flow<Group?> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .addSnapshotListener { doc, _ ->
                if (doc == null || !doc.exists()) {
                    trySend(null)
                } else {
                    trySend(
                        Group(
                            id = doc.id,
                            name = doc.getString("name") ?: "",
                            description = doc.getString("description") ?: "",
                            category = doc.getString("category") ?: "an_uong",
                            currency = doc.getString("currency") ?: "VND",
                            ownerId = doc.getString("ownerId") ?: "",
                            ownerName = doc.getString("ownerName") ?: "",
                            totalExpense = (doc.getLong("totalExpense") ?: doc.getDouble("totalExpense")?.toLong() ?: 0L),
                            memberCount = (doc.getLong("memberCount")?.toInt() ?: 1),
                            guestViewEnabled = doc.getBoolean("guestViewEnabled") ?: false,
                            guestTrackEnabled = doc.getBoolean("guestTrackEnabled") ?: false,
                            guestEditEnabled = doc.getBoolean("guestEditEnabled") ?: false,
                            requireEditApproval = doc.getBoolean("requireEditApproval") ?: true,
                            updatedAtMillis = doc.getTimestamp("updatedAt")?.toDate()?.time ?: 0L
                        )
                    )
                }
            }
        awaitClose { reg.remove() }
    }

    fun observeGroupMembers(groupId: String): Flow<List<GroupMember>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("members")
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    GroupMember(
                        id = doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        name = doc.getString("name") ?: "",
                        linkedUid = doc.getString("linkedUid") ?: "",
                        role = doc.getString("role") ?: "viewer",
                        permissions = MemberPermissions.fromMap(doc.get("permissions") as? Map<*, *>),
                        bankCode = doc.getString("bankCode") ?: "",
                        bankAccount = doc.getString("bankAccount") ?: "",
                        bankAccountName = doc.getString("bankAccountName") ?: "",
                        joinToken = doc.getString("joinToken") ?: ""
                    )
                }?.sortedBy { if (it.role == "owner") 0 else 1 } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun fetchGroupMembers(groupId: String): List<GroupMember> {
        val snap = db.collection("groups").document(groupId)
            .collection("members")
            .get()
            .await()
        return snap.documents.map { doc ->
            GroupMember(
                id = doc.id,
                groupId = doc.getString("groupId") ?: groupId,
                name = doc.getString("name") ?: "",
                linkedUid = doc.getString("linkedUid") ?: "",
                role = doc.getString("role") ?: "viewer",
                permissions = MemberPermissions.fromMap(doc.get("permissions") as? Map<*, *>),
                bankCode = doc.getString("bankCode") ?: "",
                bankAccount = doc.getString("bankAccount") ?: "",
                bankAccountName = doc.getString("bankAccountName") ?: "",
                joinToken = doc.getString("joinToken") ?: ""
            )
        }.sortedBy { if (it.role == "owner") 0 else 1 }
    }

    suspend fun fetchGroupTotalExpense(groupId: String): Long {
        return try {
            val doc = db.collection("groups").document(groupId).get().await()
            doc.getLong("totalExpense") ?: doc.getDouble("totalExpense")?.toLong() ?: 0L
        } catch (_: Throwable) {
            0L
        }
    }

    fun observeGroupExpenses(groupId: String): Flow<List<Expense>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("expenses")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    val rawSplits = (doc.get("splits") as? List<*>)?.mapNotNull { item ->
                        val map = item as? Map<*, *> ?: return@mapNotNull null
                        ExpenseSplit(
                            memberId = map["memberId"] as? String ?: "",
                            memberName = map["memberName"] as? String ?: "",
                            amount = (map["amount"] as? Number)?.toLong() ?: 0L,
                            percentage = (map["percentage"] as? Number)?.toDouble() ?: 0.0
                        )
                    } ?: emptyList()

                    Expense(
                        id = doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        title = doc.getString("title") ?: "",
                        amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                        category = doc.getString("category") ?: "an_uong",
                        paidByMemberId = doc.getString("paidByMemberId") ?: "",
                        paidByName = doc.getString("paidByName") ?: "",
                        splitType = doc.getString("splitType") ?: "equal",
                        splits = rawSplits,
                        note = doc.getString("note") ?: "",
                        expenseDate = doc.getString("expenseDate") ?: "",
                        createdByUid = doc.getString("createdByUid") ?: "",
                        createdByName = doc.getString("createdByName") ?: "",
                        lastEditedByUid = doc.getString("lastEditedByUid") ?: "",
                        lastEditedByName = doc.getString("lastEditedByName") ?: "",
                        editCount = doc.getLong("editCount")?.toInt() ?: 0,
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observeGroupSettlements(groupId: String): Flow<List<Settlement>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("settlements")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    Settlement(
                        id = doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        fromMemberId = doc.getString("fromMemberId") ?: "",
                        fromMemberName = doc.getString("fromMemberName") ?: "",
                        toMemberId = doc.getString("toMemberId") ?: "",
                        toMemberName = doc.getString("toMemberName") ?: "",
                        amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                        method = doc.getString("method") ?: "vietqr",
                        note = doc.getString("note") ?: "",
                        paidDate = doc.getString("paidDate") ?: "",
                        recordedByUid = doc.getString("recordedByUid") ?: "",
                        recordedByName = doc.getString("recordedByName") ?: "",
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observeGroupActivities(groupId: String): Flow<List<ActivityLog>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("activities")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(40)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    ActivityLog(
                        id = doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        action = doc.getString("action") ?: "",
                        actorUid = doc.getString("actorUid") ?: "",
                        actorName = doc.getString("actorName") ?: "",
                        targetId = doc.getString("targetId") ?: "",
                        targetLabel = doc.getString("targetLabel") ?: "",
                        summary = doc.getString("summary") ?: "",
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun createGroup(
        profile: UserProfile,
        name: String,
        description: String,
        category: String,
        initialMembers: List<String>
    ): String {
        val cleanName = name.trim().take(100)
        val cleanDesc = description.trim().take(300)
        val ownerName = profile.displayName.trim().ifBlank { "Bạn" }.take(80)

        val groupRef = db.collection("groups").document()
        val groupId = groupRef.id
        val ownerMemberRef = groupRef.collection("members").document(profile.uid)
        val membershipRef = db.collection("users").document(profile.uid)
            .collection("memberships").document(groupId)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            groupRef,
            mapOf(
                "name" to cleanName,
                "description" to cleanDesc,
                "category" to category,
                "currency" to "VND",
                "ownerId" to profile.uid,
                "ownerName" to ownerName,
                "totalExpense" to 0L,
                "memberCount" to 1,
                "guestViewEnabled" to false,
                "guestTrackEnabled" to false,
                "guestEditEnabled" to false,
                "requireEditApproval" to true,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        batch.set(
            ownerMemberRef,
            mapOf(
                "groupId" to groupId,
                "name" to ownerName,
                "linkedUid" to profile.uid,
                "role" to "owner",
                "permissions" to MemberPermissions.owner().toFirestoreMap(),
                "bankCode" to profile.bankCode.take(30),
                "bankAccount" to profile.bankAccount.take(40),
                "bankAccountName" to profile.bankAccountName.take(80),
                "joinToken" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        batch.set(
            membershipRef,
            mapOf(
                "groupId" to groupId,
                "groupName" to cleanName,
                "category" to category,
                "role" to "owner",
                "joinedAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "group_created",
                actorUid = profile.uid,
                actorName = ownerName,
                targetId = groupId,
                targetLabel = cleanName,
                summary = "$ownerName đã tạo nhóm \"$cleanName\""
            )
        )
        batch.commit().await()

        val guestNames = initialMembers
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.equals(ownerName, ignoreCase = true) }
            .distinct()
            .take(20)

        if (guestNames.isNotEmpty()) {
            var count = 1
            for (guestName in guestNames) {
                addGuestMember(
                    groupId = groupId,
                    actorUid = profile.uid,
                    actorName = ownerName,
                    memberName = guestName,
                    currentMemberCount = count
                )
                count++
            }
        }
        return groupId
    }

    suspend fun deleteGroup(uid: String, groupId: String, isOwner: Boolean) {
        val batch = db.batch()
        batch.delete(db.collection("users").document(uid).collection("memberships").document(groupId))
        if (isOwner) {
            batch.delete(db.collection("groups").document(groupId))
        }
        batch.commit().await()
    }

    suspend fun addGuestMember(
        groupId: String,
        actorUid: String,
        actorName: String,
        memberName: String,
        currentMemberCount: Int,
        bankCode: String = "",
        bankAccount: String = "",
        bankAccountName: String = ""
    ) {
        val cleanName = memberName.trim().take(80)
        if (cleanName.isEmpty()) return
        val groupRef = db.collection("groups").document(groupId)
        val memberRef = groupRef.collection("members").document()
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            memberRef,
            mapOf(
                "groupId" to groupId,
                "name" to cleanName,
                "linkedUid" to "",
                "role" to "viewer",
                "permissions" to MemberPermissions.viewer().toFirestoreMap(),
                "bankCode" to bankCode.trim().take(30),
                "bankAccount" to bankAccount.trim().take(40),
                "bankAccountName" to bankAccountName.trim().uppercase().take(80),
                "joinToken" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            groupRef,
            mapOf(
                "memberCount" to (currentMemberCount + 1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "member_added",
                actorUid = actorUid,
                actorName = actorName,
                targetId = memberRef.id,
                targetLabel = cleanName,
                summary = "$actorName đã thêm $cleanName vào nhóm"
            )
        )
        batch.commit().await()
    }

    suspend fun removeMember(
        groupId: String,
        actorUid: String,
        actorName: String,
        member: GroupMember,
        currentMemberCount: Int
    ) {
        val groupRef = db.collection("groups").document(groupId)
        val memberRef = groupRef.collection("members").document(member.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.delete(memberRef)
        batch.update(
            groupRef,
            mapOf(
                "memberCount" to maxOf(1, currentMemberCount - 1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "member_removed",
                actorUid = actorUid,
                actorName = actorName,
                targetId = member.id,
                targetLabel = member.name,
                summary = "$actorName đã xóa ${member.name} khỏi nhóm"
            )
        )
        batch.commit().await()
    }

    suspend fun addExpense(
        groupId: String,
        actorUid: String,
        actorName: String,
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splitType: String,
        splits: List<ExpenseSplit>,
        note: String,
        expenseDate: String,
        currentGroupTotal: Long
    ) {
        val cleanTitle = title.trim().take(120)
        val cleanNote = note.trim().take(300)
        val safeDate = expenseDate.trim().ifBlank { SplittingEngine.todayIso() }
        val groupRef = db.collection("groups").document(groupId)
        val expRef = groupRef.collection("expenses").document()
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            expRef,
            mapOf(
                "groupId" to groupId,
                "title" to cleanTitle,
                "amount" to amount,
                "category" to category,
                "paidByMemberId" to payer.id,
                "paidByName" to payer.name.take(80),
                "splitType" to splitType,
                "splits" to splits.map { it.toFirestoreMap() },
                "note" to cleanNote,
                "expenseDate" to safeDate,
                "createdByUid" to actorUid,
                "createdByName" to actorName.take(80),
                "lastEditedByUid" to actorUid,
                "lastEditedByName" to actorName.take(80),
                "editCount" to 0,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            groupRef,
            mapOf(
                "totalExpense" to (currentGroupTotal + amount),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "expense_created",
                actorUid = actorUid,
                actorName = actorName,
                targetId = expRef.id,
                targetLabel = cleanTitle,
                summary = "$actorName thêm \"$cleanTitle\" · ${SplittingEngine.formatVND(amount)}"
            )
        )
        batch.commit().await()
    }

    suspend fun deleteExpense(
        groupId: String,
        actorUid: String,
        actorName: String,
        expense: Expense,
        currentGroupTotal: Long
    ) {
        val groupRef = db.collection("groups").document(groupId)
        val expRef = groupRef.collection("expenses").document(expense.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.delete(expRef)
        batch.update(
            groupRef,
            mapOf(
                "totalExpense" to maxOf(0L, currentGroupTotal - expense.amount),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "expense_deleted",
                actorUid = actorUid,
                actorName = actorName,
                targetId = expense.id,
                targetLabel = expense.title,
                summary = "$actorName đã xóa khoản \"${expense.title}\" (${SplittingEngine.formatVND(expense.amount)})"
            )
        )
        batch.commit().await()
    }

    suspend fun recordSettlement(
        groupId: String,
        actorUid: String,
        actorName: String,
        fromMemberId: String,
        fromMemberName: String,
        toMemberId: String,
        toMemberName: String,
        amount: Long,
        method: String = "vietqr",
        note: String = "Đã thanh toán qua ChiaNhanh"
    ) {
        val groupRef = db.collection("groups").document(groupId)
        val stRef = groupRef.collection("settlements").document()
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            stRef,
            mapOf(
                "groupId" to groupId,
                "fromMemberId" to fromMemberId,
                "fromMemberName" to fromMemberName.take(80),
                "toMemberId" to toMemberId,
                "toMemberName" to toMemberName.take(80),
                "amount" to amount,
                "method" to method,
                "paidDate" to SplittingEngine.todayIso(),
                "note" to note.trim().take(200),
                "recordedByUid" to actorUid,
                "recordedByName" to actorName.take(80),
                "createdAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "settlement_created",
                actorUid = actorUid,
                actorName = actorName,
                targetId = stRef.id,
                targetLabel = "$fromMemberName -> $toMemberName",
                summary = "$fromMemberName đã trả $toMemberName ${SplittingEngine.formatVND(amount)}"
            )
        )
        batch.commit().await()
    }

    suspend fun updateExpense(
        groupId: String,
        actorUid: String,
        actorName: String,
        existing: Expense,
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splitType: String,
        splits: List<ExpenseSplit>,
        note: String,
        expenseDate: String,
        currentGroupTotal: Long
    ) {
        val cleanTitle = title.trim().take(120)
        val cleanNote = note.trim().take(300)
        val safeDate = expenseDate.trim().ifBlank { existing.expenseDate.ifBlank { SplittingEngine.todayIso() } }
        val groupRef = db.collection("groups").document(groupId)
        val expRef = groupRef.collection("expenses").document(existing.id)
        val actRef = groupRef.collection("activities").document()
        val delta = amount - existing.amount

        val batch = db.batch()
        batch.update(
            expRef,
            mapOf(
                "title" to cleanTitle,
                "amount" to amount,
                "category" to category,
                "paidByMemberId" to payer.id,
                "paidByName" to payer.name.take(80),
                "splitType" to splitType,
                "splits" to splits.map { it.toFirestoreMap() },
                "note" to cleanNote,
                "expenseDate" to safeDate,
                "lastEditedByUid" to actorUid,
                "lastEditedByName" to actorName.ifBlank { "Bạn" }.take(80),
                "editCount" to (existing.editCount + 1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        if (delta != 0L) {
            batch.update(
                groupRef,
                mapOf(
                    "totalExpense" to maxOf(0L, currentGroupTotal + delta),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "expense_updated",
                actorUid = actorUid,
                actorName = actorName,
                targetId = existing.id,
                targetLabel = cleanTitle,
                summary = "$actorName đã sửa \"$cleanTitle\" · ${SplittingEngine.formatVND(amount)}"
            )
        )
        batch.commit().await()
    }

    suspend fun deleteSettlement(
        groupId: String,
        actorUid: String,
        actorName: String,
        settlement: Settlement
    ) {
        val groupRef = db.collection("groups").document(groupId)
        val stRef = groupRef.collection("settlements").document(settlement.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.delete(stRef)
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "settlement_deleted",
                actorUid = actorUid,
                actorName = actorName,
                targetId = settlement.id,
                targetLabel = "${settlement.fromMemberName} -> ${settlement.toMemberName}",
                summary = "$actorName đã hủy xác nhận ${settlement.fromMemberName} → ${settlement.toMemberName} (${SplittingEngine.formatVND(settlement.amount)})"
            )
        )
        batch.commit().await()
    }

    suspend fun updateMemberBank(
        groupId: String,
        actorUid: String,
        actorName: String,
        member: GroupMember,
        bankCode: String,
        bankAccount: String,
        bankAccountName: String
    ) {
        val cleanCode = bankCode.trim().take(30)
        val cleanAcc = bankAccount.trim().take(40)
        val cleanAccName = bankAccountName.trim().take(80)
        val groupRef = db.collection("groups").document(groupId)
        val memberRef = groupRef.collection("members").document(member.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.update(
            memberRef,
            mapOf(
                "bankCode" to cleanCode,
                "bankAccount" to cleanAcc,
                "bankAccountName" to cleanAccName,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "member_bank_updated",
                actorUid = actorUid,
                actorName = actorName,
                targetId = member.id,
                targetLabel = member.name,
                summary = "$actorName đã cập nhật VietQR cho ${member.name}"
            )
        )
        batch.commit().await()
    }

    suspend fun updateMemberRole(
        groupId: String,
        actorUid: String,
        actorName: String,
        member: GroupMember,
        role: String,
        permissions: MemberPermissions
    ) {
        val safeRole = if (role in listOf("editor", "tracker", "viewer")) role else "viewer"
        val groupRef = db.collection("groups").document(groupId)
        val memberRef = groupRef.collection("members").document(member.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.update(
            memberRef,
            mapOf(
                "role" to safeRole,
                "permissions" to permissions.toFirestoreMap(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "member_permissions_updated",
                actorUid = actorUid,
                actorName = actorName,
                targetId = member.id,
                targetLabel = member.name,
                summary = "$actorName đã đổi quyền ${member.name} sang ${CategoryLabels.roleLabel(safeRole)}"
            )
        )
        batch.commit().await()
    }

    fun observeGroupShareLinks(uid: String, groupId: String): Flow<List<ShareLink>> = callbackFlow {
        val reg = db.collection("shareLinks")
            .whereEqualTo("createdByUid", uid)
            .limit(50)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents
                    ?.mapNotNull { doc ->
                        val docGroupId = doc.getString("groupId") ?: return@mapNotNull null
                        if (docGroupId != groupId) return@mapNotNull null
                        ShareLink(
                            tokenId = doc.getString("tokenId") ?: doc.id,
                            groupId = docGroupId,
                            groupName = doc.getString("groupName") ?: "",
                            groupCategory = doc.getString("groupCategory") ?: "an_uong",
                            accessMode = doc.getString("accessMode") ?: "view",
                            active = doc.getBoolean("active") ?: true,
                            createdByUid = doc.getString("createdByUid") ?: uid,
                            createdByName = doc.getString("createdByName") ?: "",
                            createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                        )
                    }
                    ?.sortedByDescending { it.createdAtMillis }
                    ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun createShareLink(
        group: Group,
        actorUid: String,
        actorName: String,
        accessMode: String = "track"
    ): String {
        val safeMode = when (accessMode) {
            "view", "track", "edit" -> accessMode
            else -> "track"
        }
        val tokenId = "lk_${randomToken(20)}"
        val linkRef = db.collection("shareLinks").document(tokenId)
        val groupRef = db.collection("groups").document(group.id)
        val actRef = groupRef.collection("activities").document()
        val modeLabel = CategoryLabels.shareModeLabel(safeMode)

        val batch = db.batch()
        batch.set(
            linkRef,
            mapOf(
                "tokenId" to tokenId,
                "groupId" to group.id,
                "groupName" to group.name.take(100),
                "groupCategory" to group.category,
                "accessMode" to safeMode,
                "active" to true,
                "createdByUid" to actorUid,
                "createdByName" to actorName.take(80),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        if (safeMode == "view") {
            batch.update(
                groupRef,
                mapOf(
                    "guestViewEnabled" to true,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        } else if (safeMode == "track") {
            batch.update(
                groupRef,
                mapOf(
                    "guestTrackEnabled" to true,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        } else if (safeMode == "edit") {
            batch.update(
                groupRef,
                mapOf(
                    "guestEditEnabled" to true,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.set(
            actRef,
            buildActivityMap(
                groupId = group.id,
                action = "share_link_created",
                actorUid = actorUid,
                actorName = actorName,
                targetId = tokenId,
                targetLabel = modeLabel,
                summary = "$actorName đã tạo liên kết chia sẻ quyền \"$modeLabel\""
            )
        )
        batch.commit().await()
        return "${BuildConfig.APP_URL}/?share=$tokenId"
    }

    suspend fun toggleShareLinkStatus(
        link: ShareLink,
        nextActive: Boolean,
        allGroupLinks: List<ShareLink>,
        actorUid: String,
        actorName: String
    ) {
        val linkRef = db.collection("shareLinks").document(link.tokenId)
        val groupRef = db.collection("groups").document(link.groupId)
        val actRef = groupRef.collection("activities").document()
        val modeLabel = CategoryLabels.shareModeLabel(link.accessMode)

        val batch = db.batch()
        batch.update(
            linkRef,
            mapOf(
                "active" to nextActive,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        if (link.accessMode == "view" || link.accessMode == "track" || link.accessMode == "edit") {
            val remainingActiveForMode = allGroupLinks.any { item ->
                if (item.accessMode != link.accessMode) false
                else if (item.tokenId == link.tokenId) nextActive
                else item.active
            }
            val flagKey = when (link.accessMode) {
                "view" -> "guestViewEnabled"
                "track" -> "guestTrackEnabled"
                else -> "guestEditEnabled"
            }
            batch.update(
                groupRef,
                mapOf(
                    flagKey to remainingActiveForMode,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }

        batch.set(
            actRef,
            buildActivityMap(
                groupId = link.groupId,
                action = if (nextActive) "share_link_created" else "share_link_revoked",
                actorUid = actorUid,
                actorName = actorName,
                targetId = link.tokenId,
                targetLabel = modeLabel,
                summary = if (nextActive) {
                    "$actorName đã kích hoạt lại link chia sẻ quyền \"$modeLabel\""
                } else {
                    "$actorName đã tắt link chia sẻ quyền \"$modeLabel\""
                }
            )
        )
        batch.commit().await()
    }

    suspend fun deleteShareLink(
        link: ShareLink,
        allGroupLinks: List<ShareLink>,
        actorUid: String,
        actorName: String
    ) {
        val linkRef = db.collection("shareLinks").document(link.tokenId)
        val groupRef = db.collection("groups").document(link.groupId)
        val actRef = groupRef.collection("activities").document()
        val modeLabel = CategoryLabels.shareModeLabel(link.accessMode)

        val batch = db.batch()
        batch.delete(linkRef)

        if (link.accessMode == "view" || link.accessMode == "track" || link.accessMode == "edit") {
            val remainingActiveForMode = allGroupLinks.any { item ->
                if (item.tokenId == link.tokenId) false
                else item.accessMode == link.accessMode && item.active
            }
            val flagKey = when (link.accessMode) {
                "view" -> "guestViewEnabled"
                "track" -> "guestTrackEnabled"
                else -> "guestEditEnabled"
            }
            batch.update(
                groupRef,
                mapOf(
                    flagKey to remainingActiveForMode,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }

        batch.set(
            actRef,
            buildActivityMap(
                groupId = link.groupId,
                action = "share_link_revoked",
                actorUid = actorUid,
                actorName = actorName,
                targetId = link.tokenId,
                targetLabel = modeLabel,
                summary = "$actorName đã xóa link chia sẻ quyền \"$modeLabel\""
            )
        )
        batch.commit().await()
    }

    // -------------------------------------------------------------------------
    // Group Settings & Pending Change Approvals
    // -------------------------------------------------------------------------

    fun observeGroupPendingChanges(groupId: String): Flow<List<PendingGroupChange>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("pendingChanges")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(60)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    val rawPayload = (doc.get("payload") as? Map<*, *>)
                        ?.entries
                        ?.mapNotNull { (k, v) -> (k as? String)?.let { it to v } }
                        ?.toMap()
                        ?: emptyMap()
                    PendingGroupChange(
                        id = doc.getString("id") ?: doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        changeType = doc.getString("changeType") ?: "expense_create",
                        status = doc.getString("status") ?: "pending",
                        shareToken = doc.getString("shareToken") ?: "",
                        proposerUid = doc.getString("proposerUid") ?: "",
                        proposerName = doc.getString("proposerName") ?: "Khách",
                        targetExpenseId = doc.getString("targetExpenseId") ?: "",
                        summary = doc.getString("summary") ?: "",
                        payload = rawPayload,
                        reviewedByUid = doc.getString("reviewedByUid") ?: "",
                        reviewedByName = doc.getString("reviewedByName") ?: "",
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun updateGroupSettings(
        groupId: String,
        requireEditApproval: Boolean? = null,
        guestEditEnabled: Boolean? = null
    ) {
        val updates = mutableMapOf<String, Any>(
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (requireEditApproval != null) updates["requireEditApproval"] = requireEditApproval
        if (guestEditEnabled != null) updates["guestEditEnabled"] = guestEditEnabled
        db.collection("groups").document(groupId).update(updates).await()
    }

    suspend fun updateGroupMeta(
        uid: String,
        actorName: String,
        groupId: String,
        name: String,
        description: String,
        category: String
    ) {
        val cleanName = name.trim().take(100)
        val cleanDesc = description.trim().take(300)
        val safeCat = if (category in listOf("an_uong", "du_lich", "vui_choi", "khac")) category else "khac"
        val groupRef = db.collection("groups").document(groupId)
        val memRef = db.collection("users").document(uid).collection("memberships").document(groupId)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.update(
            groupRef,
            mapOf(
                "name" to cleanName,
                "description" to cleanDesc,
                "category" to safeCat,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            memRef,
            mapOf(
                "groupName" to cleanName,
                "category" to safeCat,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "group_updated",
                actorUid = uid,
                actorName = actorName,
                targetId = groupId,
                targetLabel = cleanName,
                summary = "$actorName đã cập nhật thông tin nhóm \"$cleanName\""
            )
        )
        batch.commit().await()
    }

    suspend fun submitPendingGroupChange(
        groupId: String,
        changeType: String,
        proposerUid: String,
        proposerName: String,
        targetExpenseId: String = "",
        summary: String,
        payload: Map<String, Any>
    ) {
        val changeId = "chg_${randomToken(14)}"
        val ref = db.collection("groups").document(groupId)
            .collection("pendingChanges").document(changeId)
        ref.set(
            mapOf(
                "id" to changeId,
                "groupId" to groupId,
                "changeType" to changeType,
                "status" to "pending",
                "shareToken" to "",
                "proposerUid" to proposerUid.take(128),
                "proposerName" to proposerName.ifBlank { "Thành viên" }.take(80),
                "targetExpenseId" to targetExpenseId.take(128),
                "summary" to summary.ifBlank { "Đề xuất thay đổi" }.take(300),
                "payload" to payload,
                "reviewedByUid" to "",
                "reviewedByName" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun approvePendingGroupChange(
        groupId: String,
        currentGroupTotal: Long,
        change: PendingGroupChange,
        existingExpenses: List<Expense>,
        ownerUid: String,
        ownerName: String
    ) {
        val reviewerName = ownerName.ifBlank { "Trưởng nhóm" }.take(80)
        val groupRef = db.collection("groups").document(groupId)
        val changeRef = groupRef.collection("pendingChanges").document(change.id)
        val actRef = groupRef.collection("activities").document()
        val p = change.payload

        val batch = db.batch()
        batch.update(
            changeRef,
            mapOf(
                "status" to "approved",
                "reviewedByUid" to ownerUid,
                "reviewedByName" to reviewerName,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        when (change.changeType) {
            "expense_create" -> {
                val amount = (p["amount"] as? Number)?.toLong() ?: 0L
                val expRef = groupRef.collection("expenses").document()
                val rawSplits = (p["splits"] as? List<*>) ?: emptyList<Any>()
                batch.set(
                    expRef,
                    mapOf(
                        "groupId" to groupId,
                        "title" to ((p["title"] as? String) ?: "Khoản chi").take(120),
                        "amount" to maxOf(1L, amount),
                        "category" to ((p["category"] as? String) ?: "an_uong"),
                        "paidByMemberId" to ((p["paidByMemberId"] as? String) ?: ""),
                        "paidByName" to ((p["paidByName"] as? String) ?: "").take(80),
                        "splitType" to ((p["splitType"] as? String) ?: "equal"),
                        "splits" to rawSplits,
                        "note" to ((p["note"] as? String) ?: "").take(300),
                        "expenseDate" to ((p["expenseDate"] as? String) ?: SplittingEngine.todayIso()).take(30),
                        "createdByUid" to ownerUid,
                        "createdByName" to change.proposerName.ifBlank { "Khách" }.take(80),
                        "lastEditedByUid" to ownerUid,
                        "lastEditedByName" to reviewerName,
                        "editCount" to 0,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                batch.update(
                    groupRef,
                    mapOf(
                        "totalExpense" to maxOf(0L, currentGroupTotal + amount),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }

            "expense_update" -> {
                val existing = existingExpenses.firstOrNull { it.id == change.targetExpenseId }
                if (existing != null) {
                    val amount = (p["amount"] as? Number)?.toLong() ?: existing.amount
                    val rawSplits = (p["splits"] as? List<*>) ?: existing.splits.map { it.toFirestoreMap() }
                    val expRef = groupRef.collection("expenses").document(existing.id)
                    batch.update(
                        expRef,
                        mapOf(
                            "title" to ((p["title"] as? String) ?: existing.title).take(120),
                            "amount" to maxOf(1L, amount),
                            "category" to ((p["category"] as? String) ?: existing.category),
                            "paidByMemberId" to ((p["paidByMemberId"] as? String) ?: existing.paidByMemberId),
                            "paidByName" to ((p["paidByName"] as? String) ?: existing.paidByName).take(80),
                            "splitType" to ((p["splitType"] as? String) ?: existing.splitType),
                            "splits" to rawSplits,
                            "note" to ((p["note"] as? String) ?: existing.note).take(300),
                            "expenseDate" to ((p["expenseDate"] as? String) ?: existing.expenseDate).take(30),
                            "lastEditedByUid" to ownerUid,
                            "lastEditedByName" to "${change.proposerName} (duyệt bởi $reviewerName)".take(80),
                            "editCount" to (existing.editCount + 1),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                    batch.update(
                        groupRef,
                        mapOf(
                            "totalExpense" to maxOf(0L, currentGroupTotal - existing.amount + amount),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                }
            }

            "expense_delete" -> {
                val existing = existingExpenses.firstOrNull { it.id == change.targetExpenseId }
                if (existing != null) {
                    batch.delete(groupRef.collection("expenses").document(existing.id))
                    batch.update(
                        groupRef,
                        mapOf(
                            "totalExpense" to maxOf(0L, currentGroupTotal - existing.amount),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                }
            }

            "settlement_create" -> {
                val amount = (p["amount"] as? Number)?.toLong() ?: 0L
                val stRef = groupRef.collection("settlements").document()
                batch.set(
                    stRef,
                    mapOf(
                        "groupId" to groupId,
                        "fromMemberId" to ((p["fromMemberId"] as? String) ?: ""),
                        "fromMemberName" to ((p["fromMemberName"] as? String) ?: "").take(80),
                        "toMemberId" to ((p["toMemberId"] as? String) ?: ""),
                        "toMemberName" to ((p["toMemberName"] as? String) ?: "").take(80),
                        "amount" to maxOf(1L, amount),
                        "method" to ((p["method"] as? String) ?: "vietqr"),
                        "paidDate" to SplittingEngine.todayIso(),
                        "note" to ((p["note"] as? String) ?: "Đề xuất bởi ${change.proposerName}").take(200),
                        "recordedByUid" to ownerUid,
                        "recordedByName" to reviewerName,
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                )
            }
        }

        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "pending_change_approved",
                actorUid = ownerUid,
                actorName = reviewerName,
                targetId = change.id,
                targetLabel = change.proposerName.take(140),
                summary = "$reviewerName đã duyệt đề xuất của ${change.proposerName}: ${change.summary}"
            )
        )
        batch.commit().await()
    }

    suspend fun rejectPendingGroupChange(
        groupId: String,
        change: PendingGroupChange,
        ownerUid: String,
        ownerName: String
    ) {
        val reviewerName = ownerName.ifBlank { "Trưởng nhóm" }.take(80)
        val groupRef = db.collection("groups").document(groupId)
        val changeRef = groupRef.collection("pendingChanges").document(change.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.update(
            changeRef,
            mapOf(
                "status" to "rejected",
                "reviewedByUid" to ownerUid,
                "reviewedByName" to reviewerName,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "pending_change_rejected",
                actorUid = ownerUid,
                actorName = reviewerName,
                targetId = change.id,
                targetLabel = change.proposerName.take(140),
                summary = "$reviewerName đã từ chối đề xuất của ${change.proposerName}: ${change.summary}"
            )
        )
        batch.commit().await()
    }

    // -------------------------------------------------------------------------
    // Personal Debt Ledgers & Public Slips
    // -------------------------------------------------------------------------

    fun observePersonalLedgers(uid: String): Flow<List<PersonalDebtLedger>> = callbackFlow {
        val reg = db.collection("users").document(uid)
            .collection("personalDebts")
            .orderBy("updatedAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    PersonalDebtLedger(
                        id = doc.id,
                        ownerUid = doc.getString("ownerUid") ?: uid,
                        personName = doc.getString("personName") ?: "",
                        direction = doc.getString("direction") ?: "they_owe_me",
                        note = doc.getString("note") ?: "",
                        currentBalance = (doc.getLong("currentBalance") ?: doc.getDouble("currentBalance")?.toLong() ?: 0L),
                        status = doc.getString("status") ?: "open",
                        entryCount = doc.getLong("entryCount")?.toInt() ?: 0,
                        lastEntrySummary = doc.getString("lastEntrySummary") ?: "",
                        shareToken = doc.getString("shareToken") ?: "",
                        allowDebtorAdd = doc.getBoolean("allowDebtorAdd") ?: false,
                        pendingRequestCount = doc.getLong("pendingRequestCount")?.toInt() ?: 0,
                        dueDate = doc.getString("dueDate") ?: "",
                        reminderNote = doc.getString("reminderNote") ?: "",
                        updatedAtMillis = doc.getTimestamp("updatedAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observePersonalEntries(uid: String, ledgerId: String): Flow<List<PersonalDebtEntry>> = callbackFlow {
        val reg = db.collection("users").document(uid)
            .collection("personalDebts").document(ledgerId)
            .collection("entries")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    PersonalDebtEntry(
                        id = doc.id,
                        ledgerId = doc.getString("ledgerId") ?: ledgerId,
                        ownerUid = doc.getString("ownerUid") ?: uid,
                        type = doc.getString("type") ?: "add",
                        amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                        entryDate = doc.getString("entryDate") ?: "",
                        note = doc.getString("note") ?: "",
                        balanceAfter = (doc.getLong("balanceAfter") ?: doc.getDouble("balanceAfter")?.toLong() ?: 0L),
                        addedBy = doc.getString("addedBy") ?: "owner",
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observePendingPaymentRequests(tokenId: String): Flow<List<PersonalDebtPaymentRequest>> = callbackFlow {
        if (tokenId.isBlank()) {
            trySend(emptyList())
            awaitClose { }
            return@callbackFlow
        }
        val reg = db.collection("personalDebtSlips").document(tokenId)
            .collection("paymentRequests")
            .whereEqualTo("status", "pending")
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    PersonalDebtPaymentRequest(
                        id = doc.id,
                        tokenId = doc.getString("tokenId") ?: tokenId,
                        ownerUid = doc.getString("ownerUid") ?: "",
                        ledgerId = doc.getString("ledgerId") ?: "",
                        requestType = doc.getString("requestType") ?: "subtract",
                        amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                        entryDate = doc.getString("entryDate") ?: "",
                        note = doc.getString("note") ?: "",
                        status = doc.getString("status") ?: "pending",
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                }?.sortedByDescending { it.createdAtMillis } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun fetchPersonalEntries(uid: String, ledgerId: String): List<PersonalDebtEntry> {
        val snap = db.collection("users").document(uid)
            .collection("personalDebts").document(ledgerId)
            .collection("entries")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(60)
            .get()
            .await()
        return snap.documents.map { doc ->
            PersonalDebtEntry(
                id = doc.id,
                ledgerId = doc.getString("ledgerId") ?: ledgerId,
                ownerUid = doc.getString("ownerUid") ?: uid,
                type = doc.getString("type") ?: "add",
                amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                entryDate = doc.getString("entryDate") ?: "",
                note = doc.getString("note") ?: "",
                balanceAfter = (doc.getLong("balanceAfter") ?: doc.getDouble("balanceAfter")?.toLong() ?: 0L),
                addedBy = doc.getString("addedBy") ?: "owner",
                createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
            )
        }
    }

    suspend fun createPersonalLedger(
        uid: String,
        personName: String,
        direction: String,
        initialAmount: Long,
        note: String,
        dueDate: String = ""
    ): String {
        val cleanName = personName.trim().take(80)
        val cleanNote = note.trim().take(300)
        val cleanDueDate = dueDate.trim().take(30)
        val ledgerRef = db.collection("users").document(uid).collection("personalDebts").document()
        val ledgerId = ledgerRef.id
        val hasInitial = initialAmount > 0L

        val batch = db.batch()
        batch.set(
            ledgerRef,
            mapOf(
                "ownerUid" to uid,
                "personName" to cleanName,
                "direction" to direction,
                "note" to cleanNote,
                "currentBalance" to maxOf(0L, initialAmount),
                "status" to if (hasInitial) "open" else "settled",
                "entryCount" to if (hasInitial) 1 else 0,
                "lastEntrySummary" to if (hasInitial) "+${SplittingEngine.formatVND(initialAmount)}" else "",
                "shareToken" to "",
                "allowDebtorAdd" to false,
                "pendingRequestCount" to 0,
                "dueDate" to cleanDueDate,
                "reminderNote" to "",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        if (hasInitial) {
            val entryRef = ledgerRef.collection("entries").document()
            batch.set(
                entryRef,
                mapOf(
                    "ledgerId" to ledgerId,
                    "ownerUid" to uid,
                    "type" to "add",
                    "amount" to initialAmount,
                    "entryDate" to SplittingEngine.todayIso(),
                    "note" to cleanNote.ifBlank { "Ghi nợ ban đầu" }.take(160),
                    "balanceAfter" to initialAmount,
                    "addedBy" to "owner",
                    "createdAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.commit().await()
        return ledgerId
    }

    suspend fun addPersonalEntry(
        profile: UserProfile,
        ledger: PersonalDebtLedger,
        existingEntries: List<PersonalDebtEntry>,
        type: String,
        amount: Long,
        note: String,
        entryDate: String = SplittingEngine.todayIso()
    ) {
        val newBalance = if (type == "add") {
            ledger.currentBalance + amount
        } else {
            maxOf(0L, ledger.currentBalance - amount)
        }
        val newStatus = if (newBalance == 0L) "settled" else "open"
        val prefix = if (type == "add") "+" else "-"
        val cleanNote = note.trim().take(160)
        val summary = "$prefix${SplittingEngine.formatVND(amount)}${if (cleanNote.isNotEmpty()) " · $cleanNote" else ""}".take(180)

        val ledgerRef = db.collection("users").document(profile.uid)
            .collection("personalDebts").document(ledger.id)
        val entryRef = ledgerRef.collection("entries").document()

        val batch = db.batch()
        batch.set(
            entryRef,
            mapOf(
                "ledgerId" to ledger.id,
                "ownerUid" to profile.uid,
                "type" to type,
                "amount" to amount,
                "entryDate" to entryDate,
                "note" to cleanNote,
                "balanceAfter" to newBalance,
                "addedBy" to "owner",
                "createdAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            ledgerRef,
            mapOf(
                "currentBalance" to newBalance,
                "status" to newStatus,
                "entryCount" to (ledger.entryCount + 1),
                "lastEntrySummary" to summary,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )

        if (ledger.shareToken.isNotBlank()) {
            val newEntryModel = PersonalDebtEntry(
                id = entryRef.id,
                ledgerId = ledger.id,
                ownerUid = profile.uid,
                type = type,
                amount = amount,
                entryDate = entryDate,
                note = cleanNote,
                balanceAfter = newBalance,
                addedBy = "owner"
            )
            val slipEntries = (existingEntries.reversed() + newEntryModel).takeLast(50).map { it.toSlipMap() }
            val slipRef = db.collection("personalDebtSlips").document(ledger.shareToken)
            batch.update(
                slipRef,
                mapOf(
                    "currentBalance" to newBalance,
                    "status" to newStatus,
                    "recentEntries" to slipEntries,
                    "bankCode" to profile.bankCode.take(30),
                    "bankAccount" to profile.bankAccount.take(40),
                    "bankAccountName" to profile.bankAccountName.take(80),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.commit().await()
    }

    suspend fun deletePersonalLedger(uid: String, ledger: PersonalDebtLedger) {
        val batch = db.batch()
        batch.delete(db.collection("users").document(uid).collection("personalDebts").document(ledger.id))
        if (ledger.shareToken.isNotBlank()) {
            batch.delete(db.collection("personalDebtSlips").document(ledger.shareToken))
        }
        batch.commit().await()
    }

    suspend fun updatePersonalDebtMeta(
        uid: String,
        ledger: PersonalDebtLedger,
        personName: String,
        direction: String,
        note: String,
        dueDate: String
    ) {
        val cleanName = personName.trim().take(80)
        val safeDir = if (direction == "i_owe_them") "i_owe_them" else "they_owe_me"
        val cleanNote = note.trim().take(300)
        val cleanDue = dueDate.trim().take(30)
        val ledgerRef = db.collection("users").document(uid).collection("personalDebts").document(ledger.id)
        val batch = db.batch()
        batch.update(
            ledgerRef,
            mapOf(
                "personName" to cleanName,
                "direction" to safeDir,
                "note" to cleanNote,
                "dueDate" to cleanDue,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        if (ledger.shareToken.length >= 16) {
            val slipRef = db.collection("personalDebtSlips").document(ledger.shareToken)
            batch.update(
                slipRef,
                mapOf(
                    "personName" to cleanName,
                    "direction" to safeDir,
                    "dueDate" to cleanDue,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.commit().await()
    }

    suspend fun deletePersonalEntry(
        profile: UserProfile,
        ledger: PersonalDebtLedger,
        existingEntries: List<PersonalDebtEntry>,
        entryId: String
    ) {
        val chronological = existingEntries.sortedWith(
            compareBy<PersonalDebtEntry> { it.createdAtMillis }.thenBy { it.id }
        ).filterNot { it.id == entryId }

        var runningBalance = 0L
        val recomputed = chronological.map { e ->
            runningBalance = if (e.type == "add") {
                runningBalance + e.amount
            } else {
                maxOf(0L, runningBalance - e.amount)
            }
            e.copy(balanceAfter = runningBalance)
        }

        val lastEntry = recomputed.lastOrNull()
        val lastSummary = if (lastEntry != null) {
            val sign = if (lastEntry.type == "add") "+" else "-"
            "$sign${SplittingEngine.formatVND(lastEntry.amount)}${if (lastEntry.note.isNotBlank()) " · ${lastEntry.note}" else ""}".take(180)
        } else {
            ""
        }
        val newStatus = if (runningBalance == 0L) "settled" else "open"

        val ledgerRef = db.collection("users").document(profile.uid)
            .collection("personalDebts").document(ledger.id)
        val batch = db.batch()
        batch.delete(ledgerRef.collection("entries").document(entryId))

        for (item in recomputed) {
            val old = existingEntries.firstOrNull { it.id == item.id }
            if (old != null && old.balanceAfter != item.balanceAfter) {
                batch.update(
                    ledgerRef.collection("entries").document(item.id),
                    mapOf("balanceAfter" to item.balanceAfter)
                )
            }
        }

        batch.update(
            ledgerRef,
            mapOf(
                "currentBalance" to runningBalance,
                "status" to newStatus,
                "entryCount" to recomputed.size,
                "lastEntrySummary" to lastSummary,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        if (ledger.shareToken.length >= 16) {
            val slipRef = db.collection("personalDebtSlips").document(ledger.shareToken)
            batch.update(
                slipRef,
                mapOf(
                    "currentBalance" to runningBalance,
                    "status" to newStatus,
                    "recentEntries" to recomputed.takeLast(50).map { it.toSlipMap() },
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.commit().await()
    }

    suspend fun createOrGetPersonalSlipUrl(
        profile: UserProfile,
        ledger: PersonalDebtLedger,
        entries: List<PersonalDebtEntry>,
        allowDebtorAdd: Boolean = ledger.allowDebtorAdd
    ): String {
        val slipEntries = entries.reversed().takeLast(50).map { it.toSlipMap() }
        if (ledger.shareToken.isNotBlank()) {
            val slipRef = db.collection("personalDebtSlips").document(ledger.shareToken)
            val ledgerRef = db.collection("users").document(profile.uid)
                .collection("personalDebts").document(ledger.id)
            val batch = db.batch()
            batch.update(
                slipRef,
                mapOf(
                    "ownerName" to profile.displayName.ifBlank { "Chủ sổ" }.take(80),
                    "personName" to ledger.personName.take(80),
                    "direction" to ledger.direction,
                    "currentBalance" to ledger.currentBalance,
                    "status" to ledger.status,
                    "active" to true,
                    "allowDebtorAdd" to allowDebtorAdd,
                    "bankCode" to profile.bankCode.take(30),
                    "bankAccount" to profile.bankAccount.take(40),
                    "bankAccountName" to profile.bankAccountName.take(80),
                    "dueDate" to ledger.dueDate.take(30),
                    "recentEntries" to slipEntries,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.update(
                ledgerRef,
                mapOf(
                    "allowDebtorAdd" to allowDebtorAdd,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.commit().await()
            return "${BuildConfig.APP_URL}/?pdebt=${ledger.shareToken}"
        }

        val tokenId = randomToken(22)
        val slipRef = db.collection("personalDebtSlips").document(tokenId)
        val ledgerRef = db.collection("users").document(profile.uid)
            .collection("personalDebts").document(ledger.id)

        val batch = db.batch()
        batch.set(
            slipRef,
            mapOf(
                "tokenId" to tokenId,
                "ownerUid" to profile.uid,
                "ownerName" to profile.displayName.ifBlank { "Chủ sổ" }.take(80),
                "ledgerId" to ledger.id,
                "personName" to ledger.personName.take(80),
                "direction" to ledger.direction,
                "currentBalance" to ledger.currentBalance,
                "status" to ledger.status,
                "active" to true,
                "allowDebtorAdd" to allowDebtorAdd,
                "bankCode" to profile.bankCode.take(30),
                "bankAccount" to profile.bankAccount.take(40),
                "bankAccountName" to profile.bankAccountName.take(80),
                "dueDate" to ledger.dueDate.take(30),
                "recentEntries" to slipEntries,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            ledgerRef,
            mapOf(
                "shareToken" to tokenId,
                "allowDebtorAdd" to allowDebtorAdd,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.commit().await()
        return "${BuildConfig.APP_URL}/?pdebt=$tokenId"
    }

    suspend fun updatePersonalDebtDueDate(
        uid: String,
        ledger: PersonalDebtLedger,
        dueDate: String
    ) {
        val cleanDue = dueDate.trim().take(30)
        val ledgerRef = db.collection("users").document(uid)
            .collection("personalDebts").document(ledger.id)
        val batch = db.batch()
        batch.update(
            ledgerRef,
            mapOf(
                "dueDate" to cleanDue,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        if (ledger.shareToken.length >= 16) {
            val slipRef = db.collection("personalDebtSlips").document(ledger.shareToken)
            batch.update(
                slipRef,
                mapOf(
                    "dueDate" to cleanDue,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.commit().await()
    }

    suspend fun updatePersonalDebtAllowDebtorAdd(
        uid: String,
        ledger: PersonalDebtLedger,
        allowDebtorAdd: Boolean
    ) {
        val ledgerRef = db.collection("users").document(uid)
            .collection("personalDebts").document(ledger.id)
        val batch = db.batch()
        batch.update(
            ledgerRef,
            mapOf(
                "allowDebtorAdd" to allowDebtorAdd,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        if (ledger.shareToken.length >= 16) {
            val slipRef = db.collection("personalDebtSlips").document(ledger.shareToken)
            batch.update(
                slipRef,
                mapOf(
                    "allowDebtorAdd" to allowDebtorAdd,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
        }
        batch.commit().await()
    }

    suspend fun revokePersonalDebtSlip(uid: String, ledger: PersonalDebtLedger) {
        if (ledger.shareToken.isBlank()) return
        val tokenId = ledger.shareToken
        val reqSnap = db.collection("personalDebtSlips").document(tokenId)
            .collection("paymentRequests")
            .limit(100)
            .get()
            .await()

        val batch = db.batch()
        reqSnap.documents.forEach { d -> batch.delete(d.reference) }
        batch.delete(db.collection("personalDebtSlips").document(tokenId))
        batch.update(
            db.collection("users").document(uid).collection("personalDebts").document(ledger.id),
            mapOf(
                "shareToken" to "",
                "allowDebtorAdd" to false,
                "pendingRequestCount" to 0,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.commit().await()
    }

    suspend fun approvePaymentRequest(
        profile: UserProfile,
        ledger: PersonalDebtLedger,
        existingEntries: List<PersonalDebtEntry>,
        request: PersonalDebtPaymentRequest
    ) {
        val isAdd = request.requestType == "add"
        val entryType = if (isAdd) "add" else "subtract"
        val effectiveAmount = if (isAdd) {
            request.amount.coerceAtLeast(1L)
        } else {
            minOf(request.amount, ledger.currentBalance).coerceAtLeast(1L)
        }
        val newBalance = if (isAdd) {
            ledger.currentBalance + effectiveAmount
        } else {
            maxOf(0L, ledger.currentBalance - effectiveAmount)
        }
        val newStatus = if (newBalance == 0L) "settled" else "open"
        val defaultNote = if (isAdd) {
            "${ledger.personName} ghi thêm nợ (đã duyệt)"
        } else if (ledger.direction == "they_owe_me") {
            "${ledger.personName} báo đã trả (đã duyệt)"
        } else {
            "${ledger.personName} xác nhận đã nhận tiền"
        }
        val cleanNote = request.note.ifBlank { defaultNote }.take(160)
        val sign = if (isAdd) "+" else "-"
        val summary = "$sign${SplittingEngine.formatVND(effectiveAmount)} · $cleanNote".take(180)

        val ledgerRef = db.collection("users").document(profile.uid)
            .collection("personalDebts").document(ledger.id)
        val entryRef = ledgerRef.collection("entries").document()
        val slipRef = db.collection("personalDebtSlips").document(request.tokenId)
        val reqRef = slipRef.collection("paymentRequests").document(request.id)

        val newEntry = PersonalDebtEntry(
            id = entryRef.id,
            ledgerId = ledger.id,
            ownerUid = profile.uid,
            type = entryType,
            amount = effectiveAmount,
            entryDate = request.entryDate.ifBlank { SplittingEngine.todayIso() },
            note = cleanNote,
            balanceAfter = newBalance,
            addedBy = "debtor"
        )
        val slipEntries = (existingEntries.reversed() + newEntry).takeLast(50).map { it.toSlipMap() }

        val batch = db.batch()
        batch.set(
            entryRef,
            mapOf(
                "ledgerId" to ledger.id,
                "ownerUid" to profile.uid,
                "type" to entryType,
                "amount" to effectiveAmount,
                "entryDate" to newEntry.entryDate,
                "note" to cleanNote,
                "balanceAfter" to newBalance,
                "addedBy" to "debtor",
                "createdAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            ledgerRef,
            mapOf(
                "currentBalance" to newBalance,
                "status" to newStatus,
                "entryCount" to (ledger.entryCount + 1),
                "lastEntrySummary" to summary,
                "pendingRequestCount" to maxOf(0, ledger.pendingRequestCount - 1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            slipRef,
            mapOf(
                "currentBalance" to newBalance,
                "status" to newStatus,
                "recentEntries" to slipEntries,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            reqRef,
            mapOf(
                "status" to "approved",
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.commit().await()
    }

    suspend fun rejectPaymentRequest(
        uid: String,
        ledger: PersonalDebtLedger,
        request: PersonalDebtPaymentRequest
    ) {
        val ledgerRef = db.collection("users").document(uid)
            .collection("personalDebts").document(ledger.id)
        val reqRef = db.collection("personalDebtSlips").document(request.tokenId)
            .collection("paymentRequests").document(request.id)

        val batch = db.batch()
        batch.update(
            reqRef,
            mapOf(
                "status" to "rejected",
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            ledgerRef,
            mapOf(
                "pendingRequestCount" to maxOf(0, ledger.pendingRequestCount - 1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.commit().await()
    }

    // -------------------------------------------------------------------------
    // Recurring Expenses & Shared Group Fund
    // -------------------------------------------------------------------------

    fun observeRecurringExpenses(groupId: String): Flow<List<RecurringExpense>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("recurringExpenses")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    val rawSplits = (doc.get("splits") as? List<*>)?.mapNotNull { item ->
                        val map = item as? Map<*, *> ?: return@mapNotNull null
                        ExpenseSplit(
                            memberId = map["memberId"] as? String ?: "",
                            memberName = map["memberName"] as? String ?: "",
                            amount = (map["amount"] as? Number)?.toLong() ?: 0L,
                            percentage = (map["percentage"] as? Number)?.toDouble() ?: 0.0
                        )
                    } ?: emptyList()
                    RecurringExpense(
                        id = doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        title = doc.getString("title") ?: "",
                        amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                        category = doc.getString("category") ?: "luu_tru",
                        paidByMemberId = doc.getString("paidByMemberId") ?: "",
                        paidByName = doc.getString("paidByName") ?: "",
                        splitType = doc.getString("splitType") ?: "equal",
                        splits = rawSplits,
                        cadence = doc.getString("cadence") ?: "monthly",
                        dayOfPeriod = doc.getLong("dayOfPeriod")?.toInt() ?: 1,
                        nextDueDate = doc.getString("nextDueDate") ?: "",
                        lastGeneratedDate = doc.getString("lastGeneratedDate") ?: "",
                        active = doc.getBoolean("active") ?: true,
                        note = doc.getString("note") ?: "",
                        lastGeneratedAtMillis = doc.getTimestamp("updatedAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    private fun computeNextDueDate(currentDue: String, cadence: String, dayOfPeriod: Int): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val cal = Calendar.getInstance()
        try {
            if (currentDue.matches(Regex("\\d{4}-\\d{2}-\\d{2}"))) {
                cal.time = fmt.parse(currentDue) ?: cal.time
            }
        } catch (_: Throwable) {
        }
        if (cadence == "weekly") {
            cal.add(Calendar.DAY_OF_YEAR, 7)
        } else {
            cal.add(Calendar.MONTH, 1)
            val maxDay = cal.getActualMaximum(Calendar.DAY_OF_MONTH)
            cal.set(Calendar.DAY_OF_MONTH, dayOfPeriod.coerceIn(1, maxDay))
        }
        return fmt.format(cal.time)
    }

    suspend fun addRecurringExpense(
        groupId: String,
        actorUid: String,
        actorName: String,
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splits: List<ExpenseSplit>,
        cadence: String,
        nextDueDate: String,
        note: String
    ) {
        val cleanTitle = title.trim().take(120)
        val cleanNote = note.trim().take(300)
        val safeDue = nextDueDate.trim().ifBlank { SplittingEngine.todayIso() }.take(30)
        val dayOfPeriod = safeDue.substringAfterLast("-", "1").toIntOrNull()?.coerceIn(1, 31) ?: 1
        val safeCadence = if (cadence == "weekly") "weekly" else "monthly"

        val groupRef = db.collection("groups").document(groupId)
        val recId = "rec_${randomToken(14)}"
        val recRef = groupRef.collection("recurringExpenses").document(recId)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            recRef,
            mapOf(
                "groupId" to groupId,
                "title" to cleanTitle,
                "amount" to amount,
                "category" to category,
                "paidByMemberId" to payer.id,
                "paidByName" to payer.name.take(80),
                "splitType" to "equal",
                "splits" to splits.map { it.toFirestoreMap() },
                "cadence" to safeCadence,
                "dayOfPeriod" to dayOfPeriod,
                "nextDueDate" to safeDue,
                "lastGeneratedDate" to "",
                "active" to true,
                "note" to cleanNote,
                "createdByUid" to actorUid,
                "createdByName" to actorName.ifBlank { "Thành viên" }.take(80),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        val cadenceLabel = if (safeCadence == "monthly") "hàng tháng" else "hàng tuần"
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "recurring_created",
                actorUid = actorUid,
                actorName = actorName,
                targetId = recId,
                targetLabel = cleanTitle,
                summary = "$actorName đã tạo lịch chi định kỳ \"$cleanTitle\" (${SplittingEngine.formatVND(amount)} · $cadenceLabel)"
            )
        )
        batch.commit().await()
    }

    suspend fun generateExpenseFromRecurring(
        groupId: String,
        currentGroupTotal: Long,
        recurring: RecurringExpense,
        actorUid: String,
        actorName: String
    ) {
        val today = SplittingEngine.todayIso()
        val nextDue = computeNextDueDate(recurring.nextDueDate.ifBlank { today }, recurring.cadence, recurring.dayOfPeriod)
        val cycleTag = if (recurring.cadence == "monthly") {
            "T${today.substring(5, 7).toIntOrNull() ?: 1}/${today.substring(0, 4)}"
        } else {
            "Tuần ${today.substring(8, 10)}/${today.substring(5, 7)}"
        }
        val expTitle = "${recurring.title} ($cycleTag)".take(120)
        val safeActor = actorName.ifBlank { "Thành viên" }.take(80)

        val groupRef = db.collection("groups").document(groupId)
        val expRef = groupRef.collection("expenses").document()
        val recRef = groupRef.collection("recurringExpenses").document(recurring.id)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            expRef,
            mapOf(
                "groupId" to groupId,
                "title" to expTitle,
                "amount" to recurring.amount,
                "category" to recurring.category,
                "paidByMemberId" to recurring.paidByMemberId,
                "paidByName" to recurring.paidByName.take(80),
                "splitType" to recurring.splitType,
                "splits" to recurring.splits.map { it.toFirestoreMap() },
                "note" to recurring.note.ifBlank { "Tạo tự động từ khoản chi định kỳ" }.take(300),
                "expenseDate" to today,
                "createdByUid" to actorUid,
                "createdByName" to safeActor,
                "lastEditedByUid" to actorUid,
                "lastEditedByName" to safeActor,
                "editCount" to 0,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            groupRef,
            mapOf(
                "totalExpense" to (currentGroupTotal + recurring.amount),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.update(
            recRef,
            mapOf(
                "nextDueDate" to nextDue,
                "lastGeneratedDate" to today,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = "recurring_generated",
                actorUid = actorUid,
                actorName = safeActor,
                targetId = expRef.id,
                targetLabel = expTitle,
                summary = "$safeActor đã chốt kỳ khoản định kỳ \"$expTitle\" (${SplittingEngine.formatVND(recurring.amount)})"
            )
        )
        batch.commit().await()
    }

    suspend fun toggleRecurringActive(groupId: String, recurringId: String, nextActive: Boolean) {
        db.collection("groups").document(groupId)
            .collection("recurringExpenses").document(recurringId)
            .update(
                mapOf(
                    "active" to nextActive,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            .await()
    }

    suspend fun deleteRecurringExpense(
        groupId: String,
        recurring: RecurringExpense,
        actorUid: String,
        actorName: String
    ) {
        val groupRef = db.collection("groups").document(groupId)
        val batch = db.batch()
        batch.delete(groupRef.collection("recurringExpenses").document(recurring.id))
        batch.set(
            groupRef.collection("activities").document(),
            buildActivityMap(
                groupId = groupId,
                action = "recurring_deleted",
                actorUid = actorUid,
                actorName = actorName,
                targetId = recurring.id,
                targetLabel = recurring.title,
                summary = "$actorName đã xóa khoản chi định kỳ \"${recurring.title}\""
            )
        )
        batch.commit().await()
    }

    fun observeGroupFundEntries(groupId: String): Flow<List<GroupFundEntry>> = callbackFlow {
        val reg = db.collection("groups").document(groupId)
            .collection("fundEntries")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(100)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.map { doc ->
                    GroupFundEntry(
                        id = doc.id,
                        groupId = doc.getString("groupId") ?: groupId,
                        type = doc.getString("type") ?: "contribute",
                        memberId = doc.getString("memberId") ?: "",
                        memberName = doc.getString("memberName") ?: "",
                        amount = (doc.getLong("amount") ?: doc.getDouble("amount")?.toLong() ?: 0L),
                        title = doc.getString("title") ?: "",
                        category = doc.getString("category") ?: "khac",
                        entryDate = doc.getString("entryDate") ?: "",
                        note = doc.getString("note") ?: "",
                        createdByUid = doc.getString("createdByUid") ?: "",
                        createdByName = doc.getString("createdByName") ?: "",
                        createdAtMillis = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun addGroupFundEntry(
        groupId: String,
        actorUid: String,
        actorName: String,
        type: String,
        title: String,
        amount: Long,
        memberId: String,
        memberName: String,
        category: String = "khac",
        note: String = ""
    ) {
        val safeType = when (type) {
            "contribute", "spend", "refund" -> type
            else -> "contribute"
        }
        val cleanTitle = title.trim().ifBlank {
            when (safeType) {
                "contribute" -> "Đóng quỹ nhóm"
                "refund" -> "Hoàn quỹ nhóm"
                else -> "Chi từ quỹ chung"
            }
        }.take(120)
        val safeActor = actorName.ifBlank { "Thành viên" }.take(80)
        val entryId = "fnd_${randomToken(14)}"
        val groupRef = db.collection("groups").document(groupId)
        val entryRef = groupRef.collection("fundEntries").document(entryId)
        val actRef = groupRef.collection("activities").document()

        val batch = db.batch()
        batch.set(
            entryRef,
            mapOf(
                "groupId" to groupId,
                "type" to safeType,
                "title" to cleanTitle,
                "amount" to amount,
                "memberId" to memberId.take(128),
                "memberName" to memberName.take(80),
                "category" to category,
                "entryDate" to SplittingEngine.todayIso(),
                "note" to note.trim().take(300),
                "createdByUid" to actorUid,
                "createdByName" to safeActor,
                "createdAt" to FieldValue.serverTimestamp()
            )
        )
        val action = if (safeType == "contribute") "fund_contributed" else "fund_spent"
        val summary = when (safeType) {
            "contribute" -> "$safeActor ghi nhận ${memberName.ifBlank { "thành viên" }} đóng quỹ chung ${SplittingEngine.formatVND(amount)} ($cleanTitle)"
            "refund" -> "$safeActor hoàn quỹ ${SplittingEngine.formatVND(amount)} cho ${memberName.ifBlank { "thành viên" }} ($cleanTitle)"
            else -> "$safeActor chi từ quỹ chung ${SplittingEngine.formatVND(amount)} cho \"$cleanTitle\""
        }
        batch.set(
            actRef,
            buildActivityMap(
                groupId = groupId,
                action = action,
                actorUid = actorUid,
                actorName = safeActor,
                targetId = entryId,
                targetLabel = cleanTitle,
                summary = summary
            )
        )
        batch.commit().await()
    }

    suspend fun deleteGroupFundEntry(
        groupId: String,
        entry: GroupFundEntry,
        actorUid: String,
        actorName: String
    ) {
        val groupRef = db.collection("groups").document(groupId)
        val batch = db.batch()
        batch.delete(groupRef.collection("fundEntries").document(entry.id))
        batch.set(
            groupRef.collection("activities").document(),
            buildActivityMap(
                groupId = groupId,
                action = "fund_deleted",
                actorUid = actorUid,
                actorName = actorName,
                targetId = entry.id,
                targetLabel = entry.title,
                summary = "$actorName đã xóa giao dịch quỹ \"${entry.title}\" (${SplittingEngine.formatVND(entry.amount)})"
            )
        )
        batch.commit().await()
    }

    private fun PersonalDebtEntry.toSlipMap(): Map<String, Any> = mapOf(
        "id" to id,
        "type" to type,
        "amount" to amount,
        "entryDate" to entryDate.ifBlank { SplittingEngine.todayIso() },
        "note" to note.take(160),
        "balanceAfter" to balanceAfter,
        "addedBy" to if (addedBy == "debtor") "debtor" else "owner"
    )

    private fun buildActivityMap(
        groupId: String,
        action: String,
        actorUid: String,
        actorName: String,
        targetId: String,
        targetLabel: String,
        summary: String
    ): Map<String, Any> = mapOf(
        "groupId" to groupId,
        "action" to action,
        "actorUid" to actorUid,
        "actorName" to actorName.ifBlank { "Thành viên" }.take(80),
        "targetId" to targetId.take(128),
        "targetLabel" to targetLabel.take(140),
        "summary" to summary.take(300),
        "changes" to emptyList<Map<String, String>>(),
        "createdAt" to FieldValue.serverTimestamp()
    )

    private fun randomToken(length: Int): String {
        val chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        val rnd = SecureRandom()
        return buildString(length) {
            repeat(length) { append(chars[rnd.nextInt(chars.length)]) }
        }
    }
}
