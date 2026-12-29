package app.chianhanh.android.util

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.LruCache
import androidx.core.content.FileProvider
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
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
    val appLogo: String = "",
    val deeplinkBase: String = "",
    val autofill: Boolean = false,
    val packageName: String = ""
)

data class BankAppCapability(
    val isInstalled: Boolean,
    val supportsDirectQrSend: Boolean
)

enum class BankLaunchMode {
    DIRECT_QR_SEND,
    DIRECT_APP_LAUNCH,
    DEEPLINK_URL,
    FAILED
}

data class BankLaunchResult(
    val mode: BankLaunchMode,
    val savedQrToGallery: Boolean
)

object VietQrGenerator {

    private val logoMemoryCache = LruCache<String, Bitmap>(64)

    val APP_ID_TO_PACKAGE: Map<String, String> = mapOf(
        "icb" to "com.vietinbank.ipay",
        "bidv" to "com.vnpay.bidv",
        "ocb" to "vn.com.ocb.awe",
        "acb" to "mobile.acb.com.vn",
        "mb" to "com.mbmobile",
        "vcb" to "com.VCB",
        "tcb" to "vn.com.techcombank.bb.app",
        "vpb" to "com.vnpay.vpbankonline",
        "vib-2" to "com.vib.myvib2",
        "vib" to "com.vib.myvib2",
        "shb" to "vn.shb.saha.mbanking",
        "lpb" to "vn.com.lpb.lienviet24h",
        "seab" to "vn.com.seabank.mb1",
        "scb" to "com.vnpay.SCB",
        "cake" to "xyz.be.cake",
        "hdb" to "com.vnpay.hdbank",
        "vba" to "com.vnpay.Agribank3g",
        "tpb" to "com.tpb.mb.gprsandroid",
        "timo" to "io.lifestyle.plus",
        "shbvn" to "com.shinhan.global.vn.bank",
        "nab" to "ops.namabank.com.vn",
        "abb" to "vn.abbank.retail",
        "eib" to "com.vnpay.EximBankOmni",
        "coopbank" to "com.vnpay.coopbank",
        "pvcb" to "com.pvcombank.retail",
        "wvn" to "vn.com.woori.smart",
        "klb" to "com.sunshine.ksbank",
        "bvb" to "com.vnpay.bvbank",
        "vab" to "com.vn.vietbankomni",
        "ncb" to "com.ncb.bank",
        "acb-biz" to "com.acb.acbb.prod",
        "mbv" to "com.mbv.mobilebanking",
        "pbvn" to "com.vnpay.publicbank",
        "sgicb" to "com.vnpay.sgbank",
        "cimb" to "vn.cimbbank.octo",
        "stb" to "com.sacombank.ewallet",
        "msb" to "vn.com.msb.smartBanking",
        "momo" to "com.mservice.momotransfer",
        "zalopay" to "vn.com.vng.zalopay"
    )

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

    private fun cdnLogo(appId: String): String =
        "https://cdn.vietqr.io/bank-app-icon/${appId.lowercase(Locale.US)}-android.webp"

    private fun pkg(appId: String): String =
        APP_ID_TO_PACKAGE[appId.lowercase(Locale.US)].orEmpty()

    private val WALLET_APPS: List<BankDeeplinkApp> = listOf(
        BankDeeplinkApp("momo", "MoMo", "Ví điện tử MoMo · Quét VietQR tự điền", "MoMo", 0xFFA50064L, cdnLogo("momo"), packageName = pkg("momo")),
        BankDeeplinkApp("zalopay", "ZaloPay", "Ví điện tử ZaloPay · Quét VietQR tự điền", "ZPay", 0xFF0068FFL, cdnLogo("zalopay"), packageName = pkg("zalopay"))
    )

    val VIETQR_BANK_APPS: List<BankDeeplinkApp> = listOf(
        BankDeeplinkApp("icb", "VietinBank iPay", "Ngân hàng TMCP Công thương Việt Nam", "ICB", 0xFF005BAAL, cdnLogo("icb"), autofill = true, packageName = pkg("icb")),
        BankDeeplinkApp("bidv", "BIDV SmartBanking", "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam", "BIDV", 0xFF005689L, cdnLogo("bidv"), autofill = true, packageName = pkg("bidv")),
        BankDeeplinkApp("ocb", "OCB OMNI", "Ngân hàng TMCP Phương Đông", "OCB", 0xFF008C45L, cdnLogo("ocb"), autofill = true, packageName = pkg("ocb")),
        BankDeeplinkApp("acb", "ACB ONE", "Ngân hàng TMCP Á Châu", "ACB", 0xFF0066B3L, cdnLogo("acb"), autofill = true, packageName = pkg("acb")),
        BankDeeplinkApp("mb", "MB Bank", "Ngân hàng TMCP Quân đội", "MB", 0xFF141ED2L, cdnLogo("mb"), autofill = true, packageName = pkg("mb")),
        BankDeeplinkApp("vcb", "VCB Digibank", "Ngân hàng TMCP Ngoại Thương Việt Nam", "VCB", 0xFF006837L, cdnLogo("vcb"), packageName = pkg("vcb")),
        BankDeeplinkApp("tcb", "Techcombank Mobile", "Ngân hàng TMCP Kỹ Thương Việt Nam", "TCB", 0xFFE31E24L, cdnLogo("tcb"), packageName = pkg("tcb")),
        BankDeeplinkApp("tpb", "TPBank Mobile", "Ngân hàng TMCP Tiên Phong", "TPB", 0xFF662D91L, cdnLogo("tpb"), packageName = pkg("tpb")),
        BankDeeplinkApp("vba", "Agribank Plus", "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam", "AGR", 0xFF9E1F32L, cdnLogo("vba"), packageName = pkg("vba")),
        BankDeeplinkApp("vpb", "VPBank NEO", "Ngân hàng TMCP Việt Nam Thịnh Vượng", "VPB", 0xFF00A651L, cdnLogo("vpb"), packageName = pkg("vpb")),
        BankDeeplinkApp("cimb", "OCTO by CIMB Vietnam", "NH TNHH MTV CIMB Việt Nam", "CIMB", 0xFFC8102EL, cdnLogo("cimb"), packageName = pkg("cimb")),
        BankDeeplinkApp("stb", "Sacombank Pay", "Ngân hàng TMCP Sài Gòn Thương Tín", "STB", 0xFF005BACL, cdnLogo("stb"), packageName = pkg("stb")),
        BankDeeplinkApp("vib", "MyVIB", "Ngân hàng TMCP Quốc Tế Việt Nam", "VIB", 0xFF0066B2L, cdnLogo("vib"), packageName = pkg("vib")),
        BankDeeplinkApp("hdb", "HDBank", "Ngân hàng TMCP Phát triển TP.HCM", "HDB", 0xFFDA2128L, cdnLogo("hdb"), packageName = pkg("hdb")),
        BankDeeplinkApp("msb", "MSB mBank", "Ngân hàng TMCP Hàng Hải Việt Nam", "MSB", 0xFFF37021L, cdnLogo("msb"), packageName = pkg("msb")),
        BankDeeplinkApp("shb", "SHB Mobile", "Ngân hàng TMCP Sài Gòn - Hà Nội", "SHB", 0xFFF47920L, cdnLogo("shb"), packageName = pkg("shb")),
        BankDeeplinkApp("seab", "SeAMobile", "Ngân hàng TMCP Đông Nam Á", "SEA", 0xFFC4161CL, cdnLogo("seab"), packageName = pkg("seab")),
        BankDeeplinkApp("eib", "Eximbank EDigi", "Ngân hàng TMCP Xuất Nhập Khẩu Việt Nam", "EIB", 0xFF005A9CL, cdnLogo("eib"), packageName = pkg("eib")),
        BankDeeplinkApp("lpb", "LPBank", "Ngân hàng TMCP Lộc Phát Việt Nam", "LPB", 0xFFF7941DL, cdnLogo("lpb"), packageName = pkg("lpb")),
        BankDeeplinkApp("nab", "Open Banking Nam A Bank", "Ngân hàng TMCP Nam Á", "NAB", 0xFF0054A6L, cdnLogo("nab"), packageName = pkg("nab")),
        BankDeeplinkApp("cake", "CAKE by VPBank", "Ngân hàng số CAKE by VPBank", "CAKE", 0xFFEC008CL, cdnLogo("cake"), packageName = pkg("cake")),
        BankDeeplinkApp("timo", "Timo Digital Bank", "Ngân hàng số Timo by BVBank", "TIMO", 0xFF5B2D90L, cdnLogo("timo"), packageName = pkg("timo"))
    ) + WALLET_APPS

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
                        val seenIds = mutableSetOf<String>()
                        for (i in 0 until arr.length()) {
                            val obj = arr.optJSONObject(i) ?: continue
                            val appId = obj.optString("appId").trim()
                            val appName = obj.optString("appName").trim()
                            if (appId.isEmpty() || appName.isEmpty()) continue
                            val lowerId = appId.lowercase(Locale.US)
                            seenIds += lowerId
                            val fb = fallbackMap[lowerId]
                            val logoUrl = obj.optString("appLogo").trim().ifEmpty {
                                fb?.appLogo ?: cdnLogo(appId)
                            }
                            parsed += BankDeeplinkApp(
                                appId = appId,
                                appName = appName,
                                bankName = obj.optString("bankName").trim().ifEmpty { fb?.bankName.orEmpty() },
                                shortBadge = fb?.shortBadge ?: appId.uppercase(Locale.US).take(4),
                                brandColorHex = fb?.brandColorHex ?: 0xFFF43F5EL,
                                appLogo = logoUrl,
                                deeplinkBase = obj.optString("deeplink").trim(),
                                autofill = obj.optInt("autofill", 0) == 1,
                                packageName = pkg(lowerId).ifEmpty { fb?.packageName.orEmpty() }
                            )
                        }
                        // Always preserve MoMo & ZaloPay e-wallets in the picker
                        for (wallet in WALLET_APPS) {
                            if (wallet.appId.lowercase(Locale.US) !in seenIds) {
                                parsed += wallet
                            }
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

    /**
     * Inspects installed Vietnamese banking apps on the device to detect:
     * 1. Which apps are actually installed
     * 2. Which installed apps directly accept ACTION_SEND image/png (enabling 1-tap QR auto-fill!)
     */
    fun inspectBankCapabilities(
        context: Context,
        apps: List<BankDeeplinkApp>
    ): Map<String, BankAppCapability> {
        val pm = context.packageManager
        val result = mutableMapOf<String, BankAppCapability>()
        for (app in apps) {
            val packageName = app.packageName.ifBlank { pkg(app.appId) }
            if (packageName.isBlank()) {
                result[app.appId] = BankAppCapability(isInstalled = false, supportsDirectQrSend = false)
                continue
            }
            val installed = try {
                pm.getLaunchIntentForPackage(packageName) != null
            } catch (_: Throwable) {
                false
            }
            val directQr = if (installed) {
                try {
                    val sendProbe = Intent(Intent.ACTION_SEND).apply {
                        type = "image/png"
                        setPackage(packageName)
                    }
                    pm.queryIntentActivities(sendProbe, 0).isNotEmpty()
                } catch (_: Throwable) {
                    false
                }
            } else {
                false
            }
            result[app.appId] = BankAppCapability(
                isInstalled = installed,
                supportsDirectQrSend = directQr
            )
        }
        return result
    }

    suspend fun loadBankLogoBitmap(logoUrl: String): Bitmap? {
        if (logoUrl.isBlank()) return null
        logoMemoryCache.get(logoUrl)?.let { return it }
        return withContext(Dispatchers.IO) {
            try {
                val conn = (URL(logoUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 4000
                    readTimeout = 4000
                    instanceFollowRedirects = true
                }
                if (conn.responseCode in 200..299) {
                    conn.inputStream.use { stream ->
                        BitmapFactory.decodeStream(stream)?.also { bmp ->
                            logoMemoryCache.put(logoUrl, bmp)
                        }
                    }
                } else {
                    null
                }
            } catch (_: Throwable) {
                null
            }
        }
    }

    fun buildVietQrDeeplinkUrl(
        appId: String,
        deeplinkBase: String = "",
        bankCode: String,
        accountNumber: String,
        accountName: String = "",
        amount: Long = 0L,
        description: String = "",
        returnUrl: String = "https://chianhanh.vercel.app"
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
            params += "ba=${Uri.encode(cleanAccount)}@${Uri.encode(bankId)}"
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
        if (returnUrl.isNotBlank()) {
            params += "url=${Uri.encode(returnUrl)}"
        }
        return if (params.isEmpty()) base else "$base$sep${params.joinToString("&")}"
    }

    private fun wrapWithQuietZone(source: Bitmap): Bitmap {
        val pad = (source.width * 0.10f).toInt().coerceAtLeast(44)
        val outW = source.width + pad * 2
        val outH = source.height + pad * 2
        val out = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        canvas.drawColor(Color.WHITE)
        canvas.drawBitmap(source, pad.toFloat(), pad.toFloat(), null)
        return out
    }

    private fun writeQrToCacheUri(context: Context, qrBitmap: Bitmap): Uri? {
        return try {
            val exportBmp = wrapWithQuietZone(qrBitmap)
            val qrDir = File(context.cacheDir, "qr").apply { if (!exists()) mkdirs() }
            val outFile = File(qrDir, "vietqr_chianhanh.png")
            FileOutputStream(outFile).use { out ->
                exportBmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            }
            FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                outFile
            )
        } catch (_: Throwable) {
            null
        }
    }

    /**
     * 3-Tier Smart Bank Launcher:
     * 1. DIRECT_QR_SEND: If the chosen banking app exposes an Android ACTION_SEND image receiver,
     *    injects the VietQR PNG directly into that app so its built-in QR scanner pre-fills 100%
     *    of Bank + STK + Amount + Memo with ZERO manual gallery picking!
     * 2. DIRECT_APP_LAUNCH: Otherwise saves the crisp VietQR PNG to the #1 newest slot in Gallery,
     *    posts a silent 1-tap Quick-Copy notification bar, and launches the installed banking app
     *    directly via PackageManager (no slow Chrome redirect flash).
     * 3. DEEPLINK_URL: Falls back to VietQR universal deeplink if app package isn't installed.
     */
    suspend fun launchBankAppSmart(
        context: Context,
        app: BankDeeplinkApp,
        bankCode: String,
        bankName: String,
        accountNumber: String,
        accountName: String,
        amount: Long,
        description: String,
        qrBitmap: Bitmap?,
        alreadySavedQr: Boolean
    ): BankLaunchResult {
        val targetPkg = app.packageName.ifBlank { pkg(app.appId) }
        val pm = context.packageManager

        // Tier 1: Direct QR image injection straight into the banking app's QR receiver
        if (qrBitmap != null && targetPkg.isNotBlank()) {
            val qrUri = withContext(Dispatchers.IO) { writeQrToCacheUri(context, qrBitmap) }
            if (qrUri != null) {
                val directSend = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    putExtra(Intent.EXTRA_STREAM, qrUri)
                    setPackage(targetPkg)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                val receivers = try {
                    pm.queryIntentActivities(directSend, 0)
                } catch (_: Throwable) {
                    emptyList()
                }
                if (receivers.isNotEmpty()) {
                    val launchedDirect = withContext(Dispatchers.Main) {
                        try {
                            context.grantUriPermission(
                                targetPkg,
                                qrUri,
                                Intent.FLAG_GRANT_READ_URI_PERMISSION
                            )
                            context.startActivity(directSend)
                            true
                        } catch (_: Throwable) {
                            false
                        }
                    }
                    if (launchedDirect) {
                        NativeNotificationHelper.showTransferAssistNotification(
                            context = context,
                            bankName = bankName,
                            accountNumber = accountNumber,
                            amount = amount,
                            description = description
                        )
                        return BankLaunchResult(
                            mode = BankLaunchMode.DIRECT_QR_SEND,
                            savedQrToGallery = alreadySavedQr
                        )
                    }
                }
            }
        }

        // Save crisp VietQR PNG to #1 top slot of Gallery so Quét QR -> Chọn ảnh fills 100%
        val savedQr = if (qrBitmap != null && !alreadySavedQr) {
            saveQrBitmapToGallery(context, qrBitmap, bankCode, accountNumber)
        } else {
            alreadySavedQr
        }

        // Post silent 1-tap quick-copy helper bar over the banking app
        NativeNotificationHelper.showTransferAssistNotification(
            context = context,
            bankName = bankName,
            accountNumber = accountNumber,
            amount = amount,
            description = description
        )

        // Tier 2: Direct native app launch (instant, no browser flash)
        if (targetPkg.isNotBlank()) {
            val launchIntent = try {
                pm.getLaunchIntentForPackage(targetPkg)?.apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } catch (_: Throwable) {
                null
            }
            if (launchIntent != null) {
                val launchedNative = withContext(Dispatchers.Main) {
                    try {
                        context.startActivity(launchIntent)
                        true
                    } catch (_: Throwable) {
                        false
                    }
                }
                if (launchedNative) {
                    return BankLaunchResult(
                        mode = BankLaunchMode.DIRECT_APP_LAUNCH,
                        savedQrToGallery = savedQr
                    )
                }
            }
        }

        // Tier 3: Fallback to official VietQR deeplink URL
        val deeplinkUrl = buildVietQrDeeplinkUrl(
            appId = app.appId,
            deeplinkBase = app.deeplinkBase,
            bankCode = bankCode,
            accountNumber = accountNumber,
            accountName = accountName,
            amount = amount,
            description = description
        )
        val openedUrl = withContext(Dispatchers.Main) {
            try {
                context.startActivity(
                    Intent(Intent.ACTION_VIEW, Uri.parse(deeplinkUrl)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
                true
            } catch (_: Throwable) {
                false
            }
        }
        return BankLaunchResult(
            mode = if (openedUrl) BankLaunchMode.DEEPLINK_URL else BankLaunchMode.FAILED,
            savedQrToGallery = savedQr
        )
    }

    suspend fun saveQrBitmapToGallery(
        context: Context,
        qrBitmap: Bitmap,
        bankCode: String,
        accountNumber: String
    ): Boolean = withContext(Dispatchers.IO) {
        try {
            val exportBmp = wrapWithQuietZone(qrBitmap)
            val safeAcc = accountNumber.replace(Regex("[^a-zA-Z0-9]"), "").takeLast(8).ifBlank { "qr" }
            val nowMs = System.currentTimeMillis()
            val fileName = "VietQR_${bankCode.uppercase(Locale.US)}_${safeAcc}_${nowMs}.png"

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/ChiaNhanh")
                    put(MediaStore.Images.Media.DATE_TAKEN, nowMs)
                    put(MediaStore.Images.Media.DATE_ADDED, nowMs / 1000L)
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: return@withContext false
                resolver.openOutputStream(uri)?.use { out ->
                    exportBmp.compress(Bitmap.CompressFormat.PNG, 100, out)
                } ?: return@withContext false
                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                true
            } else {
                @Suppress("DEPRECATION")
                val dir = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                    "ChiaNhanh"
                )
                if (!dir.exists()) dir.mkdirs()
                val file = File(dir, fileName)
                FileOutputStream(file).use { out ->
                    exportBmp.compress(Bitmap.CompressFormat.PNG, 100, out)
                }
                true
            }
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun shareQrBitmap(
        context: Context,
        qrBitmap: Bitmap,
        caption: String = "Mã VietQR ChiaNhanh"
    ): Boolean = withContext(Dispatchers.IO) {
        try {
            val uri = writeQrToCacheUri(context, qrBitmap) ?: return@withContext false
            withContext(Dispatchers.Main) {
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    if (caption.isNotBlank()) {
                        putExtra(Intent.EXTRA_TEXT, caption)
                    }
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                val chooser = Intent.createChooser(shareIntent, "Gửi ảnh VietQR sang app ngân hàng")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(chooser)
            }
            true
        } catch (_: Throwable) {
            false
        }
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

    fun generateQrBitmap(payload: String, sizePx: Int = 640): Bitmap? {
        if (payload.isBlank()) return null
        return try {
            val hints = mapOf(
                EncodeHintType.CHARACTER_SET to "UTF-8",
                EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
                EncodeHintType.MARGIN to 3
            )
            val matrix = QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
            val pixels = IntArray(sizePx * sizePx)
            val dark = Color.BLACK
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
