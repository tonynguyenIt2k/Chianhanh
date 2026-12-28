package app.chianhanh.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.browser.customtabs.CustomTabsIntent;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

/**
 * Self-contained fullscreen native Android Activity for ChiaNhanh.
 * Serves the bundled Vite web app directly from APK assets via WebViewAssetLoader
 * (zero 404s, instant cold start, full offline support), supports Home Screen Widget
 * deep links, dynamic light/dark system bars, and Chrome Custom Tab Google Sign-In.
 */
public class MainActivity extends Activity {

    public static final String LOCAL_HOST = "appassets.androidplatform.net";
    public static final String LOCAL_BASE_URL = "https://" + LOCAL_HOST + "/assets/www/index.html";

    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private View splashOverlay;
    private View errorOverlay;
    private String publicBaseUrl;
    private String allowedPublicHost;
    private boolean pageLoadedOnce = false;
    private boolean hadMainFrameError = false;
    private String pendingIdToken = null;
    private String pendingAccessToken = null;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        publicBaseUrl = getString(R.string.launch_url);
        allowedPublicHost = getString(R.string.host_name);

        assetLoader = new WebViewAssetLoader.Builder()
            .setDomain(LOCAL_HOST)
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();

        boolean systemDark = isSystemDarkMode();
        applySystemBarTheme(systemDark);

        FrameLayout root = new FrameLayout(this);
        root.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        root.setBackgroundColor(systemDark ? Color.parseColor("#16121C") : Color.parseColor("#FFF9F5"));

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        webView.setBackgroundColor(systemDark ? Color.parseColor("#16121C") : Color.parseColor("#FFF9F5"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new ChiaNhanhBridge(), "ChiaNhanhAndroid");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request != null && request.getUrl() != null) {
                    WebResourceResponse intercepted = assetLoader.shouldInterceptRequest(request.getUrl());
                    if (intercepted != null) {
                        return intercepted;
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                String urlStr = uri.toString();

                if ("chianhanh".equals(scheme)) {
                    handleAuthCallbackUri(uri);
                    return true;
                }

                if (urlStr.toLowerCase().endsWith(".apk")) {
                    openExternally(uri);
                    return true;
                }

                if ("http".equals(scheme) || "https".equals(scheme)) {
                    String host = uri.getHost() != null ? uri.getHost() : "";
                    if (host.equalsIgnoreCase(LOCAL_HOST)) {
                        return false;
                    }
                    if (host.equalsIgnoreCase(allowedPublicHost)) {
                        loadAppUrl(mapToBundledUrl(uri));
                        return true;
                    }
                    openExternally(uri);
                    return true;
                }

                openExternally(uri);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!hadMainFrameError) {
                    pageLoadedOnce = true;
                    hideSplash();
                    if (errorOverlay != null) {
                        errorOverlay.setVisibility(View.GONE);
                    }
                    deliverPendingAuthToWeb();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    hadMainFrameError = true;
                    hideSplash();
                    if (errorOverlay != null) {
                        errorOverlay.setVisibility(View.VISIBLE);
                    }
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request != null && request.isForMainFrame() && errorResponse != null && errorResponse.getStatusCode() >= 400) {
                    hadMainFrameError = true;
                    hideSplash();
                    if (errorOverlay != null) {
                        errorOverlay.setVisibility(View.VISIBLE);
                    }
                }
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                openExternally(Uri.parse(url));
            }
        });

        splashOverlay = createSplashView(systemDark);
        errorOverlay = createErrorView(systemDark);
        errorOverlay.setVisibility(View.GONE);

        root.addView(webView);
        root.addView(errorOverlay);
        root.addView(splashOverlay);

        setContentView(root);

        String initialUrl = resolveLaunchUrl(getIntent());
        loadAppUrl(initialUrl);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;

        if ("chianhanh".equalsIgnoreCase(data.getScheme()) && "auth-callback".equalsIgnoreCase(data.getHost())) {
            handleAuthCallbackUri(data);
            return;
        }

        if ("https".equalsIgnoreCase(data.getScheme()) || "http".equalsIgnoreCase(data.getScheme())) {
            String host = data.getHost() != null ? data.getHost() : "";
            if (host.equalsIgnoreCase(LOCAL_HOST) || host.equalsIgnoreCase(allowedPublicHost)) {
                loadAppUrl(mapToBundledUrl(data));
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    private String mapToBundledUrl(Uri incoming) {
        if (incoming == null) return LOCAL_BASE_URL;
        String query = incoming.getEncodedQuery();
        if (query != null && !query.isEmpty()) {
            return LOCAL_BASE_URL + "?" + query;
        }
        return LOCAL_BASE_URL;
    }

    private String resolveLaunchUrl(Intent intent) {
        if (intent != null && intent.getData() != null) {
            Uri data = intent.getData();
            if ("chianhanh".equalsIgnoreCase(data.getScheme()) && "auth-callback".equalsIgnoreCase(data.getHost())) {
                handleAuthCallbackUri(data);
                return LOCAL_BASE_URL;
            }
            if ("https".equalsIgnoreCase(data.getScheme()) || "http".equalsIgnoreCase(data.getScheme())) {
                String host = data.getHost() != null ? data.getHost() : "";
                if (host.equalsIgnoreCase(LOCAL_HOST) || host.equalsIgnoreCase(allowedPublicHost)) {
                    return mapToBundledUrl(data);
                }
            }
        }
        return LOCAL_BASE_URL;
    }

    private void loadAppUrl(String url) {
        hadMainFrameError = false;
        if (errorOverlay != null) {
            errorOverlay.setVisibility(View.GONE);
        }
        if (webView != null) {
            webView.loadUrl(url);
        }
    }

    private void hideSplash() {
        if (splashOverlay != null && splashOverlay.getVisibility() == View.VISIBLE) {
            splashOverlay.animate()
                .alpha(0f)
                .setDuration(220)
                .withEndAction(() -> splashOverlay.setVisibility(View.GONE))
                .start();
        }
    }

    private void handleAuthCallbackUri(Uri uri) {
        String fragment = uri.getEncodedFragment();
        String querySource = (fragment != null && !fragment.isEmpty()) ? fragment : uri.getEncodedQuery();
        if (querySource == null || querySource.isEmpty()) return;

        Uri parsed = Uri.parse("https://callback.local/?" + querySource);
        String idToken = parsed.getQueryParameter("id_token");
        String accessToken = parsed.getQueryParameter("access_token");

        if ((idToken != null && !idToken.isEmpty()) || (accessToken != null && !accessToken.isEmpty())) {
            pendingIdToken = idToken != null ? idToken : "";
            pendingAccessToken = accessToken != null ? accessToken : "";
            deliverPendingAuthToWeb();
        }
    }

    private void deliverPendingAuthToWeb() {
        if (!pageLoadedOnce || webView == null) return;
        if (pendingIdToken == null && pendingAccessToken == null) return;

        final String idToken = pendingIdToken != null ? pendingIdToken : "";
        final String accessToken = pendingAccessToken != null ? pendingAccessToken : "";

        final String js = "(function(){ if (window.__onChiaNhanhNativeAuth) { window.__onChiaNhanhNativeAuth("
            + JSONObject.quote(idToken) + ", " + JSONObject.quote(accessToken) + "); return 'ok'; } return 'wait'; })()";
        webView.post(() -> webView.evaluateJavascript(js, value -> {
            if (value != null && value.contains("ok")) {
                pendingIdToken = null;
                pendingAccessToken = null;
            }
        }));
    }

    private void openExternally(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {
            // Ignore if no handler exists
        }
    }

    private boolean isSystemDarkMode() {
        int nightModeFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightModeFlags == Configuration.UI_MODE_NIGHT_YES;
    }

    @SuppressWarnings("deprecation")
    private void applySystemBarTheme(boolean isDark) {
        Window window = getWindow();
        if (window == null) return;
        int bgColor = isDark ? Color.parseColor("#16121C") : Color.parseColor("#FFF9F5");
        window.setStatusBarColor(bgColor);
        window.setNavigationBarColor(bgColor);

        View decorView = window.getDecorView();
        int flags = decorView.getSystemUiVisibility();
        if (isDark) {
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        } else {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        }
        decorView.setSystemUiVisibility(flags);
    }

    private int dp(int value) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(value * density);
    }

    private View createSplashView(boolean isDark) {
        LinearLayout container = new LinearLayout(this);
        container.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER);
        container.setBackgroundColor(isDark ? Color.parseColor("#16121C") : Color.parseColor("#FFF9F5"));

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher);
        LinearLayout.LayoutParams iconParams = new LinearLayout.LayoutParams(dp(84), dp(84));
        icon.setLayoutParams(iconParams);

        TextView title = new TextView(this);
        title.setText(R.string.app_name);
        title.setTextSize(22f);
        title.setTextColor(isDark ? Color.parseColor("#FFF8FB") : Color.parseColor("#2D2235"));
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        titleParams.topMargin = dp(16);
        title.setLayoutParams(titleParams);

        TextView sub = new TextView(this);
        sub.setText(R.string.widget_subtitle);
        sub.setTextSize(13f);
        sub.setTextColor(isDark ? Color.parseColor("#B4A3C8") : Color.parseColor("#847292"));
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        subParams.topMargin = dp(6);
        sub.setLayoutParams(subParams);

        container.addView(icon);
        container.addView(title);
        container.addView(sub);
        return container;
    }

    private View createErrorView(boolean isDark) {
        LinearLayout container = new LinearLayout(this);
        container.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER);
        container.setPadding(dp(28), dp(28), dp(28), dp(28));
        container.setBackgroundColor(isDark ? Color.parseColor("#16121C") : Color.parseColor("#FFF9F5"));

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher);
        icon.setLayoutParams(new LinearLayout.LayoutParams(dp(64), dp(64)));

        TextView heading = new TextView(this);
        heading.setText("Không thể tải ứng dụng");
        heading.setTextSize(18f);
        heading.setTextColor(isDark ? Color.parseColor("#FFF8FB") : Color.parseColor("#2D2235"));
        heading.setTypeface(heading.getTypeface(), android.graphics.Typeface.BOLD);
        heading.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        hParams.topMargin = dp(16);
        heading.setLayoutParams(hParams);

        TextView desc = new TextView(this);
        desc.setText("Vui lòng nhấn thử lại để tải lại giao diện ChiaNhanh.");
        desc.setTextSize(14f);
        desc.setTextColor(isDark ? Color.parseColor("#B4A3C8") : Color.parseColor("#847292"));
        desc.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams dParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        dParams.topMargin = dp(8);
        desc.setLayoutParams(dParams);

        Button retryBtn = new Button(this);
        retryBtn.setText("Thử tải lại");
        retryBtn.setAllCaps(false);
        retryBtn.setTextColor(Color.WHITE);
        retryBtn.setBackgroundResource(R.drawable.widget_btn_primary);
        retryBtn.setPadding(dp(28), dp(10), dp(28), dp(10));
        LinearLayout.LayoutParams bParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        bParams.topMargin = dp(20);
        retryBtn.setLayoutParams(bParams);
        retryBtn.setOnClickListener(v -> loadAppUrl(LOCAL_BASE_URL));

        container.addView(icon);
        container.addView(heading);
        container.addView(desc);
        container.addView(retryBtn);
        return container;
    }

    private final class ChiaNhanhBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public String getPublicBaseUrl() {
            return publicBaseUrl != null ? publicBaseUrl : "";
        }

        @JavascriptInterface
        public String consumePendingAuth() {
            if (pendingIdToken == null && pendingAccessToken == null) {
                return "";
            }
            try {
                JSONObject obj = new JSONObject();
                obj.put("idToken", pendingIdToken != null ? pendingIdToken : "");
                obj.put("accessToken", pendingAccessToken != null ? pendingAccessToken : "");
                pendingIdToken = null;
                pendingAccessToken = null;
                return obj.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void startGoogleAuth(final String authUrl) {
            runOnUiThread(() -> {
                try {
                    CustomTabsIntent.Builder builder = new CustomTabsIntent.Builder();
                    builder.setShowTitle(true);
                    CustomTabsIntent customTabsIntent = builder.build();
                    customTabsIntent.launchUrl(MainActivity.this, Uri.parse(authUrl));
                } catch (Exception e) {
                    openExternally(Uri.parse(authUrl));
                }
            });
        }

        @JavascriptInterface
        public void setSystemBars(final boolean isDark) {
            runOnUiThread(() -> {
                applySystemBarTheme(isDark);
                if (webView != null) {
                    webView.setBackgroundColor(isDark ? Color.parseColor("#16121C") : Color.parseColor("#FFF9F5"));
                }
            });
        }

        @JavascriptInterface
        public void shareText(final String title, final String text) {
            runOnUiThread(() -> {
                try {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    if (title != null && !title.isEmpty()) {
                        sendIntent.putExtra(Intent.EXTRA_SUBJECT, title);
                    }
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(sendIntent, "Chia sẻ ChiaNhanh"));
                } catch (Exception ignored) {
                    // Ignore share errors
                }
            });
        }
    }
}
