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

    @Test
    void directScalarWritingMatchesJacksonText() {
        JsonNodeFactory f = JsonNodeFactory.instance;
        StringBuilder every = new StringBuilder();
        for (char c = 0; c < 0x300; c++) every.append(c);
        every.append("  ﻿🚗\uD83D");
        ArrayNode values = f.arrayNode().add(every.toString()).add("").add(0).add(-7).add(Long.MIN_VALUE).add(Integer.MAX_VALUE)
                .add(true).add(false).addNull().add(1.5).add(-0.0).add(new java.math.BigDecimal("1.10"))
                .add(java.math.BigInteger.TEN.pow(30));
        values.addObject().put(every.toString(), 1).put("b\"\\", "x");
        for (com.fasterxml.jackson.databind.JsonNode value : values) {
            String jackson = value.isObject() ? null : value.toString();
            if (jackson != null) assertEquals(jackson, Canonical.json(value));
        }
        assertEquals("{" + f.textNode(every.toString()) + ":1," + f.textNode("b\"\\") + ":\"x\"}", Canonical.json(values.get(values.size() - 1)));
    }
}
