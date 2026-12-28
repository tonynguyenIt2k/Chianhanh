package app.chianhanh.android.util

import app.chianhanh.android.model.DebtTransfer
import app.chianhanh.android.model.Expense
import app.chianhanh.android.model.ExpenseSplit
import app.chianhanh.android.model.GroupMember
import app.chianhanh.android.model.MemberBalance
import app.chianhanh.android.model.Settlement
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.roundToLong

object SplittingEngine {

    private val vnSymbols = DecimalFormatSymbols(Locale("vi", "VN")).apply {
        groupingSeparator = '.'
        decimalSeparator = ','
    }

    fun formatVND(amount: Long): String {
        val sign = if (amount < 0) "-" else ""
        val formatted = DecimalFormat("#,###", vnSymbols).format(abs(amount))
        return "$sign$formatted ₫"
    }

    fun formatCompactVND(amount: Long): String {
        val absVal = abs(amount)
        val sign = if (amount < 0) "-" else ""
        return when {
            absVal >= 1_000_000_000L -> {
                val v = String.format(Locale.US, "%.1f", absVal / 1_000_000_000.0).removeSuffix(".0")
                "${sign}${v}tỷ"
            }
            absVal >= 1_000_000L -> {
                val v = String.format(Locale.US, "%.1f", absVal / 1_000_000.0).removeSuffix(".0")
                "${sign}${v}tr"
            }
            absVal >= 1_000L -> {
                val k = (absVal / 1_000.0).roundToLong()
                "${sign}${k}k"
            }
            else -> "$sign$absVal đ"
        }
    }

    fun todayIso(): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun formatDateTime(millis: Long): String {
        if (millis <= 0L) return ""
        return SimpleDateFormat("HH:mm · dd/MM", Locale("vi", "VN")).format(Date(millis))
    }

    fun computeEqualSplits(totalAmount: Long, participants: List<GroupMember>): List<ExpenseSplit> {
        if (participants.isEmpty() || totalAmount <= 0L) return emptyList()
        val count = participants.size
        val baseAmount = floor(totalAmount.toDouble() / count).toLong()
        var remainder = totalAmount - baseAmount * count
        val basePct = floor((10000.0 / count)) / 100.0
        var pctRemainder = ((100.0 - basePct * count) * 100.0).roundToLong() / 100.0

        return participants.mapIndexed { idx, member ->
            val extra = if (remainder > 0L) {
                remainder -= 1L
                1L
            } else 0L

            val pct = if (idx == 0) {
                ((basePct + pctRemainder) * 100.0).roundToLong() / 100.0
            } else {
                basePct
            }
            pctRemainder = if (idx == 0) 0.0 else pctRemainder

            ExpenseSplit(
                memberId = member.id,
                memberName = member.name,
                amount = baseAmount + extra,
                percentage = pct
            )
        }
    }

    fun computePercentageSplits(
        totalAmount: Long,
        entries: List<Pair<GroupMember, Double>>
    ): List<ExpenseSplit> {
        val valid = entries.filter { it.second > 0.0 }
        if (valid.isEmpty() || totalAmount <= 0L) return emptyList()

        val raw = valid.map { (member, pct) ->
            val exact = (totalAmount * pct) / 100.0
            val floored = floor(exact).toLong()
            Triple(member, pct, Pair(floored, exact - floored))
        }

        val sumFloored = raw.sumOf { it.third.first }
        var remainder = totalAmount - sumFloored

        val indicesByFraction = raw.indices.sortedByDescending { raw[it].third.second }
        val bonuses = LongArray(raw.size)
        for (i in indicesByFraction) {
            if (remainder > 0L) {
                bonuses[i] += 1L
                remainder -= 1L
            } else if (remainder < 0L && raw[i].third.first > 0L) {
                bonuses[i] -= 1L
                remainder += 1L
            }
        }

        return raw.mapIndexed { idx, (member, pct, pair) ->
            ExpenseSplit(
                memberId = member.id,
                memberName = member.name,
                amount = maxOf(0L, pair.first + bonuses[idx]),
                percentage = (pct * 100.0).roundToLong() / 100.0
            )
        }
    }

    /**
     * Exact port of ChiaNhanh splitting math:
     * Only active group members participate in balances (removed members are automatically excluded).
     */
    fun calculateMemberBalances(
        members: List<GroupMember>,
        expenses: List<Expense>,
        settlements: List<Settlement>
    ): List<MemberBalance> {
        val activeIds = members.map { it.id }.toSet()
        val paidMap = mutableMapOf<String, Long>()
        val owedMap = mutableMapOf<String, Long>()
        val settledOutMap = mutableMapOf<String, Long>()
        val settledInMap = mutableMapOf<String, Long>()

        for (m in members) {
            paidMap[m.id] = 0L
            owedMap[m.id] = 0L
            settledOutMap[m.id] = 0L
            settledInMap[m.id] = 0L
        }

        for (exp in expenses) {
            val activeSplits = exp.splits.filter { activeIds.contains(it.memberId) }
            if (activeSplits.isEmpty()) continue

            val splitSum = activeSplits.sumOf { it.amount }
            if (activeIds.contains(exp.paidByMemberId)) {
                paidMap[exp.paidByMemberId] = (paidMap[exp.paidByMemberId] ?: 0L) + splitSum
            }
            for (s in activeSplits) {
                owedMap[s.memberId] = (owedMap[s.memberId] ?: 0L) + s.amount
            }
        }

        for (st in settlements) {
            if (activeIds.contains(st.fromMemberId) && activeIds.contains(st.toMemberId)) {
                settledOutMap[st.fromMemberId] = (settledOutMap[st.fromMemberId] ?: 0L) + st.amount
                settledInMap[st.toMemberId] = (settledInMap[st.toMemberId] ?: 0L) + st.amount
            }
        }

        return members.map { m ->
            val paid = paidMap[m.id] ?: 0L
            val owed = owedMap[m.id] ?: 0L
            val sOut = settledOutMap[m.id] ?: 0L
            val sIn = settledInMap[m.id] ?: 0L
            val net = (paid - owed) + (sOut - sIn)
            MemberBalance(
                memberId = m.id,
                memberName = m.name,
                totalPaid = paid,
                totalOwed = owed,
                settledOut = sOut,
                settledIn = sIn,
                netBalance = net
            )
        }.sortedByDescending { it.netBalance }
    }

    fun simplifyDebts(balances: List<MemberBalance>): List<DebtTransfer> {
        data class Node(val id: String, val name: String, var amount: Long)

        val creditors = balances
            .filter { it.netBalance > 1L }
            .map { Node(it.memberId, it.memberName, it.netBalance) }
            .sortedByDescending { it.amount }
            .toMutableList()

        val debtors = balances
            .filter { it.netBalance < -1L }
            .map { Node(it.memberId, it.memberName, abs(it.netBalance)) }
            .sortedByDescending { it.amount }
            .toMutableList()

        val transfers = mutableListOf<DebtTransfer>()
        var i = 0
        var j = 0

        while (i < debtors.size && j < creditors.size) {
            val d = debtors[i]
            val c = creditors[j]
            val amt = min(d.amount, c.amount)
            if (amt > 0L) {
                transfers.add(
                    DebtTransfer(
                        fromMemberId = d.id,
                        fromMemberName = d.name,
                        toMemberId = c.id,
                        toMemberName = c.name,
                        amount = amt
                    )
                )
            }
            d.amount -= amt
            c.amount -= amt
            if (d.amount <= 1L) i++
            if (c.amount <= 1L) j++
        }

        return transfers
    }
}
