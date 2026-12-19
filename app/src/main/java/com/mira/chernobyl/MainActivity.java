package com.mira.chernobyl;

import android.app.Activity;
import android.annotation.SuppressLint;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private static final String GAME_URL = "file:///android_asset/index.html";
    private static final String STATE_WEBVIEW = "chernobyl.webview.state";
    private WebView gameView;
    private FrameLayout root;
    private boolean destroyed;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        configureWindow();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(9, 11, 10));
        setContentView(root);

        gameView = new WebView(this);
        gameView.setBackgroundColor(Color.rgb(9, 11, 10));
        gameView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        WebSettings settings = gameView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
        settings.setLoadsImagesAutomatically(true);
        settings.setBlockNetworkLoads(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.setSafeBrowsingEnabled(true);

        gameView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        gameView.setWebViewClient(new GameWebViewClient());
        if (BuildConfig.DEBUG) {
            gameView.setWebChromeClient(new WebChromeClient() {
                @Override public boolean onConsoleMessage(ConsoleMessage message) {
                    android.util.Log.d("CHERNOBYL_WEB", message.message()
                            + " -- line " + message.lineNumber() + " (" + message.sourceId() + ")");
                    return true;
                }
            });
        } else {
            gameView.setWebChromeClient(null);
        }

        root.addView(gameView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        boolean restored = false;
        if (savedInstanceState != null) {
            Bundle webState = savedInstanceState.getBundle(STATE_WEBVIEW);
            if (webState != null) restored = gameView.restoreState(webState) != null;
        }
        if (!restored) gameView.loadUrl(GAME_URL);
    }

    private void configureWindow() {
        Window window = getWindow();
        window.setStatusBarColor(Color.BLACK);
        window.setNavigationBarColor(Color.BLACK);
        enterImmersiveMode();
    }

    private void enterImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        if (gameView != null) {
            Bundle webState = new Bundle();
            gameView.saveState(webState);
            outState.putBundle(STATE_WEBVIEW, webState);
        }
        super.onSaveInstanceState(outState);
    }

    @Override protected void onResume() {
        super.onResume();
        if (gameView != null) {
            gameView.onResume();
            gameView.evaluateJavascript(
                    "window.GameApp && window.GameApp.onNativeResume && window.GameApp.onNativeResume();", null);
        }
        enterImmersiveMode();
    }

    @Override protected void onPause() {
        if (gameView != null) {
            gameView.evaluateJavascript(
                    "window.GameApp && window.GameApp.onNativePause && window.GameApp.onNativePause();", null);
            gameView.onPause();
        }
        super.onPause();
    }

    @Override public void onBackPressed() {
        if (gameView != null && gameView.canGoBack()) {
            gameView.goBack();
            return;
        }
        if (gameView != null) {
            gameView.evaluateJavascript(
                    "(window.GameApp && window.GameApp.onAndroidBack) ? "
                    + "String(window.GameApp.onAndroidBack()) : 'false';",
                    value -> {
                        if (!destroyed && (value == null || "false".equals(value)
                                || "\"false\"".equals(value) || "null".equals(value))) finish();
                    });
        } else finish();
    }

    private void showLoadError(String message) {
        if (isFinishing() || destroyed) return;
        TextView error = new TextView(this);
        error.setTextColor(Color.WHITE);
        error.setTextSize(15);
        error.setPadding(28, 28, 28, 28);
        error.setText("Не удалось открыть игровые файлы.\n\n" + message
                + "\n\nПроверьте, что index.html и локальные ресурсы включены в APK.");
        root.removeAllViews();
        root.addView(error, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private final class GameWebViewClient extends WebViewClient {
        @Override public android.webkit.WebResourceResponse shouldInterceptRequest(
                WebView view, WebResourceRequest request) {
            String scheme = request.getUrl().getScheme();
            if ("file".equalsIgnoreCase(scheme) || "data".equalsIgnoreCase(scheme)
                    || "blob".equalsIgnoreCase(scheme)
                    || "about".equalsIgnoreCase(scheme)) {
                return super.shouldInterceptRequest(view, request);
            }
            if ("https".equalsIgnoreCase(scheme) && "GET".equalsIgnoreCase(request.getMethod())) {
                return super.shouldInterceptRequest(view, request);
            }
            return new android.webkit.WebResourceResponse(
                    "text/plain", "UTF-8", 403, "Blocked", null,
                    new java.io.ByteArrayInputStream("Only HTTPS GET asset requests are allowed".getBytes()));
        }
        @Override public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.evaluateJavascript(
                    "window.GameApp && window.GameApp.onNativeReady && window.GameApp.onNativeReady();", null);
        }
        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request.isForMainFrame()) {
                String description = error.getDescription() == null
                        ? "Неизвестная ошибка" : error.getDescription().toString();
                showLoadError("Код " + error.getErrorCode() + ": " + description);
            }
        }
        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            showLoadError("Графический процесс WebView завершился. Закройте и снова запустите приложение.");
            return true;
        }
    }

    public final class AndroidBridge {
        @JavascriptInterface public void requestExit() { runOnUiThread(() -> finish()); }
        @JavascriptInterface public String getPlatform() { return "android"; }
        @JavascriptInterface public int getApiLevel() { return Build.VERSION.SDK_INT; }
    }

    @Override protected void onDestroy() {
        destroyed = true;
        if (gameView != null) {
            gameView.stopLoading();
            gameView.removeJavascriptInterface("AndroidBridge");
            gameView.removeAllViews();
            gameView.destroy();
            gameView = null;
        }
        super.onDestroy();
    }
}
