package io.github.avogardo6.rainwindow;

import android.app.Activity;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private WebView page;
    private FrameLayout root;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xff0b111b);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets p = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(p.left, p.top, p.right, p.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        openPage();
    }

    private void openPage() {
        page = new WebView(this);
        page.setBackgroundColor(0xff0b111b);
        WebSettings settings = page.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !HOME.equals(req.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (req.isForMainFrame() && "GET".equals(req.getMethod()) && HOME.equals(req.getUrl().toString())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                            Collections.singletonMap("Cache-Control", "no-store"), getAssets().open("index.html"));
                    } catch (IOException ignored) { /* Fail closed. */ }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!HOME.equals(url)) return;
                view.evaluateJavascript("document.getElementById('full').hidden=true;"
                    + "document.getElementById('storageHint').textContent='仅统计完成的专注，保存在本机。';"
                    + "document.getElementById('travelHint').textContent='轻点画面跳过';", null);
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view);
                view.destroy();
                if (view == page) {
                    page = null;
                    if (!isFinishing() && !isDestroyed()) {
                        if (detail.didCrash()) finish();
                        else openPage();
                    }
                }
                return true;
            }
        });
        root.addView(page, new FrameLayout.LayoutParams(-1, -1));
        page.loadUrl(HOME);
    }

    @Override public void onBackPressed() { back(); }

    private void back() {
        if (page == null) { finish(); return; }
        WebView active = page;
        active.evaluateJavascript("(()=>{if(!window.closePanel)return false;"
            + "if($('confirm').open)$('confirm').close();"
            + "else if(panel)closePanel(true);else if($('controls').inert)hide(false);"
            + "else if(!$('voyage').hidden)voyage.cancel();else return false;return true})()",
            handled -> { if (page == active && !"true".equals(handled)) moveTaskToBack(true); });
    }

    @Override protected void onResume() {
        super.onResume();
        if (page != null) {
            page.onResume();
            page.evaluateJavascript("if(window.tick){tick();cue.update(Date.now());refreshNotice()}", null);
        }
    }

    @Override protected void onPause() {
        if (page != null) page.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (page != null) {
            root.removeView(page);
            page.destroy();
            page = null;
        }
        super.onDestroy();
    }
}
