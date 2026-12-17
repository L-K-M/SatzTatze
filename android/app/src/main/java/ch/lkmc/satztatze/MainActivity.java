package ch.lkmc.satztatze;

import android.annotation.SuppressLint;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.WindowInsets;
import android.webkit.*;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.contract.ActivityResultContracts;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Map;

public final class MainActivity extends ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private AIBridge ai;
    private FolderBridge folders;
    private ValueCallback<Uri[]> selection;
    private TextToSpeech speech;
    private boolean german;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
        web = new WebView(this);
        setContentView(web);
        web.setOnApplyWindowInsetsListener((v,insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            }
            return insets;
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
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !local(r.getUrl());
            }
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
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(!d)return false;d.dispatchEvent(new Event('cancel'));return true})()", handled -> {
                    if ("true".equals(handled)) return;
                    if (web.canGoBack()) web.goBack();
                    else finish();
                });
            }
        });
        speech = new TextToSpeech(getApplicationContext(), status -> {
            if (status != TextToSpeech.SUCCESS || speech == null || speech.getVoices() == null) return;
            for (Voice voice : speech.getVoices()) {
                if (!voice.getLocale().getLanguage().equals(Locale.GERMAN.getLanguage()) || voice.isNetworkConnectionRequired()) continue;
                if (speech.setVoice(voice) == TextToSpeech.SUCCESS) {
                    speech.setSpeechRate(.82f);
                    german = true;
                    break;
                }
            }
        });
        speech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            public void onStart(String id) {}
            public void onDone(String id) { finished(Integer.parseInt(id),true); }
            public void onError(String id) { finished(Integer.parseInt(id),false); }
        });
        web.addJavascriptInterface(new Audio(), "SatzTatzeAudio");
        folders = new FolderBridge(this, web);
        web.addJavascriptInterface(folders, "AndroidFolders");
        ai = new AIBridge(web);
        web.addJavascriptInterface(ai, "AndroidAI");
        if (state == null || web.restoreState(state) == null)
            web.loadUrl("https://" + HOST + "/index.html");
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
    public final class Audio {
        @JavascriptInterface public void speak(String text,int id) {
            runOnUiThread(() -> {
                if (!german || speech==null || speech.speak(text,TextToSpeech.QUEUE_FLUSH,null,Integer.toString(id))==TextToSpeech.ERROR)
                    finished(id,false);
            });
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> { if (speech!=null) speech.stop(); });
        }
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        web.saveState(out);
        super.onSaveInstanceState(out);
    }
    @Override protected void onDestroy() {
        if (selection!=null) selection.onReceiveValue(null);
        if (speech!=null) { speech.stop(); speech.shutdown(); speech=null; }
        folders.close();
        ai.close();
        web.destroy();
        web=null;
        super.onDestroy();
    }
}
