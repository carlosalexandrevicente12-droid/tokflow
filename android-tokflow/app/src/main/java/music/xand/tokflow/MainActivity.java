package music.xand.tokflow;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.util.Collections;

public final class MainActivity extends Activity {
    private static final int REQUEST_TIKTOK_BROWSER = 4102;
    private static final String APP_ASSET_HOST = "appassets.androidplatform.net";

    private WebView radar;
    private WebViewAssetLoader assetLoader;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(8, 13, 22));
        getWindow().setNavigationBarColor(Color.rgb(8, 13, 22));

        radar = new WebView(this);
        WebSettings settings = radar.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        radar.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isAppAsset(uri)) {
                    return false;
                }
                if (TikTokBrowserActivity.isTikTokUrl(uri.toString())) {
                    openTikTokInternal(uri.toString());
                    return true;
                }
                return true;
            }
        });
        radar.setWebChromeClient(new WebChromeClient());
        setContentView(radar);

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                    radar,
                    "TokFlowNative",
                    Collections.singleton("https://" + APP_ASSET_HOST),
                    (WebView view, WebMessageCompat message, Uri sourceOrigin,
                     boolean isMainFrame, JavaScriptReplyProxy replyProxy) -> {
                        if (!isMainFrame || !isAppOrigin(sourceOrigin)) {
                            return;
                        }
                        try {
                            JSONObject payload = new JSONObject(message.getData());
                            if ("openTikTok".equals(payload.optString("action"))) {
                                runOnUiThread(() -> openTikTokInternal(payload.optString("url")));
                            }
                        } catch (Exception ignored) {
                            runOnUiThread(() -> Toast.makeText(this,
                                    "Comando do navegador interno inválido.",
                                    Toast.LENGTH_SHORT).show());
                        }
                    });
        } else {
            Toast.makeText(this,
                    "Atualize o Android System WebView para usar o navegador interno.",
                    Toast.LENGTH_LONG).show();
        }

        Bundle savedWebState = savedInstanceState == null ? null : savedInstanceState.getBundle("radar_web_state");
        if (savedWebState != null && radar.restoreState(savedWebState) != null) {
            return;
        }
        radar.loadUrl("https://" + APP_ASSET_HOST + "/assets/radar-lab.html");
    }

    private boolean isAppAsset(Uri uri) {
        return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && APP_ASSET_HOST.equalsIgnoreCase(uri.getHost())
                && uri.getPath() != null
                && uri.getPath().startsWith("/assets/");
    }

    private boolean isAppOrigin(Uri uri) {
        return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && APP_ASSET_HOST.equalsIgnoreCase(uri.getHost());
    }

    private void openTikTokInternal(String url) {
        if (!TikTokBrowserActivity.isTikTokUrl(url)) {
            Toast.makeText(this, "Endereço fora do domínio oficial do TikTok.", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(this, TikTokBrowserActivity.class);
        intent.putExtra(TikTokBrowserActivity.EXTRA_START_URL, url);
        startActivityForResult(intent, REQUEST_TIKTOK_BROWSER);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_TIKTOK_BROWSER || resultCode != RESULT_OK || data == null || radar == null) {
            return;
        }

        String title = data.getStringExtra(TikTokBrowserActivity.RESULT_TITLE);
        String artist = data.getStringExtra(TikTokBrowserActivity.RESULT_ARTIST);
        String url = data.getStringExtra(TikTokBrowserActivity.RESULT_URL);
        int duration = data.getIntExtra(TikTokBrowserActivity.RESULT_DURATION, 0);
        if (title == null || title.trim().isEmpty()
                || artist == null || artist.trim().isEmpty()
                || duration < 60
                || !TikTokBrowserActivity.isTikTokUrl(url)) {
            Toast.makeText(this, "O som não passou pela validação mínima.", Toast.LENGTH_LONG).show();
            return;
        }

        try {
            JSONObject detail = new JSONObject();
            detail.put("title", title.trim());
            detail.put("artist", artist.trim());
            detail.put("duration", duration);
            detail.put("url", url);
            String javascript = "window.dispatchEvent(new CustomEvent('tokflow:song-confirmed',{detail:"
                    + detail.toString() + "}));";
            radar.post(() -> radar.evaluateJavascript(javascript, null));
        } catch (Exception error) {
            Toast.makeText(this, "Não foi possível devolver o som ao Radar.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (radar != null) {
            Bundle webState = new Bundle();
            radar.saveState(webState);
            outState.putBundle("radar_web_state", webState);
        }
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (radar != null && radar.canGoBack()) {
            radar.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (radar != null) {
            radar.stopLoading();
            radar.destroy();
            radar = null;
        }
        super.onDestroy();
    }
}
