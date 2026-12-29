package app.chianhanh.android.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import app.chianhanh.android.BuildConfig
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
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
import kotlin.math.abs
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
    val grandTotal: Long,
    val source: String = "ai", // "ai" | "ocr"
    val notice: String = ""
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

data class AssistantGroupSummary(
    val id: String,
    val name: String,
    val memberCount: Int = 0,
    val totalExpenses: Long = 0L
)

data class AssistantTransferSummary(
    val fromName: String,
    val toName: String,
    val amount: Long
)

data class AssistantActiveGroupSnapshot(
    val id: String,
    val name: String,
    val totalExpenses: Long,
    val expenseCount: Int,
    val memberNames: List<String>,
    val transfers: List<AssistantTransferSummary> = emptyList(),
    val categoryTotals: Map<String, Long> = emptyMap()
)

data class AssistantPersonalLedgerSummary(
    val id: String,
    val personName: String,
    val direction: String,
    val currentBalance: Long,
    val dueDate: String = ""
)

data class AssistantContextSnapshot(
    val currentScreen: String = "groups",
    val currentUserName: String = "",
    val activeGroup: AssistantActiveGroupSnapshot? = null,
    val groups: List<AssistantGroupSummary> = emptyList(),
    val personalLedgers: List<AssistantPersonalLedgerSummary> = emptyList()
)

data class UnifiedAssistantResponse(
    val mode: String, // "reply" | "group_expense" | "personal_debt" | "open_scanner" | "open_reminder"
    val reply: String,
    val targetGroupId: String = "",
    val targetLedgerId: String = "",
    val parsed: ParsedNaturalInput? = null
)

object AiSmartClient {

    private fun apiBase(): String = BuildConfig.APP_URL.trimEnd('/')

    private fun decodeUprightScaledBitmap(context: Context, uri: Uri, maxDim: Int = 1600): Bitmap {
        val resolver = context.contentResolver

        // Step 1: Read bounds only to prevent OOM on 12MP-50MP camera photos
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, boundsOpts)
        }
        val rawW = boundsOpts.outWidth.coerceAtLeast(1)
        val rawH = boundsOpts.outHeight.coerceAtLeast(1)
        var sampleSize = 1
        while (maxOf(rawW / sampleSize, rawH / sampleSize) > maxDim * 2) {
            sampleSize *= 2
        }

        // Step 2: Decode downsampled bitmap
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val decoded = resolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, decodeOpts)
        } ?: throw IllegalStateException("Không đọc được ảnh hóa đơn.")

        // Step 3: Read EXIF orientation so portrait camera photos are upright
        val rotationDegrees = try {
            resolver.openInputStream(uri)?.use { stream ->
                when (ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        } catch (_: Throwable) {
            0f
        }

        val w = decoded.width.coerceAtLeast(1)
        val h = decoded.height.coerceAtLeast(1)
        val scale = minOf(1f, maxDim.toFloat() / maxOf(w, h))

        if (rotationDegrees == 0f && scale >= 0.99f) {
            return decoded
        }

        val matrix = Matrix().apply {
            if (scale < 0.99f) postScale(scale, scale)
            if (rotationDegrees != 0f) postRotate(rotationDegrees)
        }
        val transformed = Bitmap.createBitmap(decoded, 0, 0, w, h, matrix, true)
        if (transformed !== decoded) decoded.recycle()
        return transformed
    }

    suspend fun encodeUriToCompressedBase64(context: Context, uri: Uri): Pair<String, String> =
        withContext(Dispatchers.IO) {
            val bitmap = decodeUprightScaledBitmap(context, uri, 1400)
            try {
                val out = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 84, out)
                Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP) to "image/jpeg"
            } finally {
                bitmap.recycle()
            }
        }

    /**
     * Scans a receipt photo with server Gemini AI first, and automatically falls back
     * to Google ML Kit on-device OCR if the server AI endpoint is unavailable (e.g. 503
     * before GEMINI_API_KEY is configured on Vercel, or when offline).
     */
    suspend fun scanBillWithFallback(context: Context, uri: Uri): ScannedBillResult =
        withContext(Dispatchers.IO) {
            val bitmap = decodeUprightScaledBitmap(context, uri, 1600)
            try {
                val out = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 84, out)
                val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)

                var serverErr: String? = null
                try {
                    val aiResult = scanBill(b64, "image/jpeg")
                    if (aiResult.items.isNotEmpty() || aiResult.grandTotal > 0L) {
                        return@withContext aiResult
                    }
                    serverErr = "AI chưa thấy món nào rõ trên ảnh."
                } catch (e: Throwable) {
                    serverErr = e.message
                }

                // Automatic fallback: Google ML Kit on-device OCR on the upright receipt bitmap
                val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                val visionText = try {
                    recognizer.process(InputImage.fromBitmap(bitmap, 0)).await()
                } finally {
                    recognizer.close()
                }

                val ocrResult = parseReceiptFromMlKitText(visionText, serverErr)
                if (ocrResult != null && (ocrResult.items.isNotEmpty() || ocrResult.grandTotal > 0L)) {
                    return@withContext ocrResult
                }

                val hint = if (!serverErr.isNullOrBlank() && serverErr.contains("GEMINI_API_KEY", ignoreCase = true)) {
                    "Chưa đọc được chữ/giá trên ảnh bằng OCR trên máy (và máy chủ Vercel chưa cấu hình GEMINI_API_KEY). Hãy chụp thẳng, đủ sáng, rõ phần giá tiền hoặc thêm GEMINI_API_KEY trên Vercel."
                } else {
                    "Không nhận diện được món hoặc số tiền trên ảnh. Hãy chụp thẳng, đủ sáng và rõ phần tên món + giá tiền."
                }
                throw IllegalStateException(hint)
            } finally {
                bitmap.recycle()
            }
        }

    private data class OcrBoxLine(val text: String, val left: Int, val centerY: Int, val height: Int)

    private fun parseReceiptFromMlKitText(visionText: Text, serverReason: String?): ScannedBillResult? {
        val allLines = mutableListOf<OcrBoxLine>()
        for (block in visionText.textBlocks) {
            for (line in block.lines) {
                val t = line.text.trim()
                val box = line.boundingBox
                if (t.isNotEmpty() && box != null) {
                    allLines.add(OcrBoxLine(t, box.left, box.centerY(), box.height().coerceAtLeast(12)))
                }
            }
        }
        if (allLines.isEmpty()) return null

        // Cluster text boxes into horizontal receipt rows by visual Y center
        val sorted = allLines.sortedBy { it.centerY }
        val rows = mutableListOf<MutableList<OcrBoxLine>>()
        for (line in sorted) {
            val lastRow = rows.lastOrNull()
            if (lastRow != null) {
                val avgY = lastRow.map { it.centerY }.average()
                val avgH = lastRow.map { it.height }.average()
                val threshold = maxOf(14.0, avgH * 0.65)
                if (abs(line.centerY - avgY) <= threshold) {
                    lastRow.add(line)
                    continue
                }
            }
            rows.add(mutableListOf(line))
        }

        val rowTexts = rows.map { row ->
            row.sortedBy { it.left }.joinToString("  ") { it.text }.trim()
        }.filter { it.isNotBlank() }

        if (rowTexts.isEmpty()) return null

        val headerSkipRegex = Regex(
            "(hoa don|phieu thanh toan|phieu tinh tien|receipt|invoice|bill|mst|ma so thue|sdt|dien thoai|hotline|tel|dia chi|address|ngay|date|gio|time|ban |table|thu ngan|cashier|nhan vien|so hd)",
            RegexOption.IGNORE_CASE
        )
        var merchant = ""
        for (r in rowTexts.take(5)) {
            val norm = stripDiacritics(r)
            val hasDigitsMostly = r.count { it.isDigit() } > r.length / 2
            if (r.length in 3..60 && !hasDigitsMostly && !headerSkipRegex.containsMatchIn(norm)) {
                merchant = r
                break
            }
        }
        if (merchant.isBlank()) merchant = "Hóa đơn quét OCR"

        val items = mutableListOf<ScannedBillItem>()
        var taxAmount = 0L
        var serviceCharge = 0L
        var discountAmount = 0L
        var grandTotal = 0L
        var subtotal = 0L

        val totalKeywords = Regex("\\b(tong cong|tong thanh toan|tong tien|thanh toan|phai tra|can tra|tong|total|grand total)\\b")
        val subtotalKeywords = Regex("\\b(tam tinh|tien hang|cong tien hang|sub\\s*total)\\b")
        val vatKeywords = Regex("\\b(vat|thue|tax)\\b")
        val serviceKeywords = Regex("\\b(phi phuc vu|phuc vu|service|phu thu|tip)\\b")
        val discountKeywords = Regex("\\b(giam gia|chiet khau|khuyen mai|voucher|discount|uu dai)\\b")
        val ignoreRowKeywords = Regex(
            "\\b(tien khach dua|khach dua|khach tra|tien thua|tien thoi|tien mat|chuyen khoan|cash|change|momo|vnpay|zalopay|qr|so luong|don gia|thanh tien|ten mon|cam on|thank|hen gap lai|wifi|pass|mat khau|mst|sdt|hotline|tel)\\b"
        )

        var itemIdx = 0
        for (row in rowTexts) {
            val norm = stripDiacritics(row)
            val priceMatches = extractReceiptVndAmounts(row)
            if (priceMatches.isEmpty()) continue

            val rowAmount = priceMatches.last().first
            val firstPriceStart = priceMatches.first().second

            when {
                ignoreRowKeywords.containsMatchIn(norm) -> continue
                vatKeywords.containsMatchIn(norm) -> {
                    if (rowAmount > 0L) taxAmount = rowAmount
                }
                serviceKeywords.containsMatchIn(norm) -> {
                    if (rowAmount > 0L) serviceCharge = rowAmount
                }
                discountKeywords.containsMatchIn(norm) -> {
                    if (rowAmount > 0L) discountAmount = rowAmount
                }
                subtotalKeywords.containsMatchIn(norm) -> {
                    if (rowAmount > 0L) subtotal = rowAmount
                }
                totalKeywords.containsMatchIn(norm) -> {
                    if (rowAmount > grandTotal) grandTotal = rowAmount
                }
                else -> {
                    var namePart = row.substring(0, firstPriceStart.coerceIn(0, row.length)).trim()
                    var qty = 1
                    // Strip trailing quantity column if format is "Tra sua   2   35.000   70.000"
                    Regex("\\s+(\\d{1,2})\\s*$").find(namePart)?.let { m ->
                        val q = m.groupValues[1].toIntOrNull() ?: 1
                        if (q in 1..30) {
                            qty = q
                            namePart = namePart.substring(0, m.range.first).trim()
                        }
                    }
                    // Strip leading "2x " or "2. " or "1) "
                    Regex("^(\\d{1,2})\\s*[xX*]\\s+").find(namePart)?.let { m ->
                        qty = (m.groupValues[1].toIntOrNull() ?: 1).coerceIn(1, 50)
                        namePart = namePart.substring(m.range.last + 1).trim()
                    }
                    namePart = namePart.replace(Regex("^\\d{1,2}[.)]\\s*"), "").trim()
                    namePart = namePart.trimEnd('-', ':', '.', '*')
                    if (namePart.length >= 2 && rowAmount in 1_000L..100_000_000L) {
                        itemIdx += 1
                        items.add(
                            ScannedBillItem(
                                id = "ocr_item_$itemIdx",
                                name = namePart.take(100),
                                quantity = qty,
                                totalPrice = rowAmount
                            )
                        )
                    }
                }
            }
        }

        val itemsSum = items.sumOf { it.totalPrice }
        if (grandTotal <= 0L) {
            grandTotal = if (itemsSum > 0L) {
                maxOf(0L, itemsSum + taxAmount + serviceCharge - discountAmount)
            } else {
                // Last resort: pick the largest plausible VND amount read anywhere on the slip
                rowTexts.flatMap { extractReceiptVndAmounts(it) }
                    .map { it.first }
                    .filter { it in 1_000L..100_000_000L }
                    .maxOrNull() ?: 0L
            }
        }

        if (items.isEmpty() && grandTotal > 0L) {
            items.add(
                ScannedBillItem(
                    id = "ocr_item_total",
                    name = merchant,
                    quantity = 1,
                    totalPrice = grandTotal
                )
            )
        }

        if (items.isEmpty() && grandTotal <= 0L) return null

        val notice = if (!serverReason.isNullOrBlank() && serverReason.contains("GEMINI_API_KEY", ignoreCase = true)) {
            "Đang dùng OCR trên máy (thêm GEMINI_API_KEY trên Vercel để quét AI chính xác hơn)."
        } else {
            "Đã quét bằng OCR trên máy. Bạn có thể chạm sửa hoặc thêm món bên dưới."
        }

        return ScannedBillResult(
            merchant = merchant.take(120),
            date = SplittingEngine.todayIso(),
            category = inferCategory(rowTexts.joinToString(" ")),
            items = items,
            subtotal = if (subtotal > 0L) subtotal else items.sumOf { it.totalPrice },
            taxAmount = taxAmount,
            serviceCharge = serviceCharge,
            discountAmount = discountAmount,
            grandTotal = grandTotal,
            source = "ocr",
            notice = notice
        )
    }

    /**
     * Extracts plausible VND amounts (with start index in the row) from a thermal receipt line.
     * Supports 45.000, 45,000, 1.250.000, 45000, 45k while skipping phone numbers/dates/times.
     */
    private fun extractReceiptVndAmounts(row: String): List<Pair<Long, Int>> {
        val results = mutableListOf<Pair<Long, Int>>()
        // 1. Formatted thousands: 45.000 / 45,000 / 1.250.000
        val fmtRegex = Regex("(?<![\\d/:.-])(\\d{1,3}(?:[.,]\\d{3})+)(?:\\s*[đd]|\\s*vnd)?(?![\\d/:.-])", RegexOption.IGNORE_CASE)
        for (m in fmtRegex.findAll(row)) {
            val digits = m.groupValues[1].replace(".", "").replace(",", "")
            val value = digits.toLongOrNull() ?: continue
            if (value in 1_000L..200_000_000L) {
                results.add(value to m.range.first)
            }
        }
        if (results.isNotEmpty()) return results

        // 2. Shorthand "45k" / "185K"
        val kRegex = Regex("(?<![\\d/:.-])(\\d{1,4})\\s*[kK]\\b")
        for (m in kRegex.findAll(row)) {
            val value = (m.groupValues[1].toLongOrNull() ?: continue) * 1_000L
            if (value in 1_000L..200_000_000L) {
                results.add(value to m.range.first)
            }
        }
        if (results.isNotEmpty()) return results

        // 3. Unformatted integer ending in 00 or 000 (e.g., 45000, 120000) — avoids years like 2026 & phone numbers
        val plainRegex = Regex("(?<![\\d/:.-])([1-9]\\d{2,7})(?:\\s*[đd]|\\s*vnd)?(?![\\d/:.-])", RegexOption.IGNORE_CASE)
        for (m in plainRegex.findAll(row)) {
            val raw = m.groupValues[1]
            val value = raw.toLongOrNull() ?: continue
            if (value in 1_000L..100_000_000L && value % 100L == 0L && value !in 1900L..2100L) {
                results.add(value to m.range.first)
            }
        }
        return results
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
                grandTotal = if (rawGrandTotal > 0L) rawGrandTotal else items.sumOf { it.totalPrice },
                source = "ai",
                notice = ""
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

    suspend fun askUnifiedAssistant(
        message: String,
        context: AssistantContextSnapshot
    ): UnifiedAssistantResponse = withContext(Dispatchers.IO) {
        val today = SplittingEngine.todayIso()
        try {
            val ctxJson = JSONObject().apply {
                put("currentScreen", context.currentScreen)
                put("currentUserName", context.currentUserName)
                context.activeGroup?.let { g ->
                    put("activeGroup", JSONObject().apply {
                        put("id", g.id)
                        put("name", g.name)
                        put("totalExpenses", g.totalExpenses)
                        put("expenseCount", g.expenseCount)
                        put("memberNames", JSONArray(g.memberNames))
                        put("transfers", JSONArray().apply {
                            g.transfers.forEach { t ->
                                put(JSONObject().apply {
                                    put("fromName", t.fromName)
                                    put("toName", t.toName)
                                    put("amount", t.amount)
                                })
                            }
                        })
                        if (g.categoryTotals.isNotEmpty()) {
                            put("categoryTotals", JSONObject().apply {
                                g.categoryTotals.forEach { (k, v) -> put(k, v) }
                            })
                        }
                    })
                }
                put("groups", JSONArray().apply {
                    context.groups.forEach { g ->
                        put(JSONObject().apply {
                            put("id", g.id)
                            put("name", g.name)
                            put("memberCount", g.memberCount)
                            put("totalExpenses", g.totalExpenses)
                        })
                    }
                })
                put("personalLedgers", JSONArray().apply {
                    context.personalLedgers.forEach { l ->
                        put(JSONObject().apply {
                            put("id", l.id)
                            put("personName", l.personName)
                            put("direction", l.direction)
                            put("currentBalance", l.currentBalance)
                            put("dueDate", l.dueDate)
                        })
                    }
                })
            }

            val payload = JSONObject().apply {
                put("message", message)
                put("today", today)
                put("context", ctxJson)
            }

            val json = postJson("${apiBase()}/api/ai/assistant", payload)
            val reply = json.optString("reply").trim()
            if (reply.isNotBlank()) {
                val mode = json.optString("mode").ifBlank { "reply" }
                val parsedObj = json.optJSONObject("parsed")
                val parsed = if (parsedObj != null && parsedObj.optLong("amount", 0L) > 0L) {
                    val dir = parsedObj.optString("debtDirection")
                        .ifBlank { parsedObj.optString("direction") }
                        .ifBlank { "they_owe_me" }
                    val eType = parsedObj.optString("debtEntryType")
                        .ifBlank { parsedObj.optString("entryType") }
                        .ifBlank { "add" }
                    ParsedNaturalInput(
                        intent = parsedObj.optString("intent").ifBlank {
                            if (mode == "personal_debt") "personal_debt" else "group_expense"
                        },
                        title = parsedObj.optString("title"),
                        amount = parsedObj.optLong("amount", 0L),
                        category = parsedObj.optString("category").ifBlank { "an_uong" },
                        paidByName = parsedObj.optString("paidByName"),
                        participantNames = parsedObj.optJSONArray("participantNames").toStringList(),
                        excludedNames = parsedObj.optJSONArray("excludedNames").toStringList(),
                        personName = parsedObj.optString("personName"),
                        direction = dir,
                        entryType = eType,
                        dueDate = parsedObj.optString("dueDate"),
                        note = parsedObj.optString("note")
                    )
                } else {
                    null
                }

                return@withContext UnifiedAssistantResponse(
                    mode = mode,
                    reply = reply,
                    targetGroupId = json.optString("targetGroupId"),
                    targetLedgerId = json.optString("targetLedgerId"),
                    parsed = parsed
                )
            }
        } catch (_: Throwable) {
            // Fall through to offline Vietnamese assistant engine
        }

        runLocalAssistantFallback(message, context)
    }

    private fun runLocalAssistantFallback(
        message: String,
        context: AssistantContextSnapshot
    ): UnifiedAssistantResponse {
        val text = message.trim()
        val lower = stripDiacritics(text)
        val ledgers = context.personalLedgers
        val groups = context.groups
        val activeGroup = context.activeGroup

        if (Regex("\\b(quet|chup|scan)\\b.*\\b(bill|hoa don|anh|phieu)\\b|\\b(bill|hoa don)\\b.*\\b(quet|chup|scan)\\b").containsMatchIn(lower)) {
            return UnifiedAssistantResponse(
                mode = "open_scanner",
                reply = if (activeGroup != null) {
                    "Mình mở trình quét hóa đơn cho nhóm \"${activeGroup.name}\" ngay đây!"
                } else {
                    "Bạn chọn nhóm muốn chia hóa đơn rồi chụp ảnh để ChiaAI đọc giúp nhé!"
                },
                targetGroupId = activeGroup?.id ?: groups.firstOrNull()?.id.orEmpty()
            )
        }

        if (Regex("\\b(nhac no|doi no|soan tin nhan|gui nhac|nhan tin nhac)\\b").containsMatchIn(lower)) {
            val open = ledgers.filter { it.currentBalance > 0L }
            val matched = open.firstOrNull { l ->
                val norm = stripDiacritics(l.personName)
                val short = norm.split(Regex("\\s+")).lastOrNull().orEmpty()
                lower.contains(norm) || (short.length >= 2 && lower.contains(short))
            } ?: open.firstOrNull { it.direction == "they_owe_me" } ?: open.firstOrNull()
            return if (matched != null) {
                UnifiedAssistantResponse(
                    mode = "open_reminder",
                    reply = "Mình mở mẫu nhắc nợ khéo cho ${matched.personName} (${SplittingEngine.formatVND(matched.currentBalance)}) ngay nhé!",
                    targetLedgerId = matched.id
                )
            } else {
                UnifiedAssistantResponse(
                    mode = "reply",
                    reply = "Hiện chưa có sổ nợ cá nhân nào đang mở để gửi lời nhắc."
                )
            }
        }

        val amount = parseVietnameseAmount(text)
        val isQuestion = text.endsWith("?") || Regex("\\b(bao nhieu|tong hop|tom tat|ai dang no|minh no ai|thong ke|bao cao|kiem tra|xem so du|con no)\\b").containsMatchIn(lower)
        if (amount > 0L && !isQuestion) {
            val looksPersonal = Regex("\\b(cho\\s+.+\\s+(vay|muon)|muon|vay|no|tra no|vua tra|da tra|tra bot|hen\\s+(thu|ngay|mai|tuan|cuoi))\\b").containsMatchIn(lower) ||
                (context.currentScreen == "personal" && !Regex("\\b(chia deu|chia nhom|nhom|moi nguoi|tru )\\b").containsMatchIn(lower))

            val baseParsed = parseNaturalInputLocalFallback(
                rawText = text,
                mode = if (looksPersonal) "personal" else "group",
                memberNames = activeGroup?.memberNames.orEmpty(),
                currentUserName = context.currentUserName
            )
            val resolvedPerson = if (looksPersonal && baseParsed.personName.isBlank()) {
                ledgers.firstOrNull { l ->
                    val norm = stripDiacritics(l.personName)
                    val short = norm.split(Regex("\\s+")).lastOrNull().orEmpty()
                    lower.contains(norm) || (short.length >= 2 && lower.contains(short))
                }?.personName.orEmpty()
            } else {
                baseParsed.personName
            }
            val parsed = baseParsed.copy(personName = resolvedPerson)
            return UnifiedAssistantResponse(
                mode = if (looksPersonal) "personal_debt" else "group_expense",
                reply = if (looksPersonal) {
                    "Mình đã ghi nhận nháp sổ nợ ${if (parsed.personName.isNotBlank()) "với ${parsed.personName} " else ""}số tiền ${SplittingEngine.formatVND(amount)}. Bấm Lưu để xác nhận nhé!"
                } else {
                    "Mình đã phân tích khoản chi \"${parsed.title}\" (${SplittingEngine.formatVND(amount)}). Bấm Lưu để ghi vào nhóm ngay nhé!"
                },
                targetGroupId = activeGroup?.id ?: groups.firstOrNull()?.id.orEmpty(),
                parsed = parsed
            )
        }

        val theyOwe = ledgers.filter { it.direction == "they_owe_me" && it.currentBalance > 0L }
        val iOwe = ledgers.filter { it.direction == "i_owe_them" && it.currentBalance > 0L }
        val totalTheyOwe = theyOwe.sumOf { it.currentBalance }
        val totalIOwe = iOwe.sumOf { it.currentBalance }

        if (Regex("\\b(ai.*no|no minh|no nhieu nhat|phai thu)\\b").containsMatchIn(lower)) {
            if (theyOwe.isEmpty()) {
                return UnifiedAssistantResponse(mode = "reply", reply = "Hiện chưa có ai nợ bạn trong Sổ cá nhân.")
            }
            val sorted = theyOwe.sortedByDescending { it.currentBalance }
            val lines = sorted.take(4).joinToString("\n") { "• ${it.personName}: ${SplittingEngine.formatVND(it.currentBalance)}" }
            return UnifiedAssistantResponse(
                mode = "reply",
                reply = "Hiện có ${theyOwe.size} người đang nợ bạn tổng cộng ${SplittingEngine.formatVND(totalTheyOwe)}:\n$lines",
                targetLedgerId = sorted.first().id
            )
        }

        if (Regex("\\b(minh no|toi no|phai tra)\\b").containsMatchIn(lower)) {
            if (iOwe.isEmpty()) {
                return UnifiedAssistantResponse(mode = "reply", reply = "Tuyệt vời! Bạn hiện không nợ ai trong Sổ cá nhân.")
            }
            val sorted = iOwe.sortedByDescending { it.currentBalance }
            val lines = sorted.take(4).joinToString("\n") { "• ${it.personName}: ${SplittingEngine.formatVND(it.currentBalance)}" }
            return UnifiedAssistantResponse(
                mode = "reply",
                reply = "Bạn đang nợ ${iOwe.size} người với tổng ${SplittingEngine.formatVND(totalIOwe)}:\n$lines"
            )
        }

        val summaryLines = mutableListOf<String>()
        if (activeGroup != null) {
            summaryLines += "• Nhóm \"${activeGroup.name}\": đã chi ${SplittingEngine.formatVND(activeGroup.totalExpenses)} (${activeGroup.expenseCount} khoản)."
            if (activeGroup.transfers.isNotEmpty()) {
                val topTransfers = activeGroup.transfers.take(3)
                    .joinToString("; ") { "${it.fromName} → ${it.toName}: ${SplittingEngine.formatVND(it.amount)}" }
                summaryLines += "• Cần chuyển khoản: $topTransfers."
            }
        } else if (groups.isNotEmpty()) {
            summaryLines += "• Bạn đang tham gia ${groups.size} nhóm chi tiêu."
        }
        summaryLines += "• Sổ cá nhân: Họ nợ bạn ${SplittingEngine.formatVND(totalTheyOwe)} (${theyOwe.size} sổ) · Bạn nợ họ ${SplittingEngine.formatVND(totalIOwe)} (${iOwe.size} sổ)."

        return UnifiedAssistantResponse(
            mode = "reply",
            reply = "Tổng quan nhanh từ ChiaAI:\n${summaryLines.joinToString("\n")}"
        )
    }
}

