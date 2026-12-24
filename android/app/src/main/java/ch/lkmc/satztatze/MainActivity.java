package ch.lkmc.satztatze;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.FrameLayout;
import androidx.activity.BackEventCompat;
import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;

public final class MainActivity extends ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private AIBridge ai;
    private OcrBridge ocr;
    private FolderBridge folders;
    private ValueCallback<Uri[]> selection;
    private TextToSpeech speech;
    private boolean speechReady;
    private OnBackPressedCallback back;
    private boolean modal;
    // Latest system bar, cutout and keyboard insets in CSS pixels, read by src/shell.ts.
    private volatile String insets = "{}";

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        EdgeToEdge.enable(this);
        super.onCreate(state);
        int surface = getColor(R.color.surface);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(surface);
        web = new WebView(this);
        web.setBackgroundColor(surface);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // The reader draws behind the system bars and pads its own bars with these
        // insets. Only the keyboard resizes the WebView, so focused fields stay visible.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, all) -> {
            Insets bars = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            boolean typing = all.isVisible(WindowInsetsCompat.Type.ime());
            v.setPadding(0, 0, 0, typing ? all.getInsets(WindowInsetsCompat.Type.ime()).bottom : 0);
            float d = getResources().getDisplayMetrics().density;
            insets = String.format(Locale.ROOT, "{\"top\":%.1f,\"right\":%.1f,\"bottom\":%.1f,\"left\":%.1f,\"ime\":%b}",
                    bars.top / d, bars.right / d, typing ? 0 : bars.bottom / d, bars.left / d, typing);
            if (web != null) web.evaluateJavascript("window.shellInsets&&shellInsets('" + insets + "')", null);
            return WindowInsetsCompat.CONSUMED;
        });
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        // Follow the system font size.
        settings.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100));
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !local(r.getUrl());
            }
            @Override public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { updateBack(); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                String path = uri.getPath();
                if (local(uri) && path != null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..")) {
                    try {
                        return new WebResourceResponse(mime(path), null, getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        null, new ByteArrayInputStream(new byte[0]));
            }
        });
        var picker = registerForActivityResult(new ActivityResultContracts.OpenMultipleDocuments(), uris -> {
            if (selection == null) return;
            Uri[] chosen = uris.stream().filter(u -> "content".equals(u.getScheme())).toArray(Uri[]::new);
            selection.onReceiveValue(chosen.length == 0 ? null : chosen);
            selection = null;
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (selection != null) selection.onReceiveValue(null);
                selection = result;
                try {
                    picker.launch(new String[]{"application/epub+zip","application/octet-stream","application/zip"});
                } catch (android.content.ActivityNotFoundException ex) {
                    selection = null;
                    result.onReceiveValue(null);
                }
                return true;
            }
        });
        // The app takes the back gesture only while a sheet or dialog is open or there is
        // reader history to go back through. Otherwise the system handles it, including
        // the predictive back-to-home animation.
        back = new OnBackPressedCallback(false) {
            // While a sheet is open, the gesture's progress shrinks it before release.
            @Override public void handleOnBackStarted(BackEventCompat e) { predict(0); }
            @Override public void handleOnBackProgressed(BackEventCompat e) { predict(e.getProgress()); }
            @Override public void handleOnBackCancelled() { predict(-1); }
            @Override public void handleOnBackPressed() {
                if (modal) web.evaluateJavascript("document.querySelector('dialog[open]')?.dispatchEvent(new Event('cancel'))", null);
                else if (web.canGoBack()) web.goBack();
                else { setEnabled(false); getOnBackPressedDispatcher().onBackPressed(); }
            }
        };
        getOnBackPressedDispatcher().addCallback(this, back);
        speech = new TextToSpeech(getApplicationContext(), status -> {
            if (status != TextToSpeech.SUCCESS || speech == null) return;
            speech.setSpeechRate(.82f);
            speechReady = true;
        });
        speech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            public void onStart(String id) {}
            public void onDone(String id) { finished(Integer.parseInt(id),true); }
            public void onError(String id) { finished(Integer.parseInt(id),false); }
        });
        web.addJavascriptInterface(new Audio(), "SatzTatzeAudio");
        folders = new FolderBridge(this, web);
        web.addJavascriptInterface(folders, "AndroidFolders");
        web.addJavascriptInterface(new Shell(), "SatzTatzeShell");
        ai = new AIBridge(web);
        web.addJavascriptInterface(ai, "AndroidAI");
        ocr = new OcrBridge(web);
        web.addJavascriptInterface(ocr, "AndroidOcr");
        if (state == null) folders.open(getIntent());
        else folders.restore(getIntent(), state);
        if (state == null || web.restoreState(state) == null)
            web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        folders.open(intent);
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority());
    }

    private static String mime(String path) {
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    private void finished(int id,boolean ok) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.speechFinished?.("+id+","+ok+")",null);
        });
    }
    private void predict(float progress) {
        if (modal && web != null) web.evaluateJavascript("window.shellBack&&shellBack(" + progress + ")", null);
    }
    private void updateBack() {
        if (web != null && back != null) back.setEnabled(modal || web.canGoBack());
    }
    public final class Shell {
        @JavascriptInterface public String insets() { return insets; }
        @JavascriptInterface public void reading(boolean active) {
            runOnUiThread(() -> {
                if (web == null) return;
                WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), web);
                if (active) {
                    bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    bars.hide(WindowInsetsCompat.Type.systemBars());
                } else {
                    bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
                    bars.show(WindowInsetsCompat.Type.systemBars());
                }
            });
        }
        // The reader can choose its own appearance. The system bars and the area behind
        // the page follow it.
        @JavascriptInterface public void theme(String choice, boolean dark, String color) {
            if (color == null || !color.matches("#[0-9a-f]{6}")) return;
            int paper = Color.parseColor(color);
            runOnUiThread(() -> {
                if (web == null) return;
                ((View) web.getParent()).setBackgroundColor(paper);
                web.setBackgroundColor(paper);
                WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), web);
                bars.setAppearanceLightStatusBars(!dark);
                bars.setAppearanceLightNavigationBars(!dark);
            });
        }
        @JavascriptInterface public void sync(boolean open) {
            runOnUiThread(() -> { modal = open; updateBack(); });
        }
    }
    public final class Audio {
        @JavascriptInterface public void speak(String text,int id,String lang) {
            runOnUiThread(() -> {
                if (!speechReady || speech==null || lang==null
                        || !lang.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*")) {
                    finished(id,false);
                    return;
                }
                Locale wanted = Locale.forLanguageTag(lang);
                String base = wanted.getLanguage().toLowerCase(Locale.ROOT);
                Voice best = null;
                int score = -1;
                java.util.Set<Voice> voices = speech.getVoices();
                if (voices != null) {
                    for (Voice voice : voices) {
                        if (voice.isNetworkConnectionRequired()) continue;
                        Locale locale = voice.getLocale();
                        if (!locale.getLanguage().equalsIgnoreCase(base)) continue;
                        boolean exact = locale.equals(wanted);
                        int rank = exact ? 3 : 1;
                        if (rank > score) { score = rank; best = voice; }
                    }
                }
                if (best==null || speech.setVoice(best)==TextToSpeech.ERROR
                        || speech.speak(text,TextToSpeech.QUEUE_FLUSH,null,Integer.toString(id))==TextToSpeech.ERROR)
                    finished(id,false);
            });
        }
        @JavascriptInterface public void rate(double value) {
            if (Double.isNaN(value)) return;
            runOnUiThread(() -> { if (speech!=null) speech.setSpeechRate((float)Math.min(1.5,Math.max(.5,value))); });
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> { if (speech!=null) speech.stop(); });
        }
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        web.saveState(out);
        folders.save(out);
        super.onSaveInstanceState(out);
    }
    @Override protected void onDestroy() {
        if (selection!=null) selection.onReceiveValue(null);
        if (speech!=null) { speech.stop(); speech.shutdown(); speech=null; }
        folders.close();
        ai.close();
        ocr.close();
        web.destroy();
        web=null;
        super.onDestroy();
    }
}
