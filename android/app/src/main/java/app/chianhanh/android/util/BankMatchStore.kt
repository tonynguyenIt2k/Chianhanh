package app.chianhanh.android.util

import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import app.chianhanh.android.model.PendingBankMatch
import app.chianhanh.android.model.PersonalDebtLedger
import org.json.JSONArray
import org.json.JSONObject

data class CachedOpenDebt(
    val id: String,
    val personName: String,
    val currentBalance: Long,
    val direction: String = "they_owe_me"
)

object BankMatchStore {

    private const val PREFS_NAME = "chianhanh_bank_matcher_prefs"
    private const val KEY_OPEN_DEBTS = "open_debts_json"
    private const val KEY_PENDING_MATCHES = "pending_matches_json"
    private const val KEY_LAST_SIG = "last_seen_sig"
    private const val KEY_LAST_SIG_AT = "last_seen_sig_at"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun isNotificationListenerEnabled(context: Context): Boolean {
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ) ?: return false
        val target = ComponentName(context, BankNotificationListenerService::class.java)
        val flat = target.flattenToString()
        val shortFlat = target.flattenToShortString()
        return enabled.split(":").any { item ->
            item.equals(flat, ignoreCase = true) ||
                item.equals(shortFlat, ignoreCase = true) ||
                item.contains(BankNotificationListenerService::class.java.simpleName)
        }
    }

    fun syncOpenDebts(context: Context, ledgers: List<PersonalDebtLedger>) {
        val arr = JSONArray()
        ledgers
            .filter {
                (it.direction == "they_owe_me" || it.direction == "i_owe_them") &&
                    it.currentBalance > 0L
            }
            .forEach { ledger ->
                arr.put(
                    JSONObject().apply {
                        put("id", ledger.id)
                        put("personName", ledger.personName)
                        put("currentBalance", ledger.currentBalance)
                        put("direction", ledger.direction)
                    }
                )
            }
        prefs(context).edit().putString(KEY_OPEN_DEBTS, arr.toString()).apply()
    }

    fun getCachedOpenDebts(context: Context): List<CachedOpenDebt> {
        val raw = prefs(context).getString(KEY_OPEN_DEBTS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("id")
                    val name = obj.optString("personName")
                    val balance = obj.optLong("currentBalance", 0L)
                    val direction = obj.optString("direction", "they_owe_me").ifBlank { "they_owe_me" }
                    if (id.isNotBlank() && name.isNotBlank() && balance > 0L) {
                        add(
                            CachedOpenDebt(
                                id = id,
                                personName = name,
                                currentBalance = balance,
                                direction = direction
                            )
                        )
                    }
                }
            }
        } catch (_: Throwable) {
            emptyList()
        }
    }

    fun wasRecentlySeen(context: Context, signature: String, windowMs: Long = 90_000L): Boolean {
        val p = prefs(context)
        val lastSig = p.getString(KEY_LAST_SIG, "")
        val lastAt = p.getLong(KEY_LAST_SIG_AT, 0L)
        val now = System.currentTimeMillis()
        if (lastSig == signature && now - lastAt < windowMs) {
            return true
        }
        p.edit()
            .putString(KEY_LAST_SIG, signature)
            .putLong(KEY_LAST_SIG_AT, now)
            .apply()
        return false
    }

    fun addPendingMatch(context: Context, match: PendingBankMatch) {
        val existing = getPendingMatches(context)
            .filterNot {
                it.id == match.id ||
                    (it.matchedLedgerId == match.matchedLedgerId &&
                        it.amount == match.amount &&
                        kotlin.math.abs(match.detectedAtMillis - it.detectedAtMillis) < 120_000L)
            }
        val updated = (listOf(match) + existing).take(15)
        savePendingMatches(context, updated)
    }

    fun getPendingMatches(context: Context): List<PendingBankMatch> {
        val raw = prefs(context).getString(KEY_PENDING_MATCHES, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("id")
                    if (id.isBlank()) continue
                    add(
                        PendingBankMatch(
                            id = id,
                            bankName = obj.optString("bankName"),
                            amount = obj.optLong("amount", 0L),
                            rawText = obj.optString("rawText"),
                            matchedLedgerId = obj.optString("matchedLedgerId"),
                            matchedPersonName = obj.optString("matchedPersonName"),
                            matchedBalance = obj.optLong("matchedBalance", 0L),
                            direction = obj.optString("direction", "they_owe_me").ifBlank { "they_owe_me" },
                            detectedAtMillis = obj.optLong("detectedAtMillis", 0L)
                        )
                    )
                }
            }
        } catch (_: Throwable) {
            emptyList()
        }
    }

    fun removePendingMatch(context: Context, matchId: String) {
        val updated = getPendingMatches(context).filterNot { it.id == matchId }
        savePendingMatches(context, updated)
    }

    fun clearAll(context: Context) {
        prefs(context).edit().clear().apply()
    }

    private fun savePendingMatches(context: Context, matches: List<PendingBankMatch>) {
        val arr = JSONArray()
        matches.forEach { m ->
            arr.put(
                JSONObject().apply {
                    put("id", m.id)
                    put("bankName", m.bankName)
                    put("amount", m.amount)
                    put("rawText", m.rawText.take(260))
                    put("matchedLedgerId", m.matchedLedgerId)
                    put("matchedPersonName", m.matchedPersonName)
                    put("matchedBalance", m.matchedBalance)
                    put("direction", m.direction)
                    put("detectedAtMillis", m.detectedAtMillis)
                }
            )
        }
        prefs(context).edit().putString(KEY_PENDING_MATCHES, arr.toString()).apply()
    }
}
