package app.chianhanh.android.util

import android.graphics.Bitmap
import android.graphics.Color
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.text.Normalizer
import java.util.Locale

data class VietnamBank(
    val code: String,
    val bin: String,
    val shortName: String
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
        VietnamBank("CAKE", "546034", "CAKE by VPBank"),
        VietnamBank("UBANK", "546035", "Ubank by VPBank"),
        VietnamBank("TIMO", "963388", "Timo")
    )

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
