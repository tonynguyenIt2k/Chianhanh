package app.chianhanh.android.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import app.chianhanh.android.BuildConfig
import app.chianhanh.android.model.AppUpdateInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlin.coroutines.coroutineContext

object UpdateChecker {

    suspend fun checkLatestRelease(): AppUpdateInfo? = withContext(Dispatchers.IO) {
        val repo = BuildConfig.GITHUB_REPO.trim()
        if (repo.isEmpty()) return@withContext null

        val releaseJson = fetchJsonObject("https://api.github.com/repos/$repo/releases/latest")
            ?: fetchFirstReleaseFromList("https://api.github.com/repos/$repo/releases?per_page=1")
            ?: return@withContext null

        val tag = releaseJson.optString("tag_name", "").removePrefix("v").trim()
        if (tag.isEmpty() || !isNewer(tag, BuildConfig.VERSION_NAME)) return@withContext null

        val releaseUrl = releaseJson.optString("html_url", "")
        val releaseNotes = sanitizeReleaseNotes(releaseJson.optString("body", ""))
        val assets = releaseJson.optJSONArray("assets")

        var apkUrl = ""
        var apkSize = 0L
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val asset = assets.optJSONObject(i) ?: continue
                val name = asset.optString("name", "")
                if (name.endsWith(".apk", ignoreCase = true)) {
                    val downloadUrl = asset.optString("browser_download_url", "")
                    if (downloadUrl.isNotBlank()) {
                        apkUrl = downloadUrl
                        apkSize = asset.optLong("size", 0L)
                        if (name.contains("latest", ignoreCase = true)) break
                    }
                }
            }
        }

        if (apkUrl.isBlank()) apkUrl = releaseUrl
        if (apkUrl.isBlank()) return@withContext null

        AppUpdateInfo(
            latestVersion = tag,
            currentVersion = BuildConfig.VERSION_NAME,
            apkUrl = apkUrl,
            releaseUrl = releaseUrl.ifBlank { apkUrl },
            releaseNotes = releaseNotes,
            fileSizeBytes = apkSize
        )
    }

    suspend fun downloadApk(
        context: Context,
        info: AppUpdateInfo,
        onProgress: (downloadedBytes: Long, totalBytes: Long) -> Unit
    ): File = withContext(Dispatchers.IO) {
        val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
        // Clean stale APKs from previous updates
        updatesDir.listFiles()?.forEach { old ->
            if (old.isFile && (old.name.endsWith(".apk") || old.name.endsWith(".tmp"))) {
                old.delete()
            }
        }

        val safeVersion = info.latestVersion.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val tempFile = File(updatesDir, "ChiaNhanh-v$safeVersion.apk.tmp")
        val finalFile = File(updatesDir, "ChiaNhanh-v$safeVersion.apk")

        var currentUrl = info.apkUrl
        var conn: HttpURLConnection? = null
        var redirects = 0

        try {
            while (redirects < 8) {
                coroutineContext.ensureActive()
                val nextConn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    setRequestProperty("User-Agent", "ChiaNhanh-Android/${BuildConfig.VERSION_NAME}")
                    setRequestProperty("Accept", "application/octet-stream, */*")
                }
                val code = nextConn.responseCode
                if (code in listOf(301, 302, 303, 307, 308)) {
                    val loc = nextConn.getHeaderField("Location")
                    nextConn.disconnect()
                    if (loc.isNullOrBlank()) throw IllegalStateException("Chuyển hướng tải APK không hợp lệ.")
                    currentUrl = URL(URL(currentUrl), loc).toString()
                    redirects++
                } else {
                    conn = nextConn
                    break
                }
            }

            val activeConn = conn ?: throw IllegalStateException("Quá nhiều lần chuyển hướng khi tải APK.")
            if (activeConn.responseCode !in 200..299) {
                throw IllegalStateException("Máy chủ trả về mã lỗi HTTP ${activeConn.responseCode}")
            }

            val headerLen = activeConn.contentLengthLong
            val totalBytes = if (headerLen > 0L) headerLen else info.fileSizeBytes
            var downloaded = 0L
            var lastEmit = 0L

            activeConn.inputStream.use { input ->
                FileOutputStream(tempFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        coroutineContext.ensureActive()
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        val now = System.currentTimeMillis()
                        if (now - lastEmit >= 120L || (totalBytes > 0L && downloaded >= totalBytes)) {
                            lastEmit = now
                            onProgress(downloaded, totalBytes)
                        }
                    }
                    output.flush()
                }
            }

            if (downloaded < 100_000L) {
                tempFile.delete()
                throw IllegalStateException("File tải về không phải APK hợp lệ.")
            }

            if (finalFile.exists()) finalFile.delete()
            if (!tempFile.renameTo(finalFile)) {
                tempFile.copyTo(finalFile, overwrite = true)
                tempFile.delete()
            }

            onProgress(downloaded, if (totalBytes > 0L) totalBytes else downloaded)
            finalFile
        } finally {
            conn?.disconnect()
        }
    }

    fun canRequestPackageInstalls(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openUnknownSourcesSettings(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    fun launchApkInstaller(context: Context, apkFile: File): Boolean {
        return try {
            val contentUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun formatFileSize(bytes: Long): String {
        if (bytes <= 0L) return ""
        val mb = bytes / (1024.0 * 1024.0)
        return if (mb >= 1.0) {
            String.format(Locale.US, "%.1f MB", mb)
        } else {
            val kb = bytes / 1024.0
            String.format(Locale.US, "%.0f KB", kb)
        }
    }

    private fun fetchJsonObject(url: String): JSONObject? {
        return try {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 7000
                readTimeout = 7000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "ChiaNhanh-Android/${BuildConfig.VERSION_NAME}")
            }
            try {
                if (conn.responseCode != 200) return null
                val raw = conn.inputStream.bufferedReader().use { it.readText() }
                JSONObject(raw)
            } finally {
                conn.disconnect()
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun fetchFirstReleaseFromList(url: String): JSONObject? {
        return try {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 7000
                readTimeout = 7000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "ChiaNhanh-Android/${BuildConfig.VERSION_NAME}")
            }
            try {
                if (conn.responseCode != 200) return null
                val raw = conn.inputStream.bufferedReader().use { it.readText() }
                val arr = JSONArray(raw)
                if (arr.length() > 0) arr.optJSONObject(0) else null
            } finally {
                conn.disconnect()
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun sanitizeReleaseNotes(body: String): String {
        if (body.isBlank()) return ""
        val lines = body.lines()
            .map { it.trim() }
            .filter {
                it.isNotEmpty() &&
                    !it.startsWith("```") &&
                    !it.startsWith("SHA-256") &&
                    !it.startsWith("- **Commit**") &&
                    !it.startsWith("- **SHA-256") &&
                    !it.matches(Regex("^[0-9A-Fa-f:]{20,}$"))
            }
            .map { line ->
                line.removePrefix("## ")
                    .removePrefix("### ")
                    .replace("**", "")
                    .replace("`", "")
            }
            .take(6)
        return lines.joinToString("\n")
    }

    private fun isNewer(remote: String, current: String): Boolean {
        val r = remote.split(".").map { it.filter(Char::isDigit).toIntOrNull() ?: 0 }
        val c = current.split(".").map { it.filter(Char::isDigit).toIntOrNull() ?: 0 }
        val maxLen = maxOf(r.size, c.size)
        for (i in 0 until maxLen) {
            val rv = r.getOrElse(i) { 0 }
            val cv = c.getOrElse(i) { 0 }
            if (rv != cv) return rv > cv
        }
        return false
    }
}
