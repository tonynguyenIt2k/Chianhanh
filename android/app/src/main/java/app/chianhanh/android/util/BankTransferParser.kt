package app.chianhanh.android.util

import java.util.Locale
import kotlin.math.abs

object BankTransferParser {

    val BANK_PACKAGES: Map<String, String> = mapOf(
        "com.VCB" to "Vietcombank",
        "vn.com.techcombank.bb.app" to "Techcombank",
        "com.mbmobile" to "MB Bank",
        "com.tpb.mb.gprsandroid" to "TPBank",
        "com.vnpay.bidv" to "BIDV",
        "com.vietinbank.ipay" to "VietinBank",
        "mobile.acb.com.vn" to "ACB",
        "com.acb.acbb.prod" to "ACB",
        "com.vnpay.vpbankonline" to "VPBank",
        "com.vib.myvib2" to "VIB",
        "vn.com.ocb.awe" to "OCB",
        "com.sacombank.ewallet" to "Sacombank",
        "vn.com.msb.smartBanking" to "MSB",
        "com.vnpay.hdbank" to "HDBank",
        "vn.shb.saha.mbanking" to "SHB",
        "vn.com.seabank.mb1" to "SeABank",
        "com.vnpay.Agribank3g" to "Agribank",
        "vn.cimbbank.octo" to "CIMB",
        "xyz.be.cake" to "CAKE",
        "io.lifestyle.plus" to "Timo",
        "vn.com.lpb.lienviet24h" to "LPBank",
        "com.vnpay.EximBankOmni" to "Eximbank",
        "ops.namabank.com.vn" to "Nam A Bank",
        "com.shinhan.global.vn.bank" to "Shinhan",
        "com.mservice.momotransfer" to "MoMo",
        "vn.com.vng.zalopay" to "ZaloPay"
    )

    fun isSupportedBankPackage(packageName: String): Boolean =
        BANK_PACKAGES.containsKey(packageName)

    fun bankDisplayName(packageName: String): String =
        BANK_PACKAGES[packageName] ?: "Ngân hàng"

    private val plusAmountRegex = Regex(
        """\+\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,12})\s*(?:vnd|vnđ|đ|d\b)?""",
        RegexOption.IGNORE_CASE
    )

    private val creditKeywordAmountRegex = Regex(
        """(?:nhận được|nhan duoc|được cộng|duoc cong|cộng|cong|biến động|bien dong|chuyển đến|chuyen den|tiền vào|tien vao)[^0-9+\-]{0,18}\+?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,12})\s*(?:vnd|vnđ|đ|d\b)?""",
        RegexOption.IGNORE_CASE
    )

    private val negativeAmountRegex = Regex(
        """-\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,12})\s*(?:vnd|vnđ|đ|d\b)?""",
        RegexOption.IGNORE_CASE
    )

    private val debitKeywords = listOf(
        "thanh toan", "rut tien", "chuyen di", "chuyen khoan thanh cong", "chi tieu",
        "tru tien", "da chuyen", "gui tien", "mua hang", "giao dich tru", "debit"
    )

    /**
     * Parses incoming credit amount (in VND) from a Vietnamese banking notification.
     * Returns null if this looks like an outgoing debit, OTP, promo, or balance-only message.
     */
    fun parseIncomingCreditAmount(title: String, body: String): Long? {
        val combined = "$title $body".trim()
        if (combined.length < 6) return null

        val cleanLower = VietQrGenerator.stripVietnameseAccents(combined).lowercase(Locale.US)
        if (cleanLower.contains("ma otp") || cleanLower.contains("otp") || cleanLower.contains("xac thuc")) {
            return null
        }

        // First priority: explicit "+200.000" or "+200,000 VND"
        val plusMatch = plusAmountRegex.find(combined)
        if (plusMatch != null) {
            val amount = parseDigits(plusMatch.groupValues[1])
            if (amount in 1_000L..500_000_000L) return amount
        }

        // Reject explicit debits ("-150.000" or outgoing keywords without "+")
        if (negativeAmountRegex.containsMatchIn(combined)) return null
        if (debitKeywords.any { cleanLower.contains(it) }) return null

        val kwMatch = creditKeywordAmountRegex.find(combined)
        if (kwMatch != null) {
            val amount = parseDigits(kwMatch.groupValues[1])
            if (amount in 1_000L..500_000_000L) return amount
        }

        return null
    }

    private fun parseDigits(raw: String): Long {
        val digits = raw.filter(Char::isDigit)
        return digits.toLongOrNull() ?: 0L
    }

    /**
     * Matches an incoming credit notification against the user's open "they_owe_me" personal debts.
     * Uses scoring across exact/close amount, "CHIANHANH" memo tag, and debtor name tokens.
     */
    fun matchDebt(
        amount: Long,
        rawText: String,
        openDebts: List<CachedOpenDebt>
    ): CachedOpenDebt? {
        if (amount <= 0L || openDebts.isEmpty()) return null
        val normalizedText = VietQrGenerator.stripVietnameseAccents(rawText).lowercase(Locale.US)
        val hasChiaNhanhTag = normalizedText.contains("chianhanh") || normalizedText.contains("tra no")

        var bestDebt: CachedOpenDebt? = null
        var bestScore = 0

        for (debt in openDebts) {
            var score = 0
            val diff = abs(debt.currentBalance - amount)
            val exactAmount = diff == 0L
            val closeAmount = diff <= 2_000L
            val partialAmount = amount < debt.currentBalance && amount >= 5_000L

            if (exactAmount) score += 60
            else if (closeAmount) score += 45

            val nameNorm = VietQrGenerator.stripVietnameseAccents(debt.personName).lowercase(Locale.US).trim()
            val nameTokens = nameNorm.split(Regex("\\s+")).filter { it.length >= 2 }
            val fullNameHit = nameNorm.length >= 2 && normalizedText.contains(nameNorm)
            val tokenHits = nameTokens.count { token -> normalizedText.contains(token) }

            if (fullNameHit) {
                score += 45
            } else if (tokenHits > 0) {
                score += minOf(30, tokenHits * 15)
            }

            if (hasChiaNhanhTag) {
                score += 20
            }

            // Partial payment only matches when debtor's name or CHIANHANH tag + token is present
            if (!exactAmount && !closeAmount) {
                val validPartial = partialAmount && (fullNameHit || (hasChiaNhanhTag && tokenHits > 0))
                if (!validPartial) score = 0
            }

            if (score > bestScore) {
                bestScore = score
                bestDebt = debt
            }
        }

        return if (bestScore >= 55) bestDebt else null
    }
}
