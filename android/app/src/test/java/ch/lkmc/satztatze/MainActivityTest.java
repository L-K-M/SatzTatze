package ch.lkmc.satztatze;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ProviderInfo;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import java.io.File;
import java.io.FileNotFoundException;
import java.nio.file.Files;
import java.util.Comparator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public final class MainActivityTest {
    private static final String AUTHORITY = "ch.lkmc.satztatze.test-books";
    private ActivityController<MainActivity> controller;

    public static final class BooksProvider extends ContentProvider {
        static final Map<String, byte[]> BOOKS = new ConcurrentHashMap<>();
        static volatile int failures;

        @Override public boolean onCreate() { return true; }
        @Override public String getType(Uri uri) { return "application/epub+zip"; }

        @Override public Cursor query(Uri uri, String[] projection, String selection,
                String[] selectionArgs, String sortOrder) {
            MatrixCursor cursor = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME});
            cursor.addRow(new Object[]{uri.getLastPathSegment() + ".epub"});
            return cursor;
        }

        @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
            if (failures > 0) {
                failures--;
                throw new FileNotFoundException("planned failure");
            }
            byte[] data = BOOKS.get(uri.toString());
            if (data == null) throw new FileNotFoundException();
            try {
                File file = File.createTempFile("book-provider", ".epub",
                        RuntimeEnvironment.getApplication().getCacheDir());
                Files.write(file.toPath(), data);
                return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
            } catch (Exception error) {
                throw new FileNotFoundException();
            }
        }

        @Override public Uri insert(Uri uri, ContentValues values) { return null; }
        @Override public int delete(Uri uri, String selection, String[] selectionArgs) { return 0; }
        @Override public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) { return 0; }
    }

    @Before public void setUp() throws Exception {
        BooksProvider.BOOKS.clear();
        BooksProvider.failures = 0;
        Context context = RuntimeEnvironment.getApplication();
        ProviderInfo info = new ProviderInfo();
        info.authority = AUTHORITY;
        info.name = BooksProvider.class.getName();
        info.packageName = context.getPackageName();
        info.applicationInfo = context.getApplicationInfo();
        info.exported = true;
        info.grantUriPermissions = true;
        Robolectric.buildContentProvider(BooksProvider.class).create(info);
        deleteIncoming();
    }

    @After public void tearDown() throws Exception {
        if (controller != null) controller.destroy();
        deleteIncoming();
    }

    private static Intent view(String id) {
        return new Intent(Intent.ACTION_VIEW)
                .setDataAndType(Uri.parse("content://" + AUTHORITY + "/" + id), "application/epub+zip")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }

    private static File[] files() {
        File[] files = new File(RuntimeEnvironment.getApplication().getFilesDir(), "incoming")
                .listFiles((dir, name) -> name.endsWith(".epub"));
        return files == null ? new File[0] : files;
    }

    private static void deleteIncoming() throws Exception {
        File directory = new File(RuntimeEnvironment.getApplication().getFilesDir(), "incoming");
        if (!directory.exists()) return;
        try (Stream<java.nio.file.Path> paths = Files.walk(directory.toPath())) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> path.toFile().delete());
        }
    }

    private interface Check { boolean done(); }

    private static void waitFor(Check check) throws Exception {
        long deadline = System.currentTimeMillis() + 5000;
        while (!check.done()) {
            if (System.currentTimeMillis() > deadline) fail("timed out waiting for Android import");
            Thread.sleep(20);
            shadowOf(android.os.Looper.getMainLooper()).idle();
        }
    }

    private static void awaitFiles(int count) throws Exception {
        waitFor(() -> files().length == count);
    }

    private static void assertStableFiles(int count) throws Exception {
        awaitFiles(count);
        Thread.sleep(150);
        shadowOf(android.os.Looper.getMainLooper()).idle();
        assertEquals(count, files().length);
    }

    private Bundle destroyWithState() {
        Bundle state = new Bundle();
        controller.saveInstanceState(state);
        controller.destroy();
        controller = null;
        return state;
    }

    private void recreate() {
        Intent intent = new Intent(controller.get().getIntent());
        Bundle state = destroyWithState();
        controller = Robolectric.buildActivity(MainActivity.class, intent).create(state);
    }

    @Test public void viewIsImportedOnceAcrossRecreation() throws Exception {
        Intent intent = view("one");
        BooksProvider.BOOKS.put(intent.getData().toString(), new byte[]{1, 2, 3});
        controller = Robolectric.buildActivity(MainActivity.class, intent).create();
        assertStableFiles(1);
        recreate();
        assertStableFiles(1);
    }

    @Test public void viewDeliveredWithExistingStateIsImported() throws Exception {
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(Intent.ACTION_MAIN)).create();
        Bundle state = destroyWithState();
        Intent intent = view("two");
        BooksProvider.BOOKS.put(intent.getData().toString(), new byte[]{4, 5, 6});
        controller = Robolectric.buildActivity(MainActivity.class, intent).create(state);
        assertStableFiles(1);
        recreate();
        assertStableFiles(1);
    }

    @Test public void latestIntentWinsWithoutRecreationDuplicate() throws Exception {
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(Intent.ACTION_MAIN)).create();
        Intent first = view("first");
        Intent second = view("second");
        BooksProvider.BOOKS.put(first.getData().toString(), new byte[]{1});
        BooksProvider.BOOKS.put(second.getData().toString(), new byte[]{2});
        controller.get().onNewIntent(first);
        awaitFiles(1);
        controller.get().onNewIntent(second);
        assertStableFiles(2);
        assertEquals(second.getData(), controller.get().getIntent().getData());
        recreate();
        assertStableFiles(2);
        assertEquals(second.getData(), controller.get().getIntent().getData());
    }

    @Test public void launcherAndHistoryIntentsDoNotReopenBooks() throws Exception {
        Intent intent = view("old");
        BooksProvider.BOOKS.put(intent.getData().toString(), new byte[]{1});
        BooksProvider.failures = 1;
        controller = Robolectric.buildActivity(MainActivity.class, intent).create();
        waitFor(() -> BooksProvider.failures == 0);
        assertEquals(0, files().length);
        controller.get().onNewIntent(new Intent(Intent.ACTION_MAIN));
        recreate();
        assertStableFiles(0);
        Intent history = view("history");
        history.addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY);
        BooksProvider.BOOKS.put(history.getData().toString(), new byte[]{2});
        controller.get().onNewIntent(history);
        recreate();
        assertStableFiles(0);
    }

    @Test public void failedIntentRetriesOnRecreation() throws Exception {
        Intent intent = view("retry");
        BooksProvider.BOOKS.put(intent.getData().toString(), new byte[]{1, 2, 3});
        BooksProvider.failures = 1;
        controller = Robolectric.buildActivity(MainActivity.class, intent).create();
        waitFor(() -> BooksProvider.failures == 0);
        assertEquals(0, files().length);
        recreate();
        assertStableFiles(1);
        recreate();
        assertStableFiles(1);
    }

    // After the system has killed the app, the activity comes back with the intent of
    // its first launch, without changes made to it, and with the saved state.
    @Test public void importedBookStaysAwayAfterProcessDeath() throws Exception {
        Intent launch = view("death");
        BooksProvider.BOOKS.put(launch.getData().toString(), new byte[]{1, 2, 3});
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(launch)).create();
        awaitFiles(1);
        assertTrue(files()[0].delete());
        for (int i = 0; i < 2; i++) {
            Bundle state = destroyWithState();
            controller = Robolectric.buildActivity(MainActivity.class, new Intent(launch)).create(state);
            assertStableFiles(0);
        }
    }

    @Test public void firstBookStaysAwayAfterASecondOneAndProcessDeath() throws Exception {
        Intent launch = view("launch");
        Intent later = view("later");
        BooksProvider.BOOKS.put(launch.getData().toString(), new byte[]{1});
        BooksProvider.BOOKS.put(later.getData().toString(), new byte[]{2});
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(launch)).create();
        awaitFiles(1);
        controller.get().onNewIntent(later);
        awaitFiles(2);
        for (File file : files()) assertTrue(file.delete());
        for (int i = 0; i < 2; i++) {
            Bundle state = destroyWithState();
            controller = Robolectric.buildActivity(MainActivity.class, new Intent(launch)).create(state);
            assertStableFiles(0);
        }
    }

    @Test public void interruptedSecondBookIsFinishedAfterProcessDeath() throws Exception {
        Intent launch = view("launch");
        Intent later = view("later");
        BooksProvider.BOOKS.put(launch.getData().toString(), new byte[]{1});
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(launch)).create();
        awaitFiles(1);
        // The provider has no such book yet, so this copy does not finish.
        controller.get().onNewIntent(later);
        assertStableFiles(1);
        Bundle state = destroyWithState();
        BooksProvider.BOOKS.put(later.getData().toString(), new byte[]{2});
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(launch)).create(state);
        awaitFiles(2);
    }

    @Test public void anotherAppCannotReuseAnId() throws Exception {
        for (String name : new String[]{"mine", "yours"}) {
            Intent intent = view(name).putExtra("openId", "00000000-0000-0000-0000-000000000001")
                    .putExtra("ch.lkmc.satztatze.openId", "00000000-0000-0000-0000-000000000001");
            BooksProvider.BOOKS.put(intent.getData().toString(), name.getBytes());
            if (controller == null) controller = Robolectric.buildActivity(MainActivity.class, intent).create();
            else controller.get().onNewIntent(intent);
            awaitFiles(name.equals("mine") ? 1 : 2);
        }
    }

    @Test public void bookWaitingInTheOldInboxIsKept() throws Exception {
        File old = new File(RuntimeEnvironment.getApplication().getCacheDir(), "incoming");
        assertTrue(old.mkdirs());
        String name = "00000000-0000-0000-0000-000000000001-Old.epub";
        Files.write(new File(old, name).toPath(), new byte[]{1, 2, 3});
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(Intent.ACTION_MAIN)).create();
        assertStableFiles(1);
        assertEquals(name, files()[0].getName());
        assertFalse(old.exists());
    }

    @Test public void systemBarsFollowTheReadersAppearance() {
        controller = Robolectric.buildActivity(MainActivity.class, new Intent(Intent.ACTION_MAIN)).create().start().resume().visible();
        MainActivity activity = controller.get();
        MainActivity.Shell shell = activity.new Shell();
        var bars = androidx.core.view.WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView());
        for (boolean dark : new boolean[]{true, false}) {
            shell.theme(dark ? "dark" : "sepia", dark, dark ? "#0e1513" : "#f4ecdb");
            shell.theme("light", !dark, "red; }");
            org.robolectric.shadows.ShadowLooper.idleMainLooper();
            assertEquals(!dark, bars.isAppearanceLightStatusBars());
            assertEquals(!dark, bars.isAppearanceLightNavigationBars());
        }
    }
}
