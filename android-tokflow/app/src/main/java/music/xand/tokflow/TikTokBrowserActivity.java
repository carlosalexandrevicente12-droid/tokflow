package music.xand.tokflow;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public final class TikTokBrowserActivity extends Activity {
    public static final String EXTRA_START_URL = "tokflow_start_url";
    public static final String RESULT_TITLE = "tokflow_song_title";
    public static final String RESULT_ARTIST = "tokflow_song_artist";
    public static final String RESULT_DURATION = "tokflow_song_duration";
    public static final String RESULT_URL = "tokflow_song_url";

    private static final int BACKGROUND = Color.rgb(8, 13, 22);
    private static final int PANEL = Color.rgb(17, 27, 40);
    private static final int ACCENT = Color.rgb(204, 251, 104);
    private static final int TEXT = Color.rgb(242, 247, 250);
    private static final String[] TIKTOK_HOSTS = {"www.tiktok.com", "m.tiktok.com", "tiktok.com", "ads.tiktok.com"};

    private WebView browser;
    private TextView status;

    public static boolean isTikTokUrl(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return false;
        }
        Uri uri = Uri.parse(raw);
        String host = uri.getHost();
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getPort() != -1 || host == null) {
            return false;
        }
        for (String allowed : TIKTOK_HOSTS) {
            if (allowed.equalsIgnoreCase(host)) return true;
        }
        return false;
    }

    private static boolean isTikTokContentPage(String raw) {
        if (!isTikTokUrl(raw)) {
            return false;
        }
        String path = Uri.parse(raw).getPath();
        return path != null
                && (path.contains("/video/") || path.startsWith("/music/") || path.startsWith("/player/v1/"));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);

        String startUrl = getIntent().getStringExtra(EXTRA_START_URL);
        if (!isTikTokUrl(startUrl)) {
            Toast.makeText(this, "Busca do TikTok inválida.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BACKGROUND);

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(8), dp(5), dp(8), dp(5));
        toolbar.setBackgroundColor(PANEL);

        Button backToTokFlow = button("← Voltar ao TokFlow", ACCENT, Color.rgb(18, 32, 27));
        backToTokFlow.setOnClickListener(view -> {
            setResult(RESULT_CANCELED);
            finish();
        });
        toolbar.addView(backToTokFlow, new LinearLayout.LayoutParams(-2, -2));

        TextView heading = new TextView(this);
        heading.setText("NAVEGADOR INTERNO · TIKTOK");
        heading.setTextColor(TEXT);
        heading.setTextSize(10);
        heading.setGravity(Gravity.CENTER_VERTICAL);
        heading.setPadding(dp(10), 0, dp(6), 0);
        toolbar.addView(heading, new LinearLayout.LayoutParams(0, -2, 1));
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, -2));

        browser = new WebView(this);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(browser, false);

        browser.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (isTikTokUrl(request.getUrl().toString())) {
                    return false;
                }
                status.setText("Navegação fora do TikTok bloqueada para manter você no TokFlow.");
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (isTikTokContentPage(url)) {
                    status.setText("Página do vídeo/som aberta. Reproduza o áudio e confira os créditos antes de cadastrar.");
                } else {
                    status.setText("Busca do TikTok carregada. Toque em um resultado para abrir o vídeo ou som.");
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    status.setText("O TikTok não carregou. Verifique a conexão e tente novamente.");
                }
            }
        });
        browser.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int progress) {
                if (progress < 100) {
                    status.setText("Carregando TikTok… " + progress + "%");
                }
            }
        });
        root.addView(browser, new LinearLayout.LayoutParams(-1, 0, 1));

        status = new TextView(this);
        status.setText("Carregando busca real do TikTok…");
        status.setTextColor(TEXT);
        status.setTextSize(12);
        status.setPadding(dp(14), dp(8), dp(14), dp(8));
        root.addView(status, new LinearLayout.LayoutParams(-1, -2));

        Button confirm = button("Confirmar e cadastrar este som", ACCENT, Color.rgb(18, 32, 27));
        confirm.setOnClickListener(view -> confirmSong());
        LinearLayout.LayoutParams confirmParams = new LinearLayout.LayoutParams(-1, -2);
        confirmParams.setMargins(dp(10), dp(3), dp(10), dp(10));
        root.addView(confirm, confirmParams);

        setContentView(root);
        browser.loadUrl(startUrl);
    }

    private void confirmSong() {
        String currentUrl = browser == null ? null : browser.getUrl();
        if (!isTikTokContentPage(currentUrl)) {
            status.setText("Abra primeiro a página de um vídeo ou som do TikTok. A busca sozinha não pode ser cadastrada.");
            return;
        }

        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(18), dp(8), dp(18), dp(4));

        EditText title = new EditText(this);
        title.setSingleLine(true);
        title.setHint("Título exato da música");
        form.addView(title);

        EditText artist = new EditText(this);
        artist.setSingleLine(true);
        artist.setHint("Artista exato");
        form.addView(artist);

        EditText duration = new EditText(this);
        duration.setSingleLine(true);
        duration.setInputType(InputType.TYPE_CLASS_NUMBER);
        duration.setHint("Duração em segundos (mínimo 60)");
        form.addView(duration);

        TextView note = new TextView(this);
        note.setText("Confira o nome e o artista na página do TikTok. Os dados são digitados manualmente; o TokFlow não confunde o criador do vídeo com o artista da música.");
        note.setTextColor(Color.rgb(130, 148, 165));
        note.setTextSize(11);
        note.setPadding(0, dp(8), 0, 0);
        form.addView(note);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Confirmar e cadastrar este som")
                .setView(form)
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Cadastrar", null)
                .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String exactTitle = title.getText().toString().trim();
            String exactArtist = artist.getText().toString().trim();
            String durationText = duration.getText().toString().trim();
            int seconds;
            try {
                seconds = Integer.parseInt(durationText);
            } catch (NumberFormatException error) {
                duration.setError("Informe a duração em segundos.");
                return;
            }
            if (exactTitle.isEmpty()) {
                title.setError("Informe o título exato.");
                return;
            }
            if (exactArtist.isEmpty()) {
                artist.setError("Informe o artista exato.");
                return;
            }
            if (seconds < 60) {
                duration.setError("A duração mínima é de 60 segundos.");
                return;
            }

            Intent result = new Intent();
            result.putExtra(RESULT_TITLE, exactTitle);
            result.putExtra(RESULT_ARTIST, exactArtist);
            result.putExtra(RESULT_DURATION, seconds);
            result.putExtra(RESULT_URL, currentUrl);
            setResult(RESULT_OK, result);
            dialog.dismiss();
            finish();
        }));
        dialog.show();
    }

    private Button button(String label, int background, int foreground) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextColor(foreground);
        button.setBackgroundTintList(ColorStateList.valueOf(background));
        return button;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (browser != null && browser.canGoBack()) {
            browser.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (browser != null) {
            browser.stopLoading();
            browser.destroy();
            browser = null;
        }
        super.onDestroy();
    }
}
