package io.github.h0623dev.diceknights;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** 굴려라 기사단: 공개 사이트를 전체 화면 웹뷰로 엽니다. 게임은 사이트에서 오므로 배포하면 앱도 새 버전이 됩니다. */
public class MainActivity extends Activity {
    private static final String HOME = "https://h0623-dev.github.io/dice-board-rpg/";
    private static final String HOST = "h0623-dev.github.io";
    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        w.setStatusBarColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(26, 16, 9));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " DiceKnightsApp/0.2");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/dice-board-rpg")) return false;
                // 다른 주소(공유한 링크 등)는 휴대폰 브라우저로
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) {
                }
                return true;
            }
        });
        setContentView(web);
        hideBars();
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(openUrl(getIntent()));
    }

    /** 다시보기 공유 주소 같은 우리 사이트 링크로 열렸으면 그 주소로 */
    private String openUrl(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u != null && HOST.equals(u.getHost())) return u.toString();
        return HOME;
    }

    private void hideBars() {
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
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
