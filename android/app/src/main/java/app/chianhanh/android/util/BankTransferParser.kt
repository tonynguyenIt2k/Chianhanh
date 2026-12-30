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

    private val debitKeywordAmountRegex = Regex(
        """(?:da chuyen|đã chuyển|chuyen di|chuyển đi|chuyen khoan thanh cong|chuyển khoản thành công|chuyen khoan|chuyển khoản|gui tien|gửi tiền|tru tien|trừ tiền|bi tru|bị trừ|giao dich tru|giao dịch trừ|thanh toan|thanh toán|debit)[^0-9+\-]{0,28}-?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,12})\s*(?:vnd|vnđ|đ|d\b)?""",
        RegexOption.IGNORE_CASE
    )

    private val anyAmountRegex = Regex(
        """([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,12})\s*(?:vnd|vnđ|đ)\b""",
        RegexOption.IGNORE_CASE
    )

    private val debitKeywords = listOf(
        "thanh toan", "rut tien", "chuyen di", "chuyen khoan thanh cong", "chuyen khoan",
        "chi tieu", "tru tien", "bi tru", "da chuyen", "gui tien", "mua hang", "giao dich tru", "debit"
    )

    private val outgoingTransferKeywords = listOf(
        "chuyen di", "chuyen khoan", "da chuyen", "gui tien", "tra no", "chianhanh",
        "chuyen tien", "ck ", "toi ", "den tk", "cho tk", "nguoi nhan"
    )

    private val outgoingNoiseKeywords = listOf(
        "rut tien", "atm", "phi thuong nien", "phi duy tri", "nap the",
        "tien dien", "tien nuoc", "cuoc dien thoai", "phi sms", "phi quan ly"
    )

    data class ParsedBankTransfer(
        val amount: Long,
        val direction: String // "they_owe_me" (incoming credit) or "i_owe_them" (outgoing debit)
    )

    /**
     * Parses incoming credit amount (in VND) from a Vietnamese banking notification.
     * Kept for callers expecting incoming credits only.
     */
    fun parseIncomingCreditAmount(title: String, body: String): Long? {
        val parsed = parseTransfer(title, body) ?: return null
        return if (parsed.direction == "they_owe_me") parsed.amount else null
    }

    /**
     * Parses either an incoming credit ("they_owe_me") or outgoing debit ("i_owe_them")
     * transfer notification from supported Vietnamese banking & e-wallet apps.
     */
    fun parseTransfer(title: String, body: String): ParsedBankTransfer? {
        val combined = "$title $body".trim()
        if (combined.length < 6) return null

        val cleanLower = VietQrGenerator.stripVietnameseAccents(combined).lowercase(Locale.US)
        if (cleanLower.contains("ma otp") || cleanLower.contains("otp") || cleanLower.contains("xac thuc")) {
            return null
        }

        // First priority: explicit "+200.000" -> incoming credit
        val plusMatch = plusAmountRegex.find(combined)
        if (plusMatch != null) {
            val amount = parseDigits(plusMatch.groupValues[1])
            if (amount in 1_000L..500_000_000L) {
                return ParsedBankTransfer(amount = amount, direction = "they_owe_me")
            }
        }

        // Second priority: explicit "-38.000" -> outgoing debit
        val minusMatch = negativeAmountRegex.find(combined)
        if (minusMatch != null) {
            val amount = parseDigits(minusMatch.groupValues[1])
            if (amount in 1_000L..500_000_000L) {
                return ParsedBankTransfer(amount = amount, direction = "i_owe_them")
            }
        }

        // Third priority: explicit outgoing/debit keyword phrasing
        if (debitKeywords.any { cleanLower.contains(it) }) {
            val debitMatch = debitKeywordAmountRegex.find(combined) ?: anyAmountRegex.find(combined)
            if (debitMatch != null) {
                val amount = parseDigits(debitMatch.groupValues[1])
                if (amount in 1_000L..500_000_000L) {
                    return ParsedBankTransfer(amount = amount, direction = "i_owe_them")
                }
            }
            return null
        }

        // Fourth priority: incoming credit keyword phrasing
        val kwMatch = creditKeywordAmountRegex.find(combined)
        if (kwMatch != null) {
            val amount = parseDigits(kwMatch.groupValues[1])
            if (amount in 1_000L..500_000_000L) {
                return ParsedBankTransfer(amount = amount, direction = "they_owe_me")
            }
        }

        return null
    }

    private fun parseDigits(raw: String): Long {
        val digits = raw.filter(Char::isDigit)
        return digits.toLongOrNull() ?: 0L
    }

    /**
     * Matches a bank transfer notification against the user's open personal debts of the same direction.
     * Incoming credits match "they_owe_me"; outgoing debits match "i_owe_them".
     */
    fun matchDebt(
        amount: Long,
        rawText: String,
        openDebts: List<CachedOpenDebt>,
        direction: String = "they_owe_me"
    ): CachedOpenDebt? {
        val candidates = openDebts.filter { it.direction == direction && it.currentBalance > 0L }
        if (amount <= 0L || candidates.isEmpty()) return null

        val normalizedText = VietQrGenerator.stripVietnameseAccents(rawText).lowercase(Locale.US)
        val hasChiaNhanhTag = normalizedText.contains("chianhanh") || normalizedText.contains("tra no")
        val hasTransferKeyword = outgoingTransferKeywords.any { normalizedText.contains(it) }
        val isLikelyRetailNoise = outgoingNoiseKeywords.any { normalizedText.contains(it) }

        var bestDebt: CachedOpenDebt? = null
        var bestScore = 0

        for (debt in candidates) {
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

            if (direction == "i_owe_them") {
                if (isLikelyRetailNoise && !hasChiaNhanhTag && !fullNameHit) {
                    score = 0
                } else {
                    val strongOutgoingMatch = fullNameHit ||
                        (hasChiaNhanhTag && tokenHits > 0) ||
                        (exactAmount && (tokenHits > 0 || hasChiaNhanhTag || hasTransferKeyword)) ||
                        (closeAmount && (tokenHits > 0 || hasChiaNhanhTag))
                    if (!strongOutgoingMatch) {
                        score = 0
                    } else if (!exactAmount && !closeAmount) {
                        val validPartial = partialAmount && (fullNameHit || (hasChiaNhanhTag && tokenHits > 0))
                        if (!validPartial) score = 0
                    }
                }
            } else {
                // Partial incoming payment only matches when debtor's name or CHIANHANH tag + token is present
                if (!exactAmount && !closeAmount) {
                    val validPartial = partialAmount && (fullNameHit || (hasChiaNhanhTag && tokenHits > 0))
                    if (!validPartial) score = 0
                }
            }

            if (score > bestScore) {
                bestScore = score
                bestDebt = debt
            }
        }

        return if (bestScore >= 55) bestDebt else null
    }
}
