package io.github.h0623dev.diceknights;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;

/**
 * 굴려라 기사단. 게임 파일을 앱 안에 담아 두고(assets/www) 전체 화면 웹뷰로 엽니다 [제안 2026-12-31].
 * - 주소는 공개 사이트와 같게 둠: 기록(웹뷰 저장소)과 온라인 서버 허용 주소가 그대로 이어짐
 * - 첫 화면(index.html)은 인터넷에서 먼저 받아 늘 새 버전, 인터넷이 없으면 앱에 담긴 것
 * - 그림·코드는 이름에 해시가 붙어 있어, 앱에 같은 이름이 있으면 앱 것을 쓰고 없으면 인터넷에서 받음
 */
public class MainActivity extends Activity {
    private static final String HOST = "h0623-dev.github.io";
    private static final String ROOT = "/dice-board-rpg/";
    private static final String HOME = "https://" + HOST + ROOT;
    private WebView web;
    /** 인터넷에서 첫 화면을 못 받았음: 이번에는 앱에 담긴 것으로 */
    private boolean local;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        w.getDecorView().setBackgroundColor(Color.rgb(28, 19, 12));
        open(saved);
    }

    private void open(Bundle saved) {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(28, 19, 12));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " DiceKnightsApp/1.0");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Client());
        setContentView(web);
        keepAboveKeyboard();
        hideBars();
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(openUrl(getIntent()));
    }

    /** 안드로이드 15부터는 자판이 화면을 밀어 올리지 않으므로, 자판 높이만큼 게임을 줄임 */
    private void keepAboveKeyboard() {
        if (Build.VERSION.SDK_INT < 30) return;
        web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                Insets ime = in.getInsets(WindowInsets.Type.ime());
                View parent = (View) v.getParent();
                if (parent != null) parent.setPadding(0, 0, 0, ime.bottom);
                return v.onApplyWindowInsets(in);
            }
        });
    }

    private boolean online() {
        ConnectivityManager m = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkInfo n = m == null ? null : m.getActiveNetworkInfo();
        return n != null && n.isConnected();
    }

    private static boolean ours(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(ROOT);
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        if (path.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    /** 앱에 담긴 파일. 없으면 null (웹뷰가 인터넷에서 받음) */
    private WebResourceResponse packed(String path) {
        try {
            String type = mime(path);
            boolean words = type.startsWith("text/") || type.endsWith("json");
            return new WebResourceResponse(type, words ? "utf-8" : null, getAssets().open("www/" + path));
        } catch (IOException missing) {
            return null;
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!"GET".equals(r.getMethod()) || !ours(u)) return null;
            String path = u.getPath().substring(ROOT.length());
            // 화면 자체는 인터넷 먼저. 끊겼거나 못 받았으면 앱에 담긴 것
            if (r.isForMainFrame()) return local || !online() ? packed("index.html") : null;
            return path.startsWith("assets/") || path.startsWith("icons/") ? packed(path) : null;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest r, WebResourceError e) {
            fallback(r);
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest r, WebResourceResponse res) {
            fallback(r);
        }

        /** 첫 화면을 못 받으면 브라우저 오류 화면 대신 앱에 담긴 게임을 엶 (한 번만) */
        private void fallback(WebResourceRequest r) {
            if (!r.isForMainFrame() || local) return;
            local = true;
            web.post(new Runnable() {
                @Override
                public void run() {
                    web.loadUrl(HOME);
                }
            });
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (ours(u)) return false;
            // 다른 주소(공유한 링크 등)는 휴대폰 브라우저로
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (RuntimeException ignored) {
                // 열 수 있는 앱이 없음
            }
            return true;
        }

        /** 메모리가 모자라 화면이 죽었을 때: 앱까지 꺼지지 않게 새로 엶. 하던 판은 저장돼 있음 */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            view.destroy();
            open(null);
            return true;
        }
    }

    /** 초대·다시보기 공유 주소 같은 우리 사이트 링크로 열렸으면 그 주소로 */
    private String openUrl(Intent i) {
        Uri u = i == null ? null : i.getData();
        return u != null && ours(u) ? u.toString() : HOME;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (i != null && i.getData() != null && ours(i.getData())) web.loadUrl(openUrl(i));
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (code != KeyEvent.KEYCODE_BACK) return super.onKeyDown(code, e);
        // 게임에 먼저 물어봄: 창 닫기·이전 화면은 게임이 처리 (true), 처음 화면에서 두 번째 누르면 false → 앱을 뒤로 보냄
        web.evaluateJavascript("(function(){try{return window.dbrBack?String(window.dbrBack()):'none'}catch(x){return 'none'}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String r) {
                if (r != null && r.contains("true")) return;
                if (r != null && r.contains("none") && web.canGoBack()) {
                    web.goBack();
                    return;
                }
                moveTaskToBack(true);
            }
        });
        return true;
    }
}
