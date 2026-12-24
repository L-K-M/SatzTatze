package ch.lkmc.satztatze;

import android.app.Application;
import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Comparator;
import java.util.stream.Stream;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public final class EpubInboxTest {
    private static final String FIRST = "00000000-0000-0000-0000-000000000001";
    private static final String SECOND = "00000000-0000-0000-0000-000000000002";
    private File temp, cache, source;
    private SharedPreferences prefs;
    private ContentResolver resolver;
    private EpubInbox inbox;

    @Before public void setUp() throws Exception {
        temp = Files.createTempDirectory("satztatze-inbox").toFile();
        cache = new File(temp, "cache");
        source = new File(temp, "Book.epub");
        Files.write(source.toPath(), new byte[]{1, 2, 3});
        Application context = RuntimeEnvironment.getApplication();
        prefs = context.getSharedPreferences("inbox-test", Context.MODE_PRIVATE);
        prefs.edit().clear().apply();
        resolver = context.getContentResolver();
        inbox = new EpubInbox(cache, prefs);
    }

    @After public void tearDown() throws Exception {
        try (Stream<java.nio.file.Path> paths = Files.walk(temp.toPath())) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> path.toFile().delete());
        }
    }

    private void receive(String id) throws Exception {
        inbox.receive(resolver, Uri.fromFile(source), "application/epub+zip", id);
    }

    private File[] files() {
        File[] files = new File(cache, "incoming").listFiles((dir, name) -> name.endsWith(".epub"));
        return files == null ? new File[0] : files;
    }

    @Test public void completedIntentSurvivesRecreationWithoutDuplicate() throws Exception {
        receive(FIRST);
        inbox = new EpubInbox(cache, prefs);
        receive(FIRST);
        File[] files = files();
        assertEquals(1, files.length);
        assertTrue(files[0].getName().startsWith(FIRST + "-"));
        assertArrayEquals(new byte[]{1, 2, 3}, Files.readAllBytes(files[0].toPath()));
    }

    @Test public void existingFileRepairsLostCompletionPreference() throws Exception {
        receive(FIRST);
        prefs.edit().clear().apply();
        inbox = new EpubInbox(cache, prefs);
        receive(FIRST);
        assertEquals(1, files().length);
        assertEquals(FIRST, prefs.getString("completedOpen", null));
    }

    @Test public void acknowledgedCopyIsNotReimportedOnRecreation() throws Exception {
        receive(FIRST);
        File[] files = files();
        assertEquals(1, files.length);
        assertTrue(files[0].delete());
        inbox = new EpubInbox(cache, prefs);
        receive(FIRST);
        assertEquals(0, files().length);
    }

    @Test public void newIntentImportsLatestContent() throws Exception {
        receive(FIRST);
        Files.write(source.toPath(), new byte[]{4, 5, 6, 7});
        receive(SECOND);
        File[] files = files();
        assertEquals(2, files.length);
        for (File file : files) {
            if (file.getName().startsWith(FIRST + "-"))
                assertArrayEquals(new byte[]{1, 2, 3}, Files.readAllBytes(file.toPath()));
            if (file.getName().startsWith(SECOND + "-"))
                assertArrayEquals(new byte[]{4, 5, 6, 7}, Files.readAllBytes(file.toPath()));
        }
    }

    @Test public void invalidIntentIdIsRejected() {
        assertThrows(IOException.class, () -> receive("../bad"));
        assertEquals(0, files().length);
    }

    @Test public void waitingBooksAreLimitedInNumber() throws Exception {
        for (int i = 1; i <= 8; i++) receive("00000000-0000-0000-0000-00000000000" + i);
        assertThrows(IOException.class, () -> receive("00000000-0000-0000-0000-000000000009"));
        assertEquals(8, files().length);
        assertTrue(files()[0].delete());
        receive("00000000-0000-0000-0000-000000000009");
        assertEquals(8, files().length);
    }

    @Test public void waitingBooksAreLimitedInSizeWithTheNewOne() throws Exception {
        receive(FIRST);
        try (java.io.RandomAccessFile big = new java.io.RandomAccessFile(files()[0], "rw")) {
            big.setLength(192L * 1024 * 1024 - 2);
        }
        assertThrows(IOException.class, () -> receive(SECOND));
        assertEquals(1, files().length);
        try (java.io.RandomAccessFile big = new java.io.RandomAccessFile(files()[0], "rw")) {
            big.setLength(192L * 1024 * 1024 - 3);
        }
        receive(SECOND);
        assertEquals(2, files().length);
    }

    @Test public void leftoverOfAnInterruptedCopyIsRemoved() throws Exception {
        receive(FIRST);
        File partial = new File(new File(cache, "incoming"), "book123.partial");
        Files.write(partial.toPath(), new byte[]{1});
        receive(SECOND);
        assertFalse(partial.exists());
        assertEquals(2, files().length);
    }
}
