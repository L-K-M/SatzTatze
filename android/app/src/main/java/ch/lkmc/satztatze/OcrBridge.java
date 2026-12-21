package ch.lkmc.satztatze;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.googlecode.tesseract.android.ResultIterator;
import com.googlecode.tesseract.android.TessBaseAPI;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import static com.googlecode.tesseract.android.TessBaseAPI.PageIteratorLevel.*;

// One page at a time. Only the bundled reader can submit a raster. The only
// file written by this bridge is a private copy of the bundled language data.
final class OcrBridge {
    private final WebView reader;
    private final Context context;
    private final ThreadPoolExecutor executor = new ThreadPoolExecutor(1, 1, 10,
            TimeUnit.SECONDS, new ArrayBlockingQueue<>(1));
    private Job current; // WebView thread only

    OcrBridge(WebView reader) {
        this.reader = reader;
        context = reader.getContext().getApplicationContext();
    }

    private boolean local() {
        String url = reader.getUrl();
        return url != null && url.split("#", 2)[0].equals("https://appassets.androidplatform.net/index.html");
    }

    @JavascriptInterface public void recognize(int id, String png, String lang) {
        reader.post(() -> {
            if (executor.isShutdown() || !local()) return;
            if (current != null) {
                current.cancel();
                executor.remove(current);
            }
            current = new Job(id, png, lang);
            executor.execute(current);
        });
    }

    @JavascriptInterface public void cancel(int id) {
        reader.post(() -> {
            if (current != null && current.id == id) {
                current.cancel();
                executor.remove(current);
                current = null;
            }
        });
    }

    void close() {
        if (current != null) current.cancel();
        current = null;
        executor.shutdownNow();
    }

    private static synchronized String model(Context context, String lang) throws IOException {
        if (!lang.matches("[a-z_]{3,15}")) throw new IOException();
        File root = new File(context.getCacheDir(), "ocr");
        File data = new File(root, "tessdata/" + lang + ".traineddata");
        if (!data.isFile()) {
            Files.createDirectories(data.getParentFile().toPath());
            try (InputStream source = context.getAssets().open("ocr/" + lang + ".traineddata")) {
                Files.copy(source, data.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
        }
        return root.getPath();
    }

    private final class Job implements Runnable {
        final int id;
        final String png;
        final String lang;
        volatile boolean canceled;
        TessBaseAPI running;
        int lastPercent;

        Job(int id, String png, String lang) { this.id = id; this.png = png; this.lang = lang; }

        synchronized void cancel() {
            canceled = true;
            // stop() is the only call from outside the recognition thread.
            if (running != null) running.stop();
        }

        void reply(String json, boolean complete) {
            reader.post(() -> {
                if (current != this || canceled) return;
                if (complete) current = null;
                if (local()) reader.evaluateJavascript("window.ocrReply?.(" + id + "," + json + ")", null);
            });
        }

        @Override public void run() {
            try {
                if (canceled) return;
                if (png == null || png.length() > 16 * 1024 * 1024 || lang == null) throw new IOException();
                byte[] bytes = Base64.decode(png, Base64.NO_WRAP);
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                if (!"image/png".equals(bounds.outMimeType) || bounds.outWidth <= 0 || bounds.outHeight <= 0
                        || bounds.outWidth > 2400 || bounds.outHeight > 2400
                        || bounds.outWidth * bounds.outHeight > 2_505_000) throw new IOException();

                TessBaseAPI tess = new TessBaseAPI(progress -> {
                    int percent = progress.getPercent();
                    if (!canceled && percent > lastPercent && percent <= 100) {
                        lastPercent = percent;
                        reply(Integer.toString(percent), false);
                    }
                });
                try {
                    String code = lang;
                    if (!code.matches("[a-z_]{3,15}")) throw new IOException();
                    if (!tess.init(model(context, code), code, TessBaseAPI.OEM_LSTM_ONLY)) throw new IOException();
                    tess.setPageSegMode(TessBaseAPI.PageSegMode.PSM_AUTO);
                    Bitmap image = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                    if (image == null) throw new IOException();
                    try { tess.setImage(image); } finally { image.recycle(); }
                    synchronized (this) {
                        if (canceled) return;
                        running = tess;
                    }
                    // This entry point supports both native progress and stop().
                    // Use only the typed iterator below, never render OCR HTML.
                    String result = tess.getHOCRText(0);
                    synchronized (this) { running = null; }
                    if (canceled) return;
                    if (result == null) throw new IOException();
                    reply(paragraphs(tess).toString(), true);
                } finally {
                    synchronized (this) { running = null; }
                    tess.recycle();
                }
            } catch (Exception | LinkageError unavailable) {
                // The bundled WebAssembly reader can handle the same raster.
                reply("null", true);
            }
        }
    }

    // Match the subset of Tesseract.js data used by scanSentences, including
    // paragraph boundaries and word positions in the original raster.
    private static JSONArray paragraphs(TessBaseAPI tess) throws JSONException {
        JSONArray paragraphs = new JSONArray();
        ResultIterator it = tess.getResultIterator();
        if (it == null) return paragraphs;
        try {
            JSONArray lines = null, words = null;
            it.begin();
            do {
                if (lines == null || it.isAtBeginningOf(RIL_PARA)) {
                    lines = new JSONArray();
                    paragraphs.put(new JSONObject().put("lines", lines));
                    words = null;
                }
                if (words == null || it.isAtBeginningOf(RIL_TEXTLINE)) {
                    words = new JSONArray();
                    String line = it.getUTF8Text(RIL_TEXTLINE);
                    lines.put(new JSONObject().put("text", line == null ? "" : line)
                            .put("confidence", (int) it.confidence(RIL_TEXTLINE)).put("words", words));
                }
                String word = it.getUTF8Text(RIL_WORD);
                if (word == null || word.isEmpty()) continue;
                int[] box = it.getBoundingBox(RIL_WORD);
                words.put(new JSONObject().put("text", word).put("confidence", (int) it.confidence(RIL_WORD))
                        .put("bbox", new JSONObject().put("x0", box[0]).put("y0", box[1])
                                .put("x1", box[2]).put("y1", box[3])));
            } while (it.next(RIL_WORD));
        } finally { it.delete(); }
        return paragraphs;
    }
}
