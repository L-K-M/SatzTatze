package ch.lkmc.satztatze;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.security.KeyStore;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import static java.nio.charset.StandardCharsets.UTF_8;

// The WebView itself retains blockNetworkLoads. Only the bundled main document
// can use this bridge, and credentials are authenticated against the exact URL.
final class AIBridge {
    private static final String ALIAS = "SatzTatze.Translation";
    private final ThreadPoolExecutor pool = new ThreadPoolExecutor(3, 3, 10, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(4));
    private final WebView reader;
    private boolean closed;

    AIBridge(WebView reader) { this.reader = reader; }

    void close() {
        closed = true;
        pool.shutdownNow();
    }

    private void reply(int id, JSONObject result) {
        reader.post(() -> {
            if (!closed) reader.evaluateJavascript("window.aiReply?.(" + id + "," + result + ")", null);
        });
    }

    @JavascriptInterface public void send(int id, String message) {
        reader.post(() -> {
            String url = reader.getUrl();
            if (closed || url == null || !url.split("#", 2)[0].equals("https://appassets.androidplatform.net/index.html")
                    || message == null || message.length() > 65536) return;
            try {
                pool.execute(() -> {
                    try { reply(id, perform(new JSONObject(message))); }
                    catch (Exception ignored) { reply(id, new JSONObject()); }
                });
            } catch (RejectedExecutionException ignored) { reply(id, new JSONObject()); }
        });
    }

    private static synchronized SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        if (!create) throw new IllegalStateException();
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    private static JSONObject perform(JSONObject data) throws Exception {
        String endpoint = data.getString("endpoint");
        URI uri = new URI(endpoint);
        JSONObject result = new JSONObject();
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                || uri.getQuery() != null || uri.getFragment() != null || endpoint.length() > 1024)
            return result.put("status", 400);
        String token = data.optString("key", "");
        boolean listing = data.has("catalog");
        if (listing) {
            String catalog = data.getString("catalog");
            if (data.has("body") || !catalog.matches("models(\\?(type=text|after_id=[a-zA-Z0-9_.:-]{1,160}))?")
                    || !(endpoint.endsWith("/chat/completions") || endpoint.endsWith("/messages")))
                return result.put("status", 400);
            // Keep the original endpoint for the credential check below.
            uri = new URI(endpoint.replaceFirst("/(chat/completions|messages)$", "/" + catalog));
        } else if (!data.has("body")) {
            if (token.isEmpty() || token.length() > 2048) return result.put("status", 400);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key(true));
            cipher.updateAAD(endpoint.getBytes(UTF_8));
            String iv = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP);
            String secret = Base64.encodeToString(cipher.doFinal(token.getBytes(UTF_8)), Base64.NO_WRAP);
            return result.put("status", 200).put("sealed", iv + "." + secret);
        }
        if (data.has("sealed")) {
            String[] sealed = data.getString("sealed").split("[.]", 2);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(false),
                    new GCMParameterSpec(128, Base64.decode(sealed[0], Base64.NO_WRAP)));
            cipher.updateAAD(endpoint.getBytes(UTF_8));
            token = new String(cipher.doFinal(Base64.decode(sealed[1], Base64.NO_WRAP)), UTF_8);
        }
        HttpsURLConnection conn = (HttpsURLConnection) uri.toURL().openConnection();
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setUseCaches(false);
            conn.setRequestMethod(listing ? "GET" : "POST");
            conn.setRequestProperty("Accept", "application/json");
            if (data.optBoolean("anthropic")) {
                conn.setRequestProperty("x-api-key", token);
                conn.setRequestProperty("anthropic-version", "2023-06-01");
            } else if (!token.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + token);
            if (!listing) {
                conn.setRequestProperty("Content-Type", "application/json");
                byte[] body = data.getString("body").getBytes(UTF_8);
                conn.setDoOutput(true);
                conn.setFixedLengthStreamingMode(body.length);
                try (var output = conn.getOutputStream()) { output.write(body); }
            }
            int status = conn.getResponseCode();
            if (status != 200) return result.put("status", status);
            try (var input = conn.getInputStream()) {
                var response = new ByteArrayOutputStream();
                byte[] chunk = new byte[4096];
                int n;
                while ((n = input.read(chunk)) != -1) {
                    if (response.size() + n > (listing ? 4194304 : 65536)) return result.put("status", 502);
                    response.write(chunk, 0, n);
                }
                return result.put("status", status).put("text", new String(response.toByteArray(), UTF_8));
            }
        } finally { conn.disconnect(); }
    }
}
