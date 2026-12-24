package ch.lkmc.satztatze;

import android.content.ContentResolver;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import static java.nio.charset.StandardCharsets.UTF_8;

// Only the bundled main document can use this bridge. JS names a file, never a path or a URI:
// every file is a direct child of either the user-chosen tree or the private EPUB inbox.
final class FolderBridge {
    private static final String PAGE = "https://appassets.androidplatform.net/index.html";
    private static final String KEY = "folder";
    private static final int READ = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private static final int FLAGS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    static final int CHUNK = 262144;
    private static final int MAX_JSON = 8 * 1024 * 1024;
    static final int MAX_EPUB = 64 * 1024 * 1024;
    private static final int MAX_MESSAGE = 24 * 1024 * 1024;
    private static final String EXTRA_HANDLED = "ch.lkmc.satztatze.HANDLED";
    private static final Pattern EPUB = Pattern.compile("^[^/\\\\]{1,250}[.]epub$", Pattern.CASE_INSENSITIVE);
    private static final Pattern JSON_NAME = Pattern.compile("^satztatze-[a-f0-9]{32}[.]json$");
    private static final String[] COLUMNS = {DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_SIZE,
            DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_LAST_MODIFIED};

    private final ComponentActivity activity;
    private final WebView reader;
    private final SharedPreferences prefs;
    private final EpubInbox inbox;
    private final ActivityResultLauncher<Uri> picker;
    private final ThreadPoolExecutor io = new ThreadPoolExecutor(1, 1, 10, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(4));
    private int pending;
    private boolean closed;
    // The reader asks for one file in consecutive 256 KB chunks. Listing the
    // whole folder and skipping from byte 0 for every chunk made a large book
    // cost gigabytes of I/O, so the stream and its document stay open between
    // chunks. Only the single io thread touches this.
    private volatile Stream open;

    private static final class Stream {
        final String tree;
        final String name;
        final Uri document;
        final long size;
        final InputStream input;
        long position;

        Stream(String tree, String name, Uri document, long size, InputStream input) {
            this.tree = tree;
            this.name = name;
            this.document = document;
            this.size = size;
            this.input = input;
        }
    }

    private synchronized void closeStream() {
        Stream current = open;
        open = null;
        if (current != null) {
            try { current.input.close(); } catch (IOException ignored) {}
        }
    }

    FolderBridge(ComponentActivity activity, WebView web) {
        this.activity = activity;
        this.reader = web;
        // Not the cache directory: the system may delete a shared book there
        // before the reader has imported it.
        this.inbox = new EpubInbox(activity.getFilesDir());
        this.prefs = activity.getPreferences(android.content.Context.MODE_PRIVATE);
        this.picker = activity.registerForActivityResult(new ActivityResultContracts.OpenDocumentTree(), this::chosen);
    }

    // The initial inbox scan and subsequent copies run on the same serial queue.
    // A running reader also needs a wake-up when a new intent arrives.
    void open(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction())
                || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        Uri uri = intent.getData();
        if (uri == null || !"content".equals(uri.getScheme())) return;
        // A recreated activity receives its launch intent again. Mark it so the
        // same book is not copied twice, and so a temporary grant that has
        // already expired does not raise a second failure.
        if (intent.getBooleanExtra(EXTRA_HANDLED, false)) return;
        intent.putExtra(EXTRA_HANDLED, true);
        try {
            io.execute(() -> {
                try {
                    inbox.receive(activity.getContentResolver(), uri, intent.getType());
                    reader.post(() -> {
                        if (!closed) reader.evaluateJavascript("window.dispatchEvent(new Event('booksAvailable'))", null);
                    });
                } catch (EpubInbox.TooLarge ex) { openFailed(R.string.epub_too_large); }
                catch (Exception ex) { openFailed(R.string.open_epub_failed); }
            });
        } catch (RejectedExecutionException ex) { openFailed(R.string.open_epub_failed); }
    }

    private void openFailed(int message) {
        reader.post(() -> {
            if (!closed) Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
        });
    }

    void close() {
        closed = true;
        pending = 0;
        io.shutdownNow();
        closeStream();
    }

    private void reply(int id, JSONObject result) {
        reader.post(() -> {
            if (!closed) reader.evaluateJavascript("window.folderReply?.(" + id + "," + result + ")", null);
        });
    }

    private static JSONObject fail() {
        try { return new JSONObject().put("error", true); } catch (Exception ignored) { return new JSONObject(); }
    }

    @JavascriptInterface public void send(int id, String message) {
        reader.post(() -> {
            String url = reader.getUrl();
            if (closed || url == null || !url.split("#", 2)[0].equals(PAGE)
                    || message == null || message.length() > MAX_MESSAGE) return;
            try {
                io.execute(() -> {
                    try {
                        JSONObject result = perform(id, new JSONObject(message));
                        if (result != null) reply(id, result);
                    } catch (Exception ignored) { reply(id, fail()); }
                });
            } catch (RejectedExecutionException ignored) { reply(id, fail()); }
        });
    }

    // A null result means the reply is sent later (folder picker).
    private JSONObject perform(int id, JSONObject request) throws Exception {
        String op = request.optString("op", "");
        if (!"read".equals(op)) closeStream();
        if (request.optBoolean("inbox")) return inbox.perform(op, request);
        ContentResolver resolver = activity.getContentResolver();
        if ("status".equals(op)) {
            return new JSONObject().put("name", prefs.getString("folderName", ""));
        }
        if ("choose".equals(op)) { choose(id); return null; }
        if ("unlink".equals(op)) {
            release(resolver, prefs.getString(KEY, null));
            prefs.edit().remove(KEY).remove("folderName").apply();
            return new JSONObject();
        }
        Uri tree = tree();
        if ("list".equals(op)) return list(resolver, tree);
        String name = request.optString("name", "");
        if (!allowed(name)) throw new IOException();
        if ("read".equals(op)) return read(resolver, tree, name, request.optLong("offset", -1));
        if ("write".equals(op)) return write(resolver, tree, name, request.getString("text"));
        throw new IOException();
    }

    private static boolean allowed(String name) {
        return EPUB.matcher(name).matches() || JSON_NAME.matcher(name).matches();
    }

    private Uri tree() throws IOException {
        String stored = prefs.getString(KEY, null);
        if (stored == null) throw new IOException();
        Uri uri = Uri.parse(stored);
        if (!"content".equals(uri.getScheme())) throw new IOException();
        for (UriPermission held : activity.getContentResolver().getPersistedUriPermissions())
            if (held.getUri().equals(uri) && held.isReadPermission()) return uri;
        throw new IOException();
    }

    private void choose(int id) {
        reader.post(() -> {
            if (closed) return;
            if (pending != 0) { reply(id, fail()); return; }
            pending = id;
            try { picker.launch(null); }
            catch (Exception ignored) { pending = 0; reply(id, fail()); }
        });
    }

    private void chosen(Uri uri) {
        int id = pending;
        pending = 0;
        if (closed || id == 0) return;
        if (uri == null) {
            try { reply(id, new JSONObject().put("cancelled", true)); } catch (Exception ignored) {}
            return;
        }
        try {
            io.execute(() -> {
                ContentResolver resolver = activity.getContentResolver();
                String old = prefs.getString(KEY, null);
                try {
                    try { resolver.takePersistableUriPermission(uri, FLAGS); }
                    catch (SecurityException readOnly) { resolver.takePersistableUriPermission(uri, READ); }
                    String name = displayName(resolver, DocumentsContract.buildDocumentUriUsingTree(uri,
                            DocumentsContract.getTreeDocumentId(uri)));
                    prefs.edit().putString(KEY, uri.toString()).putString("folderName", name).apply();
                    if (!uri.toString().equals(old)) release(resolver, old);
                    reply(id, new JSONObject().put("name", name));
                } catch (Exception ignored) {
                    if (!uri.toString().equals(old)) release(resolver, uri.toString());
                    reply(id, fail());
                }
            });
        } catch (RejectedExecutionException rejected) {
            // The queue is full while a long copy runs. Answer instead of
            // letting the exception end the activity.
            reply(id, fail());
        }
    }

    private static void release(ContentResolver resolver, String id) {
        if (id == null) return;
        for (UriPermission held : resolver.getPersistedUriPermissions()) {
            if (held.getUri().toString().equals(id)) {
                try { resolver.releasePersistableUriPermission(held.getUri(),
                        held.isWritePermission() ? FLAGS : READ); } catch (SecurityException ignored) {}
            }
        }
    }

    private static String displayName(ContentResolver resolver, Uri document) throws Exception {
        try (Cursor cursor = resolver.query(document,
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst() || cursor.isNull(0)) throw new IOException();
            return cursor.getString(0);
        }
    }

    // Direct child of the tree with exactly this display name, or null when there is none.
    private static Uri child(ContentResolver resolver, Uri tree, String name, long[] size) throws Exception {
        try (Cursor cursor = resolver.query(
                DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree)),
                COLUMNS, null, null, null)) {
            if (cursor == null) throw new IOException();
            while (cursor.moveToNext()) {
                if (cursor.isNull(0) || !name.equals(cursor.getString(1))) continue;
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(3))) throw new IOException();
                if (size != null) size[0] = cursor.isNull(2) ? -1 : cursor.getLong(2);
                return DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0));
            }
        }
        return null;
    }

    private static JSONObject list(ContentResolver resolver, Uri tree) throws Exception {
        JSONArray files = new JSONArray();
        try (Cursor cursor = resolver.query(
                DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree)),
                COLUMNS, null, null, null)) {
            if (cursor == null) throw new IOException();
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (cursor.isNull(0) || name == null || !allowed(name)
                        || DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(3))) continue;
                files.put(new JSONObject().put("name", name)
                        .put("size", cursor.isNull(2) ? 0 : cursor.getLong(2))
                        .put("stamp", cursor.isNull(4) ? "" : Long.toString(cursor.getLong(4))));
            }
        }
        return new JSONObject().put("files", files);
    }

    private JSONObject read(ContentResolver resolver, Uri tree, String name, long offset) throws Exception {
        String key = tree.toString();
        Stream stream = open;
        if (stream == null || !stream.tree.equals(key) || !stream.name.equals(name)) {
            closeStream();
            long[] size = new long[1];
            Uri document = child(resolver, tree, name, size);
            if (document == null) throw new IOException();
            if (size[0] > (JSON_NAME.matcher(name).matches() ? MAX_JSON : MAX_EPUB)) throw new IOException();
            InputStream input = resolver.openInputStream(document);
            if (input == null) throw new IOException();
            stream = open = new Stream(key, name, document, size[0], input);
        }
        long size = stream.size;
        if (offset < 0 || offset > MAX_EPUB || (size > 0 && offset > size)) throw new IOException();
        int want = size <= 0 ? CHUNK : (int) Math.min(CHUNK, size - offset);
        InputStream input = stream.input;
        if (stream.position != offset) {
            if (offset < stream.position) {
                // A reader that asks for an earlier offset gets a fresh stream.
                Uri document = stream.document;
                closeStream();
                InputStream fresh = resolver.openInputStream(document);
                if (fresh == null) throw new IOException();
                stream = open = new Stream(key, name, document, size, fresh);
                input = fresh;
            }
            for (long skipped = stream.position; skipped < offset; ) {
                long step = input.skip(offset - skipped);
                if (step <= 0) { if (input.read() < 0) throw new IOException(); skipped++; } else skipped += step;
            }
            stream.position = offset;
        }
        byte[] buffer = new byte[want];
        int got = 0;
        try {
            while (got < want) {
                int n = input.read(buffer, got, want - got);
                if (n < 0) break;
                got += n;
            }
        } catch (IOException failed) {
            closeStream();
            throw failed;
        }
        stream.position += got;
        // A short read, or the last byte of a known size, ends the sequence:
        // nothing can continue it and a cloud provider should not be left
        // holding a connection.
        if (got < want || (size > 0 && stream.position >= size)) closeStream();
        return new JSONObject().put("data", Base64.encodeToString(buffer, 0, got, Base64.NO_WRAP));
    }

    private static JSONObject write(ContentResolver resolver, Uri tree, String name, String text) throws Exception {
        if (!JSON_NAME.matcher(name).matches() || text.length() > MAX_JSON) throw new IOException();
        byte[] data = text.getBytes(UTF_8);
        if (data.length > MAX_JSON) throw new IOException();
        Uri document = child(resolver, tree, name, null);
        if (document == null) {
            document = DocumentsContract.createDocument(resolver, DocumentsContract.buildDocumentUriUsingTree(tree,
                    DocumentsContract.getTreeDocumentId(tree)), "application/json", name);
            if (document == null || !name.equals(displayName(resolver, document))) throw new IOException();
        }
        try (OutputStream output = resolver.openOutputStream(document, "wt")) {
            if (output == null) throw new IOException();
            output.write(data);
            output.flush();
        }
        return new JSONObject();
    }
}
