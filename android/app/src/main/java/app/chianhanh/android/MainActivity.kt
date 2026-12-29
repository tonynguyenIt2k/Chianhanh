package app.chianhanh.android

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.browser.customtabs.CustomTabsIntent
import app.chianhanh.android.ui.ChiaNhanhApp
import app.chianhanh.android.ui.ChiaNhanhViewModel
import app.chianhanh.android.util.NativeNotificationHelper

class MainActivity : ComponentActivity() {

    private val viewModel: ChiaNhanhViewModel by viewModels()

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                viewModel.showMessage("Đã cấp quyền thông báo native Android")
            } else {
                viewModel.showMessage("Bạn có thể bật thông báo trong Cài đặt ứng dụng")
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        NativeNotificationHelper.ensureChannel(this)
        requestNotificationPermissionIfNeeded()

        handleIncomingIntent(intent)

        setContent {
            ChiaNhanhApp(
                viewModel = viewModel,
                onLaunchGoogleSignIn = { launchGoogleSignIn() },
                onRequestNotificationPermission = { requestNotificationPermissionIfNeeded() },
                onThemeChanged = { isDark ->
                    enableEdgeToEdge(
                        statusBarStyle = if (isDark) {
                            SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                        } else {
                            SystemBarStyle.light(
                                android.graphics.Color.TRANSPARENT,
                                android.graphics.Color.TRANSPARENT
                            )
                        },
                        navigationBarStyle = if (isDark) {
                            SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                        } else {
                            SystemBarStyle.light(
                                android.graphics.Color.TRANSPARENT,
                                android.graphics.Color.TRANSPARENT
                            )
                        }
                    )
                }
            )
        }
    }

    override fun onResume() {
        super.onResume()
        viewModel.onAppResumed()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun launchGoogleSignIn() {
        val url = "${BuildConfig.APP_URL}/?native_auth=1"
        try {
            val customTabs = CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
            customTabs.launchUrl(this, Uri.parse(url))
        } catch (_: Throwable) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (_: Throwable) {
                viewModel.showMessage("Không tìm thấy trình duyệt để đăng nhập Google")
            }
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !NativeNotificationHelper.hasPermission(this)
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val data = intent?.data ?: return
        val scheme = data.scheme ?: return
        val host = data.host ?: ""

        if (scheme == "chianhanh" && host == "auth-callback") {
            val fragment = data.fragment.orEmpty()
            val params = parseUrlParams(fragment.ifBlank { data.encodedQuery.orEmpty() })
            val idToken = params["id_token"]
            val accessToken = params["access_token"]
            viewModel.handleGoogleAuthCallback(idToken, accessToken)
            return
        }

        if (scheme == "chianhanh" && host == "open") {
            val mode = data.getQueryParameter("mode")
            val action = data.getQueryParameter("action")
            val groupId = data.getQueryParameter("groupId")
            val ledgerId = data.getQueryParameter("ledgerId")
            val matchId = data.getQueryParameter("matchId")
            viewModel.handleDeepLink(mode, action, groupId, ledgerId, matchId)
        }
    }

    private fun parseUrlParams(raw: String): Map<String, String> {
        if (raw.isBlank()) return emptyMap()
        val result = mutableMapOf<String, String>()
        for (pair in raw.split("&")) {
            val idx = pair.indexOf('=')
            if (idx > 0) {
                val key = Uri.decode(pair.substring(0, idx))
                val value = Uri.decode(pair.substring(idx + 1))
                result[key] = value
            }
        }
        return result
    }
}
