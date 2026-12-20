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
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private static final String GAME_URL = "file:///android_asset/index.html";
    private static final String STATE_WEBVIEW = "chernobyl.webview.state";
    private static final int BACKGROUND_COLOR = Color.rgb(9, 11, 10);

    private WebView gameView;
    private FrameLayout root;
    private boolean destroyed;
    private boolean showingRecovery;
    private Object backCallback;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        configureWindow();
        root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND_COLOR);
        setContentView(root);

        Bundle webState = savedInstanceState == null ? null : savedInstanceState.getBundle(STATE_WEBVIEW);
        createGameView(webState);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            backCallback = Android13Back.register(this, this::handleBackPressed);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createGameView(Bundle savedState) {
        if (destroyed || root == null) return;
        if (gameView != null) destroyGameView();

        WebView view = new WebView(this);
        gameView = view;
        view.setBackgroundColor(BACKGROUND_COLOR);
        view.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
        settings.setLoadsImagesAutomatically(true);
        settings.setBlockNetworkLoads(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        view.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        view.setWebViewClient(Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Api26GameWebViewClient() : new GameWebViewClient());
        if (BuildConfig.DEBUG) {
            view.setWebChromeClient(new WebChromeClient() {
                @Override public boolean onConsoleMessage(ConsoleMessage message) {
                    android.util.Log.d("CHERNOBYL_WEB", message.message()
                            + " -- line " + message.lineNumber() + " (" + message.sourceId() + ")");
                    return true;
                }
            });
        } else {
            view.setWebChromeClient(null);
        }

        root.removeAllViews();
        root.addView(view, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        boolean restored = false;
        if (savedState != null) {
            try {
                restored = view.restoreState(savedState) != null;
            } catch (RuntimeException error) {
                android.util.Log.w("CHERNOBYL_WEB", "WebView state restore failed; loading fresh game", error);
            }
        }
        if (!restored) view.loadUrl(GAME_URL);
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

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterImmersiveMode();
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        if (gameView != null) {
            Bundle webState = new Bundle();
            try {
                gameView.saveState(webState);
                outState.putBundle(STATE_WEBVIEW, webState);
            } catch (RuntimeException error) {
                android.util.Log.w("CHERNOBYL_WEB", "WebView state save failed", error);
            }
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

    private void handleBackPressed() {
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
        } else {
            finish();
        }
    }

    @Override public void onBackPressed() {
        handleBackPressed();
    }

    private void showLoadError(String message) {
        if (isFinishing() || destroyed || root == null) return;
        showingRecovery = true;
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(android.view.Gravity.CENTER_VERTICAL);
        panel.setPadding(32, 32, 32, 32);
        panel.setBackgroundColor(BACKGROUND_COLOR);

        TextView error = new TextView(this);
        error.setTextColor(Color.WHITE);
        error.setTextSize(16);
        error.setText("Не удалось запустить игру.\n\n" + message
                + "\n\nИгровые файлы должны находиться внутри APK. Сеть в игре отключена.");
        panel.addView(error, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        Button retry = new Button(this);
        retry.setText("ПЕРЕЗАПУСТИТЬ ИГРУ");
        retry.setOnClickListener(v -> {
            showingRecovery = false;
            createGameView(null);
        });
        panel.addView(retry, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        Button exit = new Button(this);
        exit.setText("ВЫЙТИ");
        exit.setOnClickListener(v -> finish());
        panel.addView(exit, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        root.removeAllViews();
        root.addView(panel, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void destroyGameView() {
        WebView old = gameView;
        gameView = null;
        if (old == null) return;
        old.stopLoading();
        old.removeJavascriptInterface("AndroidBridge");
        old.setWebChromeClient(null);
        old.setWebViewClient(null);
        old.removeAllViews();
        old.destroy();
    }

    private boolean isAllowedLocalUrl(android.net.Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        if ("about".equalsIgnoreCase(scheme)) return "blank".equalsIgnoreCase(uri.getSchemeSpecificPart());
        if ("file".equalsIgnoreCase(scheme)) {
            String path = uri.getPath();
            return path != null && path.startsWith("/android_asset/");
        }
        return false;
    }

    private final class GameWebViewClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !isAllowedLocalUrl(request.getUrl());
        }

        @Override public android.webkit.WebResourceResponse shouldInterceptRequest(
                WebView view, WebResourceRequest request) {
            android.net.Uri uri = request.getUrl();
            String scheme = uri.getScheme();
            if (("file".equalsIgnoreCase(scheme) && isAllowedLocalUrl(uri))
                    || "data".equalsIgnoreCase(scheme) || "blob".equalsIgnoreCase(scheme)
                    || ("about".equalsIgnoreCase(scheme) && isAllowedLocalUrl(uri))) {
                return super.shouldInterceptRequest(view, request);
            }
            android.util.Log.w("CHERNOBYL_WEB", "Blocked non-local request: " + request.getUrl());
            return new android.webkit.WebResourceResponse(
                    "text/plain", "UTF-8", 403, "Blocked", null,
                    new java.io.ByteArrayInputStream(
                            "Only bundled local assets are allowed".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        }

        @Override public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            view.evaluateJavascript(
                    "window.GameApp && window.GameApp.onNativeReady && window.GameApp.onNativeReady();", null);
        }

        @Override public void onReceivedError(
                WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request.isForMainFrame()) {
                String description = error.getDescription() == null
                        ? "Неизвестная ошибка" : error.getDescription().toString();
                showLoadError("Код " + error.getErrorCode() + ": " + description);
            }
        }

    }

    // Isolated so Android 7.0–7.1 never has to resolve API 26 renderer classes.
    @android.annotation.TargetApi(Build.VERSION_CODES.O)
    private final class Api26GameWebViewClient extends GameWebViewClient {
        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            String reason = detail.didCrash()
                    ? "Графический процесс WebView аварийно завершился."
                    : "Android завершил графический процесс WebView из-за нехватки ресурсов.";
            android.util.Log.e("CHERNOBYL_WEB", reason + " rendererPriority=" + detail.rendererPriorityAtExit());
            runOnUiThread(() -> {
                if (gameView == view) {
                    destroyGameView();
                    showLoadError(reason + " Можно перезапустить игру.");
                }
            });
            return true;
        }
    }

    @android.annotation.TargetApi(Build.VERSION_CODES.TIRAMISU)
    private static final class Android13Back {
        static Object register(Activity activity, Runnable action) {
            android.window.OnBackInvokedCallback callback = action::run;
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback);
            return callback;
        }

        static void unregister(Activity activity, Object callback) {
            if (callback instanceof android.window.OnBackInvokedCallback) {
                activity.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(
                        (android.window.OnBackInvokedCallback) callback);
            }
        }
    }

    public final class AndroidBridge {
        @JavascriptInterface public void requestExit() { runOnUiThread(() -> finish()); }
        @JavascriptInterface public String getPlatform() { return "android"; }
        @JavascriptInterface public int getApiLevel() { return Build.VERSION.SDK_INT; }
        @JavascriptInterface public boolean isDebugBuild() { return BuildConfig.DEBUG; }
    }

    @Override protected void onDestroy() {
        destroyed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && backCallback != null) {
            Android13Back.unregister(this, backCallback);
            backCallback = null;
        }
        destroyGameView();
        super.onDestroy();
    }
}
