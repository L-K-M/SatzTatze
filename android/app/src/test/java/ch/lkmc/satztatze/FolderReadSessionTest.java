package ch.lkmc.satztatze;

import org.junit.Test;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import static org.junit.Assert.*;

public final class FolderReadSessionTest {
    private static final class Source implements FolderReadSession.Opener {
        final byte[] data;
        final long size;
        final List<TrackingInputStream> streams = new ArrayList<>();
        int opens, skipped, read, closes;
        boolean failReads;

        Source(byte[] data, long size) {
            this.data = data;
            this.size = size;
        }

        @Override public FolderReadSession.Opened open(long offset) throws Exception {
            opens++;
            TrackingInputStream input = new TrackingInputStream(this);
            streams.add(input);
            long remaining = offset;
            while (remaining > 0) {
                long step = input.skip(remaining);
                if (step <= 0) {
                    if (input.read() < 0) throw new IOException();
                    step = 1;
                }
                remaining -= step;
            }
            return new FolderReadSession.Opened(input, size);
        }
    }

    private static final class TrackingInputStream extends InputStream {
        final Source source;
        int position;
        boolean closed;

        TrackingInputStream(Source source) { this.source = source; }

        @Override public int read() throws IOException {
            if (closed || source.failReads) throw new IOException();
            if (position >= source.data.length) return -1;
            source.read++;
            return source.data[position++] & 255;
        }

        @Override public long skip(long count) throws IOException {
            if (closed) throw new IOException();
            if (count <= 0) return 0;
            long step = Math.min(count, source.data.length - position);
            position += step;
            source.skipped += step;
            return step;
        }

        @Override public void close() {
            if (!closed) {
                closed = true;
                source.closes++;
            }
        }
    }

    private static byte[] bytes(FolderReadSession.Result result) {
        return Arrays.copyOf(result.bytes, result.length);
    }

    private static byte[] data(int length) {
        byte[] data = new byte[length];
        for (int i = 0; i < length; i++) data[i] = (byte) i;
        return data;
    }

    @Test public void sequentialChunksOpenProviderOnce() throws Exception {
        Source source = new Source(data(10), 10);
        FolderReadSession session = new FolderReadSession();
        assertArrayEquals(data(4), bytes(session.read("book", 0, 4, source)));
        assertArrayEquals(Arrays.copyOfRange(source.data, 4, 8), bytes(session.read("book", 4, 4, source)));
        assertEquals(0, source.closes);
        assertArrayEquals(Arrays.copyOfRange(source.data, 8, 10), bytes(session.read("book", 8, 4, source)));
        assertEquals(1, source.opens);
        assertEquals(0, source.skipped);
        assertEquals(10, source.read);
        assertEquals(1, source.closes);
    }

    @Test public void knownSizeClosesAtExactChunkBoundary() throws Exception {
        Source source = new Source(data(8), 8);
        FolderReadSession session = new FolderReadSession();
        session.read("book", 0, 4, source);
        assertEquals(0, source.closes);
        assertEquals(4, session.read("book", 4, 4, source).length);
        assertEquals(1, source.opens);
        assertEquals(1, source.closes);
    }

    @Test public void unknownSizeReadsThroughEofWithoutReopening() throws Exception {
        Source source = new Source(data(8), -1);
        FolderReadSession session = new FolderReadSession();
        session.read("book", 0, 4, source);
        session.read("book", 4, 4, source);
        assertEquals(0, source.closes);
        assertEquals(0, session.read("book", 8, 4, source).length);
        assertEquals(1, source.opens);
        assertEquals(8, source.read);
        assertEquals(1, source.closes);
    }

    @Test public void truncatedKnownSizeReturnsShortReadsAndCloses() throws Exception {
        Source source = new Source(data(6), 10);
        FolderReadSession session = new FolderReadSession();
        session.read("book", 0, 4, source);
        assertEquals(2, session.read("book", 4, 4, source).length);
        assertEquals(1, source.closes);
        assertEquals(0, session.read("book", 6, 4, source).length);
        assertEquals(2, source.opens);
        assertEquals(6, source.skipped);
        assertEquals(2, source.closes);
    }

    @Test public void outOfOrderOffsetReopensAndSkips() throws Exception {
        Source source = new Source(data(10), 10);
        FolderReadSession session = new FolderReadSession();
        session.read("book", 0, 4, source);
        assertArrayEquals(Arrays.copyOfRange(source.data, 6, 10), bytes(session.read("book", 6, 4, source)));
        assertEquals(2, source.opens);
        assertEquals(6, source.skipped);
        assertEquals(2, source.closes);
    }

    @Test public void differentFileReopensEvenAtTheSamePosition() throws Exception {
        Source source = new Source(data(10), 10);
        FolderReadSession session = new FolderReadSession();
        session.read("first", 0, 4, source);
        session.read("second", 4, 4, source);
        assertEquals(2, source.opens);
        assertEquals(4, source.skipped);
        assertEquals(1, source.closes);
        session.reset();
        assertEquals(2, source.closes);
    }

    @Test public void readErrorClosesAndAllowsRetry() throws Exception {
        Source source = new Source(data(10), 10);
        source.failReads = true;
        FolderReadSession session = new FolderReadSession();
        assertThrows(IOException.class, () -> session.read("book", 0, 4, source));
        assertEquals(1, source.closes);
        source.failReads = false;
        assertEquals(4, session.read("book", 0, 4, source).length);
        assertEquals(2, source.opens);
        session.shutdown();
        assertEquals(2, source.closes);
    }

    @Test public void resetAndShutdownReleaseTheProviderStream() throws Exception {
        Source source = new Source(data(10), 10);
        FolderReadSession session = new FolderReadSession();
        session.read("book", 0, 4, source);
        session.reset();
        assertEquals(1, source.closes);
        session.read("book", 4, 4, source);
        assertEquals(2, source.opens);
        assertEquals(4, source.skipped);
        session.shutdown();
        assertEquals(2, source.closes);
        assertThrows(IOException.class, () -> session.read("book", 8, 4, source));
        assertEquals(2, source.opens);
    }

    @Test public void shutdownReleasesBlockedRead() throws Exception {
        CountDownLatch reading = new CountDownLatch(1), closed = new CountDownLatch(1);
        InputStream blocking = new InputStream() {
            @Override public int read() throws IOException {
                reading.countDown();
                try {
                    if (!closed.await(5, TimeUnit.SECONDS)) throw new IOException("timeout");
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt();
                    throw new IOException();
                }
                throw new IOException("closed");
            }
            @Override public void close() { closed.countDown(); }
        };
        FolderReadSession session = new FolderReadSession();
        ExecutorService executor = Executors.newSingleThreadExecutor();
        try {
            Future<Integer> result = executor.submit(() -> {
                try {
                    return session.read("book", 0, 4,
                            offset -> new FolderReadSession.Opened(blocking, 10)).length;
                } catch (IOException error) { return -1; }
            });
            assertTrue(reading.await(5, TimeUnit.SECONDS));
            session.shutdown();
            assertEquals(-1, result.get(5, TimeUnit.SECONDS).intValue());
            assertEquals(0, closed.getCount());
        } finally { executor.shutdownNow(); }
    }

    @Test public void invalidOffsetDoesNotOpenProvider() {
        Source source = new Source(data(10), 10);
        FolderReadSession session = new FolderReadSession();
        assertThrows(IOException.class, () -> session.read("book", -1, 4, source));
        assertEquals(0, source.opens);
    }
}
