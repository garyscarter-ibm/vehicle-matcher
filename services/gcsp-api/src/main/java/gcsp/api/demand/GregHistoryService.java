package gcsp.api.demand;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.io.InputStream;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import javax.sql.DataSource;

/** Greg's release history: 12 seeded weekly releases, then each real release of the run counted from custody and offers. */
public final class GregHistoryService {

    static final String SEED = "/gcsp/scenario/greg-history-v1.json";
    private static final int SEEDED = 12;
    private static final String CLOCK = "SELECT r.status, k.clock_instant, k.starts_at FROM runs r LEFT JOIN run_clocks k "
            + "ON k.environment_id = r.environment_id AND k.run_id = r.run_id WHERE r.environment_id = ? AND r.run_id = ?";
    /** Per release: its cars, those held by a Buddy offer and those held by a cart (the presenter TOTALS custody counting). */
    static final String RELEASES = """
            WITH holds AS (
              SELECT order_uuid, count(*) AS n, min(hold_type) AS type FROM custody_holds
              WHERE environment_id = ? AND run_id = ?
                AND state IN ('active','claim-pending','release-pending','selection-pending','allocated')
              GROUP BY order_uuid
            )
            SELECT r.tranche_id, r.released_at, count(ids.id),
              count(*) FILTER (WHERE h.n = 1 AND h.type = 'buddy-offer'),
              count(*) FILTER (WHERE h.n = 1 AND h.type = 'cart')
            FROM stock_releases r CROSS JOIN LATERAL jsonb_array_elements_text(r.order_uuids) AS ids(id)
            LEFT JOIN holds h ON h.order_uuid = ids.id
            WHERE r.environment_id = ? AND r.run_id = ?
            GROUP BY r.tranche_id, r.released_at ORDER BY r.released_at, r.tranche_id
            """;
    /** Offer outcomes of the run, counted as the presenter's Allocation figures count them. */
    static final String OFFERS = """
            SELECT count(*),
              count(*) FILTER (WHERE o.state = 'accepted' AND h.state = 'allocated'),
              count(*) FILTER (WHERE o.state IN ('declined','rejected') AND h.state = 'released'
                AND h.attributes->>'releaseReason' = 'offer-declined'),
              count(*) FILTER (WHERE o.state = 'expired')
            FROM buddy_offers o LEFT JOIN custody_holds h
              ON h.environment_id = o.environment_id AND h.run_id = o.run_id AND h.hold_id = o.hold_id
            WHERE o.environment_id = ? AND o.run_id = ?
            """;

    private final DataSource dataSource;
    private final JsonNode seed;

    public GregHistoryService(DataSource dataSource) {
        this.dataSource = dataSource;
        this.seed = loadSeed();
    }

    /** No role check here: the HTTP layer requires Greg before calling. */
    public DemandResult read(DemandScope scope) {
        try (Connection c = dataSource.getConnection()) {
            boolean auto = c.getAutoCommit();
            boolean readOnly = c.isReadOnly();
            int isolation = c.getTransactionIsolation();
            try {
                c.setAutoCommit(false);
                c.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
                c.setReadOnly(true);
                return project(c, scope);
            } finally {
                try {
                    c.rollback();
                } finally {
                    c.setReadOnly(readOnly);
                    c.setTransactionIsolation(isolation);
                    c.setAutoCommit(auto);
                }
            }
        } catch (SQLException | RuntimeException e) {
            return unavailable();
        }
    }

    private DemandResult project(Connection c, DemandScope scope) throws SQLException {
        Instant asOf;
        LocalDate start;
        try (PreparedStatement ps = c.prepareStatement(CLOCK)) {
            ps.setString(1, scope.environmentId());
            ps.setString(2, scope.runId());
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next() || !"active".equals(rs.getString(1))) return DemandResult.Refusal.staleRun();
                OffsetDateTime now = rs.getObject(2, OffsetDateTime.class);
                OffsetDateTime starts = rs.getObject(3, OffsetDateTime.class);
                if (now == null || starts == null) return unavailable();
                asOf = now.toInstant();
                start = starts.withOffsetSameInstant(ZoneOffset.UTC).toLocalDate();
            }
        }
        ObjectNode out = Demand.obj();
        out.put("runId", scope.runId()).put("asOf", asOf.toString());
        ArrayNode releases = out.putArray("releases");
        JsonNode counts = seed.path("releases");
        for (int i = 0; i < SEEDED; i++) {
            release(releases, String.format("seed-%02d", i + 1), start.minusWeeks(SEEDED - i).toString(), false,
                    counts.path("released").get(i).asInt(), counts.path("buddy").get(i).asInt(), counts.path("manual").get(i).asInt());
        }
        try (PreparedStatement ps = c.prepareStatement(RELEASES)) {
            ps.setString(1, scope.environmentId());
            ps.setString(2, scope.runId());
            ps.setString(3, scope.environmentId());
            ps.setString(4, scope.runId());
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String date = rs.getObject(2, OffsetDateTime.class).withOffsetSameInstant(ZoneOffset.UTC).toLocalDate().toString();
                    release(releases, rs.getString(1), date, true, rs.getInt(3), rs.getInt(4), rs.getInt(5));
                }
            }
        }
        long[] live = new long[4];
        try (PreparedStatement ps = c.prepareStatement(OFFERS)) {
            ps.setString(1, scope.environmentId());
            ps.setString(2, scope.runId());
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                for (int i = 0; i < live.length; i++) live[i] = rs.getLong(i + 1);
            }
        }
        JsonNode offers = seed.path("offers");
        out.putObject("offers").put("made", offers.path("made").asLong() + live[0])
                .put("accepted", offers.path("accepted").asLong() + live[1])
                .put("declined", offers.path("declined").asLong() + live[2])
                .put("expired", offers.path("expired").asLong() + live[3])
                .put("averageHoursToAnswer", offers.path("averageHoursToAnswer").asLong());
        out.set("declineReasons", seed.path("declineReasons").deepCopy());
        out.set("demandVsSupply", seed.path("demandVsSupply").deepCopy());
        ObjectNode next = seed.path("nextOrder").deepCopy();
        ObjectNode last = (ObjectNode) next.path("lastOrder");
        long days = last.remove("confirmedDaysBeforeRunStart").asLong();
        last.put("confirmedOn", start.minusDays(days).toString());
        out.set("nextOrder", next);
        return new DemandResult.Ok(out);
    }

    private static void release(ArrayNode into, String id, String date, boolean live, int released, int buddy, int manual) {
        into.addObject().put("releaseId", id).put("date", date).put("live", live).put("released", released)
                .put("buddy", buddy).put("manual", manual).put("notTaken", released - buddy - manual);
    }

    private static DemandResult unavailable() {
        return new DemandResult.Refusal(503, "unavailable", "history-unavailable", "The release history is unavailable.", true);
    }

    private static JsonNode loadSeed() {
        try (InputStream in = GregHistoryService.class.getResourceAsStream(SEED)) {
            if (in == null) throw new IllegalStateException(SEED + " is not packaged");
            JsonNode n = Demand.M.readTree(in);
            for (String k : new String[] {"released", "buddy", "manual"}) {
                if (n.path("releases").path(k).size() != SEEDED) throw new IllegalStateException(SEED + " needs 12 " + k + " figures");
            }
            return n;
        } catch (IOException e) {
            throw new IllegalStateException(SEED + " cannot be read", e);
        }
    }
}
