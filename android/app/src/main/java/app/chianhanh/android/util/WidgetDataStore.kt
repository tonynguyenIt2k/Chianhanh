package app.chianhanh.android.util

import android.content.Context
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.UserMembership
import org.json.JSONArray
import org.json.JSONObject

data class WidgetDebtItem(
    val id: String,
    val personName: String,
    val direction: String,
    val balance: Long,
    val subtitle: String,
    val pendingCount: Int
)

data class WidgetGroupItem(
    val groupId: String,
    val groupName: String,
    val categoryLabel: String,
    val roleLabel: String
)

data class WidgetSnapshot(
    val totalOwedToMe: Long = 0L,
    val totalIOwe: Long = 0L,
    val openDebtCount: Int = 0,
    val groupCount: Int = 0,
    val debts: List<WidgetDebtItem> = emptyList(),
    val groups: List<WidgetGroupItem> = emptyList()
)

object WidgetDataStore {

    private const val PREFS_NAME = "chianhanh_widget_store"
    private const val KEY_DEBTS_JSON = "debts_json"
    private const val KEY_GROUPS_JSON = "groups_json"
    private const val KEY_TOTAL_OWED_TO_ME = "total_owed_to_me"
    private const val KEY_TOTAL_I_OWE = "total_i_owe"
    private const val KEY_OPEN_DEBT_COUNT = "open_debt_count"
    private const val KEY_GROUP_COUNT = "group_count"
    private const val KEY_TAB_PREFIX = "widget_tab_"

    const val TAB_DEBTS = "debts"
    const val TAB_GROUPS = "groups"

    private fun categoryLabel(category: String): String = when (category) {
        "an_uong" -> "Ăn uống"
        "du_lich" -> "Du lịch"
        "tien_nha" -> "Tiền nhà"
        "mua_sam" -> "Mua sắm"
        "giai_tri" -> "Giải trí"
        else -> "Chia nhóm"
    }

    private fun roleLabel(role: String): String = when (role) {
        "owner" -> "Trưởng nhóm"
        "editor" -> "Chỉnh sửa"
        "tracker" -> "Theo dõi"
        else -> "Thành viên"
    }

    fun saveDebts(context: Context, ledgers: List<PersonalDebtLedger>) {
        val openLedgers = ledgers.filter { it.status != "settled" && it.currentBalance > 0L }
        val totalOwedToMe = openLedgers
            .filter { it.direction == "they_owe_me" }
            .sumOf { it.currentBalance }
        val totalIOwe = openLedgers
            .filter { it.direction != "they_owe_me" }
            .sumOf { it.currentBalance }

        val topLedgers = (openLedgers.ifEmpty { ledgers })
            .sortedByDescending { it.updatedAtMillis }
            .take(3)

        val arr = JSONArray()
        for (item in topLedgers) {
            val dirPrefix = if (item.direction == "they_owe_me") "Nợ mình" else "Mình nợ"
            val extra = item.lastEntrySummary.ifBlank { item.note }
            val subtitle = buildString {
                append(dirPrefix)
                if (item.pendingRequestCount > 0) {
                    append(" · ${item.pendingRequestCount} chờ duyệt")
                } else if (extra.isNotBlank()) {
                    append(" · $extra")
                }
            }
            arr.put(
                JSONObject().apply {
                    put("id", item.id)
                    put("personName", item.personName.ifBlank { "Sổ nợ" })
                    put("direction", item.direction)
                    put("balance", item.currentBalance)
                    put("subtitle", subtitle)
                    put("pendingCount", item.pendingRequestCount)
                }
            )
        }

        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_DEBTS_JSON, arr.toString())
            .putLong(KEY_TOTAL_OWED_TO_ME, totalOwedToMe)
            .putLong(KEY_TOTAL_I_OWE, totalIOwe)
            .putInt(KEY_OPEN_DEBT_COUNT, openLedgers.size)
            .apply()
    }

    fun saveGroups(context: Context, memberships: List<UserMembership>) {
        val topGroups = memberships
            .sortedByDescending { it.updatedAtMillis }
            .take(3)

        val arr = JSONArray()
        for (m in topGroups) {
            arr.put(
                JSONObject().apply {
                    put("groupId", m.groupId)
                    put("groupName", m.groupName.ifBlank { "Nhóm chi tiêu" })
                    put("categoryLabel", categoryLabel(m.category))
                    put("roleLabel", roleLabel(m.role))
                }
            )
        }

        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_GROUPS_JSON, arr.toString())
            .putInt(KEY_GROUP_COUNT, memberships.size)
            .apply()
    }

    fun clearAll(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_DEBTS_JSON)
            .remove(KEY_GROUPS_JSON)
            .remove(KEY_TOTAL_OWED_TO_ME)
            .remove(KEY_TOTAL_I_OWE)
            .remove(KEY_OPEN_DEBT_COUNT)
            .remove(KEY_GROUP_COUNT)
            .apply()
    }

    fun readSnapshot(context: Context): WidgetSnapshot {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val debts = mutableListOf<WidgetDebtItem>()
        try {
            val arr = JSONArray(prefs.getString(KEY_DEBTS_JSON, "[]") ?: "[]")
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                debts += WidgetDebtItem(
                    id = obj.optString("id"),
                    personName = obj.optString("personName"),
                    direction = obj.optString("direction", "they_owe_me"),
                    balance = obj.optLong("balance", 0L),
                    subtitle = obj.optString("subtitle"),
                    pendingCount = obj.optInt("pendingCount", 0)
                )
            }
        } catch (_: Throwable) {
        }

        val groups = mutableListOf<WidgetGroupItem>()
        try {
            val arr = JSONArray(prefs.getString(KEY_GROUPS_JSON, "[]") ?: "[]")
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                groups += WidgetGroupItem(
                    groupId = obj.optString("groupId"),
                    groupName = obj.optString("groupName"),
                    categoryLabel = obj.optString("categoryLabel"),
                    roleLabel = obj.optString("roleLabel")
                )
            }
        } catch (_: Throwable) {
        }

        return WidgetSnapshot(
            totalOwedToMe = prefs.getLong(KEY_TOTAL_OWED_TO_ME, 0L),
            totalIOwe = prefs.getLong(KEY_TOTAL_I_OWE, 0L),
            openDebtCount = prefs.getInt(KEY_OPEN_DEBT_COUNT, debts.size),
            groupCount = prefs.getInt(KEY_GROUP_COUNT, groups.size),
            debts = debts,
            groups = groups
        )
    }

    fun getSelectedTab(context: Context, appWidgetId: Int, snapshot: WidgetSnapshot): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString("$KEY_TAB_PREFIX$appWidgetId", null)
        if (saved == TAB_DEBTS || saved == TAB_GROUPS) return saved
        return if (snapshot.debts.isNotEmpty() || snapshot.groups.isEmpty()) TAB_DEBTS else TAB_GROUPS
    }

    fun setSelectedTab(context: Context, appWidgetId: Int, tab: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString("$KEY_TAB_PREFIX$appWidgetId", tab)
            .apply()
    }
}
