package gcsp.api.persistence;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.TextNode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.TreeSet;

/** Canonical JSON (sorted keys, no whitespace) and its SHA-256 hex digest. */
public final class Canonical {

    private Canonical() {}

    /** Flushed text is whole tokens, so UTF-8 encoding a flush never splits a surrogate pair. */
    private static final int FLUSH_AT = 1 << 16;

    public static String json(JsonNode node) {
        StringBuilder sb = new StringBuilder();
        write(node, sb, null);
        return sb.toString();
    }

    /** Streams the canonical text through SHA-256, so a large value never becomes one string. */
    public static String digest(JsonNode node) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            stream(node, bytes -> sha.update(bytes));
            return HexFormat.of().formatHex(sha.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** UTF-8 byte length of {@link #json}, counted without building the whole string. */
    public static long utf8Length(JsonNode node) {
        long[] total = {0};
        stream(node, bytes -> total[0] += bytes.length);
        return total[0];
    }

    private static void stream(JsonNode node, java.util.function.Consumer<byte[]> sink) {
        StringBuilder sb = new StringBuilder();
        java.util.function.Consumer<StringBuilder> flush = b -> {
            sink.accept(b.toString().getBytes(StandardCharsets.UTF_8));
            b.setLength(0);
        };
        write(node, sb, flush);
        flush.accept(sb);
    }

    private static void write(JsonNode n, StringBuilder sb, java.util.function.Consumer<StringBuilder> flush) {
        if (flush != null && sb.length() >= FLUSH_AT) flush.accept(sb);
        if (n == null || n.isMissingNode()) {
            sb.append("null");
        } else if (n.isObject()) {
            sb.append('{');
            boolean first = true;
            for (String name : new TreeSet<>(iterable(n))) {
                if (!first) sb.append(',');
                first = false;
                quote(name, sb);
                sb.append(':');
                write(n.get(name), sb, flush);
            }
            sb.append('}');
        } else if (n.isArray()) {
            sb.append('[');
            for (int i = 0; i < n.size(); i++) {
                if (i > 0) sb.append(',');
                write(n.get(i), sb, flush);
            }
            sb.append(']');
        } else if (n.isTextual()) {
            quote(n.textValue(), sb);
        } else if (n.isInt() || n.isLong()) {
            sb.append(n.longValue());
        } else if (n.isBoolean() || n.isNull()) {
            sb.append(n.isNull() ? "null" : n.booleanValue() ? "true" : "false");
        } else {
            sb.append(n);
        }
    }

    /** Jackson's default string escaping, written directly: toString() built a serializer per scalar. */
    static void quote(String s, StringBuilder sb) {
        sb.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                case '\b' -> sb.append("\\b");
                case '\f' -> sb.append("\\f");
                default -> {
                    if (c < 0x20) sb.append("\\u00").append(HEX[c >> 4]).append(HEX[c & 0xF]);
                    else sb.append(c);
                }
            }
        }
        sb.append('"');
    }

    private static final char[] HEX = "0123456789ABCDEF".toCharArray();

    private static java.util.List<String> iterable(JsonNode n) {
        java.util.List<String> names = new java.util.ArrayList<>();
        n.fieldNames().forEachRemaining(names::add);
        return names;
    }
}
