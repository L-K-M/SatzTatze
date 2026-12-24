package ch.lkmc.satztatze;

import java.io.IOException;
import java.io.InputStream;
import java.util.Objects;

/** Reuses one provider stream for sequential chunks; all reads stay on the serial I/O thread. */
final class FolderReadSession {
    interface Opener {
        Opened open(long offset) throws Exception;
    }

    static final class Opened {
        final InputStream input;
        final long size;

        Opened(InputStream input, long size) {
            this.input = input;
            this.size = size;
        }
    }

    static final class Result {
        final byte[] bytes;
        final int length;

        Result(byte[] bytes, int length) {
            this.bytes = bytes;
            this.length = length;
        }
    }

    private InputStream input;
    private Object key;
    private long size;
    private long position;
    private boolean shutdown;

    Result read(Object key, long offset, int chunk, Opener opener) throws Exception {
        if (offset < 0 || chunk <= 0) throw new IOException();
        InputStream current = null, old = null;
        long currentSize = 0;
        synchronized (this) {
            if (shutdown) throw new IOException();
            if (input != null && position == offset && Objects.equals(this.key, key)) {
                current = input;
                currentSize = size;
            } else old = clearLocked();
        }
        close(old);
        old = null;
        if (current == null) {
            Opened opened = opener.open(offset);
            if (opened == null || opened.input == null) throw new IOException();
            synchronized (this) {
                if (!shutdown) {
                    input = opened.input;
                    this.key = key;
                    size = opened.size;
                    position = offset;
                    current = opened.input;
                    currentSize = opened.size;
                }
            }
            if (current == null) {
                close(opened.input);
                throw new IOException();
            }
        }
        try {
            int want = currentSize <= 0 ? chunk : (int) Math.min(chunk, currentSize - offset);
            if (want < 0) throw new IOException();
            byte[] buffer = new byte[want];
            int got = 0;
            while (got < want) {
                int n = current.read(buffer, got, want - got);
                if (n < 0) break;
                if (n == 0) {
                    int next = current.read();
                    if (next < 0) break;
                    buffer[got++] = (byte) next;
                } else got += n;
            }
            synchronized (this) {
                if (input == current) {
                    position = offset + got;
                    if (got < want || (currentSize > 0 && position >= currentSize)) old = clearLocked();
                }
            }
            close(old);
            return new Result(buffer, got);
        } catch (Exception error) {
            reset(current);
            throw error;
        }
    }

    void reset() {
        InputStream old;
        synchronized (this) { old = clearLocked(); }
        close(old);
    }

    void shutdown() {
        InputStream old;
        synchronized (this) {
            shutdown = true;
            old = clearLocked();
        }
        close(old);
    }

    private void reset(InputStream expected) {
        InputStream old = null;
        synchronized (this) { if (input == expected) old = clearLocked(); }
        if (old != expected) close(old);
        close(expected);
    }

    private InputStream clearLocked() {
        InputStream old = input;
        input = null;
        key = null;
        size = 0;
        position = 0;
        return old;
    }

    private static void close(InputStream input) {
        if (input == null) return;
        try { input.close(); } catch (Exception ignored) {}
    }
}
