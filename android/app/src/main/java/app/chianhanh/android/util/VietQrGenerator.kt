package app.chianhanh.android.util

import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.util.Locale

data class VietnamBank(
    val code: String,
    val bin: String,
    val shortName: String
)

data class BankDeeplinkApp(
    val appId: String,
    val appName: String,
    val bankName: String,
    val shortBadge: String,
    val brandColorHex: Long,
    val deeplinkBase: String = ""
)

object VietQrGenerator {

    val VIETNAM_BANKS: List<VietnamBank> = listOf(
        VietnamBank("VCB", "970436", "Vietcombank"),
        VietnamBank("TCB", "970407", "Techcombank"),
        VietnamBank("MB", "970422", "MB Bank"),
        VietnamBank("BIDV", "970418", "BIDV"),
        VietnamBank("ICB", "970415", "VietinBank"),
        VietnamBank("ACB", "970416", "ACB"),
        VietnamBank("VPB", "970432", "VPBank"),
        VietnamBank("TPB", "970423", "TPBank"),
        VietnamBank("STB", "970403", "Sacombank"),
        VietnamBank("VIB", "970441", "VIB"),
        VietnamBank("SHB", "970443", "SHB"),
        VietnamBank("HDB", "970437", "HDBank"),
        VietnamBank("OCB", "970448", "OCB"),
        VietnamBank("MSB", "970426", "MSB"),
        VietnamBank("VBA", "970405", "Agribank"),
        VietnamBank("SEAB", "970440", "SeABank"),
        VietnamBank("EIB", "970431", "Eximbank"),
        VietnamBank("LPB", "970449", "LPBank"),
        VietnamBank("NAB", "970428", "Nam A Bank"),
        VietnamBank("SCB", "970429", "SCB"),
        VietnamBank("CIMB", "422589", "CIMB"),
        VietnamBank("CAKE", "546034", "CAKE by VPBank"),
        VietnamBank("UBANK", "546035", "Ubank by VPBank"),
        VietnamBank("TIMO", "963388", "Timo")
    )

    val VIETQR_BANK_APPS: List<BankDeeplinkApp> = listOf(
        BankDeeplinkApp("icb", "VietinBank iPay", "Ngân hàng TMCP Công thương Việt Nam", "ICB", 0xFF005BAAL),
        BankDeeplinkApp("mb", "MB Bank", "Ngân hàng TMCP Quân đội", "MB", 0xFF141ED2L),
        BankDeeplinkApp("vcb", "VCB Digibank", "Ngân hàng TMCP Ngoại Thương Việt Nam", "VCB", 0xFF006837L),
        BankDeeplinkApp("tcb", "Techcombank Mobile", "Ngân hàng TMCP Kỹ Thương Việt Nam", "TCB", 0xFFE31E24L),
        BankDeeplinkApp("tpb", "TPBank Mobile", "Ngân hàng TMCP Tiên Phong", "TPB", 0xFF662D91L),
        BankDeeplinkApp("bidv", "BIDV SmartBanking", "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam", "BIDV", 0xFF005689L),
        BankDeeplinkApp("vba", "Agribank Plus", "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam", "AGR", 0xFF9E1F32L),
        BankDeeplinkApp("acb", "ACB ONE", "Ngân hàng TMCP Á Châu", "ACB", 0xFF0066B3L),
        BankDeeplinkApp("vpb", "VPBank NEO", "Ngân hàng TMCP Việt Nam Thịnh Vượng", "VPB", 0xFF00A651L),
        BankDeeplinkApp("cimb", "OCTO by CIMB Vietnam", "NH TNHH MTV CIMB Việt Nam", "CIMB", 0xFFC8102EL),
        BankDeeplinkApp("stb", "Sacombank Pay", "Ngân hàng TMCP Sài Gòn Thương Tín", "STB", 0xFF005BACL),
        BankDeeplinkApp("vib", "MyVIB", "Ngân hàng TMCP Quốc Tế Việt Nam", "VIB", 0xFF0066B2L),
        BankDeeplinkApp("hdb", "HDBank", "Ngân hàng TMCP Phát triển TP.HCM", "HDB", 0xFFDA2128L),
        BankDeeplinkApp("ocb", "OCB OMNI", "Ngân hàng TMCP Phương Đông", "OCB", 0xFF008C45L),
        BankDeeplinkApp("msb", "MSB mBank", "Ngân hàng TMCP Hàng Hải Việt Nam", "MSB", 0xFFF37021L),
        BankDeeplinkApp("shb", "SHB Mobile", "Ngân hàng TMCP Sài Gòn - Hà Nội", "SHB", 0xFFF47920L),
        BankDeeplinkApp("seab", "SeAMobile", "Ngân hàng TMCP Đông Nam Á", "SEA", 0xFFC4161CL),
        BankDeeplinkApp("eib", "Eximbank EDigi", "Ngân hàng TMCP Xuất Nhập Khẩu Việt Nam", "EIB", 0xFF005A9CL),
        BankDeeplinkApp("lpb", "LPBank", "Ngân hàng TMCP Lộc Phát Việt Nam", "LPB", 0xFFF7941DL),
        BankDeeplinkApp("nab", "Open Banking Nam A Bank", "Ngân hàng TMCP Nam Á", "NAB", 0xFF0054A6L),
        BankDeeplinkApp("cake", "CAKE by VPBank", "Ngân hàng số CAKE by VPBank", "CAKE", 0xFFEC008CL),
        BankDeeplinkApp("timo", "Timo Digital Bank", "Ngân hàng số Timo by BVBank", "TIMO", 0xFF5B2D90L),
        BankDeeplinkApp("momo", "MoMo", "Ví điện tử MoMo", "MoMo", 0xFFA50064L),
        BankDeeplinkApp("zalopay", "ZaloPay", "Ví điện tử ZaloPay", "ZPay", 0xFF0068FFL)
    )

    @Volatile
    private var cachedAndroidApps: List<BankDeeplinkApp>? = null

    suspend fun fetchAndroidBankApps(): List<BankDeeplinkApp> {
        cachedAndroidApps?.let { return it }
        return withContext(Dispatchers.IO) {
            try {
                val conn = (URL("https://api.vietqr.io/v2/android-app-deeplinks").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    requestMethod = "GET"
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    val arr = json.optJSONArray("apps")
                    if (arr != null && arr.length() > 0) {
                        val fallbackMap = VIETQR_BANK_APPS.associateBy { it.appId.lowercase(Locale.US) }
                        val parsed = mutableListOf<BankDeeplinkApp>()
                        for (i in 0 until arr.length()) {
                            val obj = arr.optJSONObject(i) ?: continue
                            val appId = obj.optString("appId").trim()
                            val appName = obj.optString("appName").trim()
                            if (appId.isEmpty() || appName.isEmpty()) continue
                            val fb = fallbackMap[appId.lowercase(Locale.US)]
                            parsed += BankDeeplinkApp(
                                appId = appId,
                                appName = appName,
                                bankName = obj.optString("bankName").trim().ifEmpty { fb?.bankName.orEmpty() },
                                shortBadge = fb?.shortBadge ?: appId.uppercase(Locale.US).take(4),
                                brandColorHex = fb?.brandColorHex ?: 0xFFF43F5EL,
                                deeplinkBase = obj.optString("deeplink").trim()
                            )
                        }
                        if (parsed.isNotEmpty()) {
                            cachedAndroidApps = parsed
                            return@withContext parsed
                        }
                    }
                }
            } catch (_: Throwable) {
                // Fall back to offline catalog
            }
            VIETQR_BANK_APPS
        }
    }

    fun buildVietQrDeeplinkUrl(
        appId: String,
        deeplinkBase: String = "",
        bankCode: String,
        accountNumber: String,
        accountName: String = "",
        amount: Long = 0L,
        description: String = ""
    ): String {
        val bank = findBank(bankCode)
        val bankId = (bank?.code ?: bankCode).trim().lowercase(Locale.US)
        val cleanAccount = accountNumber.replace(Regex("\\s+"), "").trim()
        val cleanDesc = stripVietnameseAccents(description).take(50)
        val cleanName = stripVietnameseAccents(accountName).uppercase(Locale.US).take(50)

        val base = if (deeplinkBase.startsWith("http")) {
            deeplinkBase
        } else {
            "https://dl.vietqr.io/pay?app=${Uri.encode(appId)}"
        }
        val sep = if (base.contains("?")) "&" else "?"
        val params = mutableListOf<String>()
        if (cleanAccount.isNotEmpty() && bankId.isNotEmpty()) {
            params += "ba=${Uri.encode("$cleanAccount@$bankId")}"
        }
        if (amount > 0L) {
            params += "am=$amount"
        }
        if (cleanDesc.isNotEmpty()) {
            params += "tn=${Uri.encode(cleanDesc)}"
        }
        if (cleanName.isNotEmpty()) {
            params += "bn=${Uri.encode(cleanName)}"
        }
        return if (params.isEmpty()) base else "$base$sep${params.joinToString("&")}"
    }

    fun findBank(codeOrBin: String): VietnamBank? {
        val clean = codeOrBin.trim().uppercase(Locale.US)
        return VIETNAM_BANKS.firstOrNull {
            it.code.equals(clean, ignoreCase = true) ||
                it.bin == clean ||
                it.shortName.equals(clean, ignoreCase = true)
        }
    }

    fun stripVietnameseAccents(input: String): String {
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
        return normalized
            .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
            .replace("đ", "d")
            .replace("Đ", "D")
            .replace(Regex("[^a-zA-Z0-9\\s\\-_.]"), "")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    private fun tlv(id: String, value: String): String {
        val len = value.length.toString().padStart(2, '0')
        return "$id$len$value"
    }

    private fun crc16Ccitt(payload: String): String {
        var crc = 0xFFFF
        val bytes = payload.toByteArray(Charsets.UTF_8)
        for (b in bytes) {
            crc = crc xor ((b.toInt() and 0xFF) shl 8)
            for (bit in 0 until 8) {
                crc = if ((crc and 0x8000) != 0) {
                    ((crc shl 1) xor 0x1021) and 0xFFFF
                } else {
                    (crc shl 1) and 0xFFFF
                }
            }
        }
        return crc.toString(16).uppercase(Locale.US).padStart(4, '0')
    }

    fun buildVietQRPayload(
        bankCode: String,
        accountNumber: String,
        amount: Long,
        description: String
    ): String {
        val bank = findBank(bankCode)
        val bin = bank?.bin ?: bankCode.replace(Regex("\\D"), "")
        val cleanAccount = accountNumber.replace(Regex("\\s+"), "")
        if (bin.length < 6 || cleanAccount.isEmpty()) return ""

        val cleanDesc = stripVietnameseAccents(description).take(50)
        val beneficiary = tlv("00", bin) + tlv("01", cleanAccount)
        val merchantAccount = tlv("00", "A000000727") +
            tlv("01", beneficiary) +
            tlv("02", "QRIBFTTA")

        val sb = StringBuilder()
        sb.append(tlv("00", "01"))
        sb.append(tlv("01", if (amount > 0L) "12" else "11"))
        sb.append(tlv("38", merchantAccount))
        sb.append(tlv("53", "704"))
        if (amount > 0L) {
            sb.append(tlv("54", amount.toString()))
        }
        sb.append(tlv("58", "VN"))
        if (cleanDesc.isNotEmpty()) {
            sb.append(tlv("62", tlv("08", cleanDesc)))
        }
        sb.append("6304")
        val crc = crc16Ccitt(sb.toString())
        sb.append(crc)
        return sb.toString()
    }

    fun generateQrBitmap(payload: String, sizePx: Int = 560): Bitmap? {
        if (payload.isBlank()) return null
        return try {
            val hints = mapOf(
                EncodeHintType.CHARACTER_SET to "UTF-8",
                EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
                EncodeHintType.MARGIN to 2
            )
            val matrix = QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
            val pixels = IntArray(sizePx * sizePx)
            val dark = Color.parseColor("#1D1626")
            val light = Color.WHITE
            for (y in 0 until sizePx) {
                val offset = y * sizePx
                for (x in 0 until sizePx) {
                    pixels[offset + x] = if (matrix.get(x, y)) dark else light
                }
            }
            Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888).apply {
                setPixels(pixels, 0, sizePx, 0, 0, sizePx, sizePx)
            }
        } catch (_: Throwable) {
            null
        }
    }
}
