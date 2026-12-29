package app.chianhanh.android.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import app.chianhanh.android.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.roundToLong

data class ScannedBillItem(
    val id: String,
    val name: String,
    val quantity: Int,
    val totalPrice: Long
)

data class ScannedBillResult(
    val merchant: String,
    val date: String,
    val category: String,
    val items: List<ScannedBillItem>,
    val subtotal: Long,
    val taxAmount: Long,
    val serviceCharge: Long,
    val discountAmount: Long,
    val grandTotal: Long
)

data class ParsedNaturalInput(
    val intent: String, // "group_expense" | "personal_debt"
    val title: String,
    val amount: Long,
    val category: String,
    val paidByName: String,
    val participantNames: List<String>,
    val excludedNames: List<String>,
    val personName: String,
    val direction: String, // "they_owe_me" | "i_owe_them"
    val entryType: String, // "add" | "subtract"
    val dueDate: String,
    val note: String
)

object AiSmartClient {

    private fun apiBase(): String = BuildConfig.APP_URL.trimEnd('/')

    suspend fun encodeUriToCompressedBase64(context: Context, uri: Uri): Pair<String, String> =
        withContext(Dispatchers.IO) {
            val resolver = context.contentResolver
            val original = resolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream)
            } ?: throw IllegalStateException("Không đọc được ảnh hóa đơn.")

            val maxDim = 1400
            val w = original.width
            val h = original.height
            val scale = minOf(1f, maxDim.toFloat() / maxOf(w, h).coerceAtLeast(1))
            val scaled = if (scale < 0.99f) {
                Bitmap.createScaledBitmap(
                    original,
                    (w * scale).toInt().coerceAtLeast(1),
                    (h * scale).toInt().coerceAtLeast(1),
                    true
                )
            } else {
                original
            }

            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 82, out)
            if (scaled !== original) scaled.recycle()
            original.recycle()

            val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            b64 to "image/jpeg"
        }

    suspend fun scanBill(imageBase64: String, mimeType: String = "image/jpeg"): ScannedBillResult =
        withContext(Dispatchers.IO) {
            val payload = JSONObject().apply {
                put("imageBase64", imageBase64)
                put("mimeType", mimeType)
            }
            val json = postJson("${apiBase()}/api/ai/scan-bill", payload)
            val merchant = json.optString("merchantName")
                .ifBlank { json.optString("merchant") }
                .ifBlank { "Hóa đơn quét AI" }
            val date = json.optString("expenseDate")
                .ifBlank { json.optString("date") }
                .ifBlank { SplittingEngine.todayIso() }
            val arr = json.optJSONArray("items") ?: JSONArray()
            val parsedItems = buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val name = obj.optString("name").trim()
                    val price = obj.optLong("totalPrice", 0L)
                    if (name.isNotEmpty() && price > 0L) {
                        add(
                            ScannedBillItem(
                                id = obj.optString("id").ifBlank { "item_${i + 1}" },
                                name = name,
                                quantity = obj.optInt("quantity", 1).coerceAtLeast(1),
                                totalPrice = price
                            )
                        )
                    }
                }
            }
            val rawGrandTotal = json.optLong("grandTotal", 0L)
            val items = if (parsedItems.isEmpty() && rawGrandTotal > 0L) {
                listOf(
                    ScannedBillItem(
                        id = "item_total",
                        name = merchant,
                        quantity = 1,
                        totalPrice = rawGrandTotal
                    )
                )
            } else {
                parsedItems
            }
            ScannedBillResult(
                merchant = merchant,
                date = date,
                category = json.optString("category").ifBlank { "an_uong" },
                items = items,
                subtotal = json.optLong("subtotal", items.sumOf { it.totalPrice }),
                taxAmount = json.optLong("taxAmount", 0L),
                serviceCharge = json.optLong("serviceCharge", 0L),
                discountAmount = json.optLong("discountAmount", 0L),
                grandTotal = if (rawGrandTotal > 0L) rawGrandTotal else items.sumOf { it.totalPrice }
            )
        }

    suspend fun parseNaturalInput(
        text: String,
        mode: String,
        memberNames: List<String>,
        currentUserName: String
    ): ParsedNaturalInput = withContext(Dispatchers.IO) {
        val today = SplittingEngine.todayIso()
        try {
            val payload = JSONObject().apply {
                put("text", text)
                put("mode", mode)
                put("memberNames", JSONArray(memberNames))
                put("currentUserName", currentUserName)
                put("today", today)
                put("todayIso", today)
            }
            val json = postJson("${apiBase()}/api/ai/parse-input", payload)
            val direction = json.optString("debtDirection")
                .ifBlank { json.optString("direction") }
                .ifBlank { "they_owe_me" }
            val entryType = json.optString("debtEntryType")
                .ifBlank { json.optString("entryType") }
                .ifBlank { "add" }
            val remote = ParsedNaturalInput(
                intent = json.optString("intent").ifBlank {
                    if (mode == "personal") "personal_debt" else "group_expense"
                },
                title = json.optString("title"),
                amount = json.optLong("amount", 0L),
                category = json.optString("category").ifBlank { "an_uong" },
                paidByName = json.optString("paidByName"),
                participantNames = json.optJSONArray("participantNames").toStringList(),
                excludedNames = json.optJSONArray("excludedNames").toStringList(),
                personName = json.optString("personName"),
                direction = direction,
                entryType = entryType,
                dueDate = json.optString("dueDate"),
                note = json.optString("note")
            )
            if (remote.amount > 0L) return@withContext remote
        } catch (_: Throwable) {
            // Fall through to offline Vietnamese NLP parser below
        }

        val fallback = parseNaturalInputLocalFallback(text, mode, memberNames, currentUserName)
        if (fallback.amount <= 0L) {
            throw IllegalStateException("Chưa nhận diện được số tiền. Hãy nói rõ hơn, VD: \"Ăn lẩu 400k mình trả\".")
        }
        fallback
    }

    private fun stripDiacritics(input: String): String {
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
        return normalized
            .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
            .lowercase(Locale.US)
    }

    private fun parseVietnameseAmount(text: String): Long {
        val lower = stripDiacritics(text)

        Regex("(\\d+)\\s*(?:tr|trieu|cu)\\s*(\\d{1,2})\\b").find(lower)?.let { m ->
            val whole = m.groupValues[1].toLongOrNull() ?: 0L
            val fracStr = m.groupValues[2]
            val frac = if (fracStr.length == 1) {
                (fracStr.toLongOrNull() ?: 0L) * 100_000L
            } else {
                (fracStr.toLongOrNull() ?: 0L) * 10_000L
            }
            return whole * 1_000_000L + frac
        }

        Regex("(\\d+(?:[.,]\\d+)?)\\s*(?:tr|trieu|cu)\\b").find(lower)?.let { m ->
            val value = m.groupValues[1].replace(',', '.').toDoubleOrNull()
            if (value != null && value > 0) return (value * 1_000_000.0).roundToLong()
        }

        Regex("(\\d+(?:[.,]\\d+)?)\\s*xi\\b").find(lower)?.let { m ->
            val value = m.groupValues[1].replace(',', '.').toDoubleOrNull()
            if (value != null && value > 0) return (value * 100_000.0).roundToLong()
        }

        Regex("(\\d+)\\s*k\\s*(\\d)\\b").find(lower)?.let { m ->
            val whole = m.groupValues[1].toLongOrNull() ?: 0L
            val tenth = m.groupValues[2].toLongOrNull() ?: 0L
            return whole * 1_000L + tenth * 100L
        }

        Regex("(\\d+(?:[.,]\\d+)?)\\s*(?:k|nghin|ngan)\\b").find(lower)?.let { m ->
            val value = m.groupValues[1].replace(',', '.').toDoubleOrNull()
            if (value != null && value > 0) return (value * 1_000.0).roundToLong()
        }

        // Formatted VND such as "4.000", "1.250.000", "4,000đ"
        Regex("\\b(\\d{1,3}(?:[.,]\\d{3})+)\\s*(?:d|vnd|dong)?\\b").find(lower)?.let { m ->
            val value = m.groupValues[1].replace(".", "").replace(",", "").toLongOrNull()
            if (value != null && value > 0L) return value
        }

        Regex("\\b(\\d+)\\s*(?:d|vnd|dong)\\b").find(lower)?.let { m ->
            val value = m.groupValues[1].toLongOrNull()
            if (value != null && value > 0L) return value
        }

        Regex("\\b(\\d{4,})\\b").find(lower)?.let { m ->
            val value = m.groupValues[1].toLongOrNull()
            if (value != null && value > 0L) return value
        }

        return 0L
    }

    private fun parseRelativeDueDate(text: String): String {
        val lower = stripDiacritics(text)
        val cal = Calendar.getInstance()
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)

        if (Regex("\\b(ngay mai|mai tra|hen mai)\\b").containsMatchIn(lower)) {
            cal.add(Calendar.DAY_OF_YEAR, 1)
            return fmt.format(cal.time)
        }
        if (Regex("\\b(ngay kia|mot)\\b").containsMatchIn(lower)) {
            cal.add(Calendar.DAY_OF_YEAR, 2)
            return fmt.format(cal.time)
        }
        if (Regex("\\btuan sau\\b").containsMatchIn(lower)) {
            cal.add(Calendar.DAY_OF_YEAR, 7)
            return fmt.format(cal.time)
        }
        Regex("\\bthu\\s*([2-7])\\b").find(lower)?.let { m ->
            val thu = m.groupValues[1].toIntOrNull() ?: return@let
            val targetCalDow = thu // Calendar.MONDAY == 2 .. Calendar.SATURDAY == 7
            var diff = (targetCalDow - cal.get(Calendar.DAY_OF_WEEK) + 7) % 7
            if (diff == 0) diff = 7
            cal.add(Calendar.DAY_OF_YEAR, diff)
            return fmt.format(cal.time)
        }
        if (Regex("\\b(chu nhat|cn|cuoi tuan)\\b").containsMatchIn(lower)) {
            var diff = (Calendar.SUNDAY - cal.get(Calendar.DAY_OF_WEEK) + 7) % 7
            if (diff == 0) diff = 7
            cal.add(Calendar.DAY_OF_YEAR, diff)
            return fmt.format(cal.time)
        }
        return ""
    }

    private fun inferCategory(text: String): String {
        val lower = stripDiacritics(text)
        return when {
            Regex("(lau|nuong|com|pho|bun|cafe|ca phe|tra sua|bia|nhau|an |uong|banh|pizza|ga ran|sushi)").containsMatchIn(lower) -> "an_uong"
            Regex("(grab|taxi|xe |xang|ve may bay|ve tau|gui xe|di chuyen|bus|xanh sm)").containsMatchIn(lower) -> "di_chuyen"
            Regex("(khach san|hotel|homestay|phong|nha nghi|resort|villa|airbnb|tien nha)").containsMatchIn(lower) -> "luu_tru"
            Regex("(karaoke|xem phim|ve xem|game|bida|bowling|du lich|vui choi|bar|pub)").containsMatchIn(lower) -> "vui_choi"
            Regex("(sieu thi|mua |tap hoa|ao |quan |giay|do dung|shopee|lazada|bach hoa)").containsMatchIn(lower) -> "mua_sam"
            else -> "an_uong"
        }
    }

    private fun parseNaturalInputLocalFallback(
        rawText: String,
        mode: String,
        memberNames: List<String>,
        currentUserName: String
    ): ParsedNaturalInput {
        val text = rawText.trim()
        val lower = stripDiacritics(text)
        val amount = parseVietnameseAmount(text)

        val excludedNames = mutableListOf<String>()
        val exclMatch = Regex("\\b(tru|khong tinh|bo qua)\\b").find(lower)
        val exclPart = if (exclMatch != null) lower.substring(exclMatch.range.first) else ""
        if (exclPart.isNotEmpty()) {
            memberNames.forEach { name ->
                val norm = stripDiacritics(name)
                val shortName = norm.split(Regex("\\s+")).lastOrNull().orEmpty()
                if (exclPart.contains(norm) || (shortName.length >= 2 && exclPart.contains(shortName))) {
                    excludedNames.add(name)
                }
            }
        }

        var paidByName = ""
        if (Regex("\\b(minh|toi|em|anh|tao)\\s*(tra|thanh toan|chi|ung|dong)\\b").containsMatchIn(lower)) {
            paidByName = currentUserName.ifBlank { memberNames.firstOrNull().orEmpty() }
        } else {
            for (name in memberNames) {
                if (name in excludedNames) continue
                val norm = stripDiacritics(name)
                val shortName = norm.split(Regex("\\s+")).lastOrNull().orEmpty()
                val pattern = "(?:${Regex.escape(norm)}|${Regex.escape(shortName)})\\s*(?:tra|thanh toan|chi|ung|dong)"
                if (Regex(pattern).containsMatchIn(lower)) {
                    paidByName = name
                    break
                }
            }
        }

        val direction = if (Regex("\\b(minh|toi)\\s*(vay|muon|no)\\b").containsMatchIn(lower)) {
            "i_owe_them"
        } else {
            "they_owe_me"
        }
        val entryType = if (Regex("\\b(da tra|vua tra|tra bot|thanh toan|chuyen tra)\\b").containsMatchIn(lower)) {
            "subtract"
        } else {
            "add"
        }

        var personName = ""
        if (mode == "personal") {
            val candidate = text
                .replace(Regex("^(cho\\s+)?", RegexOption.IGNORE_CASE), "")
                .split(Regex("\\s+(?:vay|mượn|muon|nợ|no|trả|tra|đã|da|vừa|vua)\\b", RegexOption.IGNORE_CASE))
                .firstOrNull()
                ?.trim()
                .orEmpty()
            if (candidate.isNotBlank() &&
                !Regex("^(mình|minh|tôi|toi|em|anh)$", RegexOption.IGNORE_CASE).matches(candidate) &&
                candidate.length <= 40
            ) {
                personName = candidate
            }
        }

        var title = text
            .replace(Regex("\\b\\d{1,3}(?:[.,]\\d{3})+\\s*(?:đ|d|vnd|đồng|dong)?\\b", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\b\\d+(?:[.,]\\d+)?\\s*(?:k|tr|triệu|trieu|nghìn|nghin|ngàn|ngan|xị|xi|củ|cu|đ|vnd)\\b", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\b(mình|tôi|minh|toi)\\s*(trả|tra|chi|ứng|ung|thanh toán|thanh toan)\\b", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\b(trừ|tru|không tính|khong tinh)\\s+.+$", RegexOption.IGNORE_CASE), "")
            .replace(Regex("[,.;\\-–]+"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
        if (title.length < 2) {
            title = if (mode == "personal") text.take(80) else "Khoản chi nhanh"
        }

        return ParsedNaturalInput(
            intent = if (mode == "personal") "personal_debt" else "group_expense",
            title = title.take(120),
            amount = amount,
            category = inferCategory(text),
            paidByName = paidByName,
            participantNames = emptyList(),
            excludedNames = excludedNames,
            personName = personName,
            direction = direction,
            entryType = entryType,
            dueDate = parseRelativeDueDate(text),
            note = if (mode == "personal") text.take(200) else ""
        )
    }

    private fun JSONArray?.toStringList(): List<String> {
        if (this == null) return emptyList()
        return buildList {
            for (i in 0 until length()) {
                val v = optString(i).trim()
                if (v.isNotEmpty()) add(v)
            }
        }
    }

    private fun postJson(urlStr: String, body: JSONObject): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 45_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            setRequestProperty("Accept", "application/json")
        }
        try {
            conn.outputStream.use { os ->
                os.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val parsed = try {
                JSONObject(text)
            } catch (_: Throwable) {
                null
            }
            if (code !in 200..299) {
                val rawErr = parsed?.opt("error")
                val errMsg = if (rawErr is String) rawErr.trim() else ""
                val friendly = when {
                    errMsg.isNotBlank() -> errMsg
                    code == 404 -> "Máy chủ web chưa cập nhật API quét AI. Hãy deploy bản web mới nhất lên Vercel."
                    code == 503 -> "Máy chủ chưa cấu hình GEMINI_API_KEY cho tính năng AI."
                    else -> "Dịch vụ AI tạm gián đoạn (HTTP $code). Vui lòng thử lại."
                }
                throw IllegalStateException(friendly)
            }
            return parsed ?: throw IllegalStateException("Phản hồi AI không hợp lệ.")
        } catch (e: IllegalStateException) {
            throw e
        } catch (_: Throwable) {
            throw IllegalStateException("Không kết nối được máy chủ AI. Vui lòng kiểm tra mạng.")
        } finally {
            conn.disconnect()
        }
    }
}
