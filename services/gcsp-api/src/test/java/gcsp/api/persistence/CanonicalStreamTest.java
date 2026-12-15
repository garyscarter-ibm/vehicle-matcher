package gcsp.api.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;

/** Streamed digest and length equal the whole-string canonical text, across many flush boundaries. */
class CanonicalStreamTest {

    @Test
    void streamedDigestAndLengthMatchTheWholeCanonicalText() throws Exception {
        JsonNodeFactory f = JsonNodeFactory.instance;
        ArrayNode rows = f.arrayNode();
        for (int i = 0; i < 4000; i++) {
            rows.addObject().put("z", i).put("name", "Café 🚗 " + i).put("a", i * 0.5).putNull("n")
                    .putObject("nested").put("quote", "\"\\\n").put("flag", i % 2 == 0);
        }
        byte[] whole = Canonical.json(rows).getBytes(StandardCharsets.UTF_8);
        assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(whole)), Canonical.digest(rows));
        assertEquals(whole.length, Canonical.utf8Length(rows));
        assertEquals(Canonical.json(f.textNode("x")).length(), Canonical.utf8Length(f.textNode("x")));
    }
}
