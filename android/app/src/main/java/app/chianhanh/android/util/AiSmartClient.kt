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
            val arr = json.optJSONArray("items") ?: JSONArray()
            val items = buildList {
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
            ScannedBillResult(
                merchant = json.optString("merchant").ifBlank { "Hóa đơn quét AI" },
                date = json.optString("date").ifBlank { SplittingEngine.todayIso() },
                category = json.optString("category").ifBlank { "an_uong" },
                items = items,
                subtotal = json.optLong("subtotal", items.sumOf { it.totalPrice }),
                taxAmount = json.optLong("taxAmount", 0L),
                serviceCharge = json.optLong("serviceCharge", 0L),
                discountAmount = json.optLong("discountAmount", 0L),
                grandTotal = json.optLong("grandTotal", items.sumOf { it.totalPrice })
            )
        }

    suspend fun parseNaturalInput(
        text: String,
        mode: String,
        memberNames: List<String>,
        currentUserName: String
    ): ParsedNaturalInput = withContext(Dispatchers.IO) {
        val payload = JSONObject().apply {
            put("text", text)
            put("mode", mode)
            put("memberNames", JSONArray(memberNames))
            put("currentUserName", currentUserName)
            put("todayIso", SplittingEngine.todayIso())
        }
        val json = postJson("${apiBase()}/api/ai/parse-input", payload)
        ParsedNaturalInput(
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
            direction = json.optString("direction").ifBlank { "they_owe_me" },
            entryType = json.optString("entryType").ifBlank { "add" },
            dueDate = json.optString("dueDate"),
            note = json.optString("note")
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
                val errMsg = parsed?.optString("error").orEmpty()
                throw IllegalStateException(
                    errMsg.ifBlank { "Dịch vụ AI chưa phản hồi (HTTP $code). Hãy kiểm tra kết nối mạng." }
                )
            }
            return parsed ?: throw IllegalStateException("Phản hồi AI không hợp lệ.")
        } catch (e: IllegalStateException) {
            throw e
        } catch (_: Throwable) {
            throw IllegalStateException("Không kết nối được máy chủ AI. Vui lòng thử lại sau.")
        } finally {
            conn.disconnect()
        }
    }
}
