package ch.lkmc.satztatze;

import android.content.ContentResolver;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.util.Locale;
import java.util.regex.Pattern;

// Use the same UUID-filename convention as iOS. Intent IDs make retries idempotent.
// The WebView can acknowledge private copies but never receives the provider URI or directory.
final class EpubInbox {
    static final class TooLarge extends IOException {}

    private static final Pattern NAME = Pattern.compile("[0-9a-f-]{36}-[^/\\\\]+[.]epub");
    private static final Pattern ID = Pattern.compile("[0-9a-f-]{36}");
    private static final String COMPLETED = "completedOpen";
    private static final int MAX_FILES = 8;
    private static final long MAX_BYTES = 192L * 1024 * 1024;
    private final File directory;
    private final SharedPreferences prefs;

    EpubInbox(File parent, SharedPreferences prefs) {
        directory = new File(parent, "incoming");
        this.prefs = prefs;
    }

    void receive(ContentResolver resolver, Uri uri, String type, String id) throws IOException {
        if (type == null) type = resolver.getType(uri);
        String path = uri.getLastPathSegment();
        if (!"application/epub+zip".equals(type) && !("application/octet-stream".equals(type)
                && path != null && path.toLowerCase(Locale.ROOT).endsWith(".epub"))) throw new IOException();

        if (id == null || !ID.matcher(id).matches()) throw new IOException();
        if (id.equals(prefs.getString(COMPLETED, null))) return;
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException();
        String name = id + "-" + label(resolver, uri) + ".epub";
        File destination = new File(directory, name);
        if (destination.isFile()) {
            prefs.edit().putString(COMPLETED, id).apply();
            return;
        }
        // The reader deletes a copy once it has imported it. Limit the waiting ones, so
        // that repeated intents cannot fill the device. A partial file belongs to a copy
        // that never finished, because the system stopped the app.
        long room = MAX_BYTES;
        int count = 0;
        File[] waiting = directory.listFiles();
        if (waiting != null) for (File item : waiting) {
            if (item.getName().endsWith(".partial")) { item.delete(); continue; }
            room -= item.length();
            if (++count >= MAX_FILES) throw new IOException();
        }
        File partial = File.createTempFile("book", ".partial", directory);
        try {
            // Cloud providers may not know the size or support seeking. Read once
            // while the temporary grant is live and enforce the limit on real bytes.
            try (InputStream in = resolver.openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(partial)) {
                if (in == null) throw new IOException();
                byte[] buffer = new byte[65536];
                int total = 0;
                for (int n; (n = in.read(buffer)) != -1; ) {
                    total += n;
                    if (total > FolderBridge.MAX_EPUB) throw new TooLarge();
                    if (total > room) throw new IOException();
                    if (n == 0 || Thread.currentThread().isInterrupted()) throw new IOException();
                    out.write(buffer, 0, n);
                }
                if (total == 0) throw new IOException();
            }
            if (!partial.renameTo(destination)) throw new IOException();
            prefs.edit().putString(COMPLETED, id).apply();
        } finally { partial.delete(); }
    }

    private static String label(ContentResolver resolver, Uri uri) {
        String name = uri.getLastPathSegment();
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
        } catch (RuntimeException ignored) {} // Metadata is optional.
        if (name == null) return "EPUB";
        name = name.replace('/', '-').replace('\\', '-').replaceAll("\\p{Cntrl}", "-")
                .replaceFirst("(?i)\\.epub$", "").trim();
        if (name.isEmpty()) return "EPUB";
        return name.substring(0, name.offsetByCodePoints(0, Math.min(45, name.codePointCount(0, name.length()))));
    }

    JSONObject perform(String op, JSONObject request) throws Exception {
        if ("list".equals(op)) {
            JSONArray files = new JSONArray();
            File[] items = directory.listFiles();
            if (items != null) for (File item : items) {
                if (NAME.matcher(item.getName()).matches() && item.isFile())
                    files.put(new JSONObject().put("name", item.getName()).put("size", item.length()));
            }
            return new JSONObject().put("files", files);
        }
        String name = request.getString("name");
        if (!NAME.matcher(name).matches()) throw new IOException();
        File file = new File(directory, name);
        if ("ack".equals(op)) {
            if (!file.delete()) throw new IOException();
            return new JSONObject();
        }
        if (!"read".equals(op)) throw new IOException();
        try (RandomAccessFile in = new RandomAccessFile(file, "r")) {
            long offset = request.getLong("offset");
            long size = in.length();
            if (size > FolderBridge.MAX_EPUB || offset < 0 || offset > size) throw new IOException();
            byte[] bytes = new byte[(int) Math.min(FolderBridge.CHUNK, size - offset)];
            in.seek(offset);
            in.readFully(bytes);
            return new JSONObject().put("data", Base64.encodeToString(bytes, Base64.NO_WRAP));
        }
    }
}
