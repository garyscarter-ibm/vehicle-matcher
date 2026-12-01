package gcsp.api.cases;

import static gcsp.api.cases.CaseHarness.ok;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import gcsp.api.persistence.RunContext;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** What the renewal-risk tick costs once other-renewal refusals are stored, and which other-renewal ids it refuses to store. */
class CaseRiskTickCostTest {

    static final String DIGEST = "0".repeat(64);
    static final RunContext SCOPE = new RunContext(CaseFixture.ENV, CaseFixture.RUN, "clock");

    CaseFixture f;
    CountingDataSource counting;
    CaseService service;
    int events;

    @BeforeEach
    void setUp() throws SQLException {
        f = CaseFixture.create();
        f.update("INSERT INTO employees (environment_id, run_id, employee_id) VALUES (?, ?, 'emp-paula')", CaseFixture.ENV, CaseFixture.RUN);
        slot("slot-paula", "renewal:emp-paula");
        counting = new CountingDataSource(f.pool());
        service = new CaseService(counting, f.policy, f.account, new OutboxCaseNotifications(), f.suitability,
                (environmentId, runId) -> Optional.ofNullable(f.clock));
    }

    @AfterEach
    void tearDown() throws SQLException {
        if (f != null) f.close();
    }

    private void slot(String slotId, String renewalId) throws SQLException {
        f.update("INSERT INTO entitlement_slots (environment_id, run_id, slot_id, employee_id, capacity, attributes) "
                + "VALUES (?, ?, ?, 'emp-paula', 1, ?::jsonb)", CaseFixture.ENV, CaseFixture.RUN, slotId,
                CaseJson.obj().put("renewalId", renewalId).toString());
    }

    /** Adds {@code n} approval-declined events, each naming the renewal, in two set-based statements. */
    private void declines(int n, String renewalId) throws SQLException {
        String payload = CaseJson.obj().put("employeeId", "emp-paula").put("orderUuid", "order-1").put("renewalId", renewalId)
                .put("occurredAt", CaseJson.iso(CaseFixture.NOW.minusSeconds(60))).toString();
        int from = events + 1;
        events += n;
        f.update("INSERT INTO command_receipts (environment_id, run_id, actor_id, command_id, command_type, input_digest, result, "
                + "run_revision) SELECT ?, ?, 'test', 'evt-' || g, 'test', ?, '{}'::jsonb, 1 FROM generate_series(?, ?) g",
                CaseFixture.ENV, CaseFixture.RUN, DIGEST, from, events);
        f.update("INSERT INTO outbox_events (environment_id, run_id, event_id, actor_id, command_id, event_type, payload, run_revision) "
                + "SELECT ?, ?, 'evt-' || g, 'test', 'evt-' || g, 'approval-declined', ?::jsonb, 1 FROM generate_series(?, ?) g",
                CaseFixture.ENV, CaseFixture.RUN, payload, from, events);
    }

    private JsonNode tick() {
        return ok(service.tick(SCOPE, CaseFixture.NOW, CaseFixture.POLICY));
    }

    /** Runs one tick and returns {statements, connections}. */
    private int[] measured() {
        int s = counting.statements.get();
        int c = counting.connections.get();
        tick();
        return new int[] {counting.statements.get() - s, counting.connections.get() - c};
    }

    @Test
    void aTickAfterTheFirstCostsTheSameFewStatementsHoweverManyRefusalsAreStored() throws SQLException {
        slot("slot-old", "renewal:old-paula");
        declines(1000, "renewal:old-paula");
        assertEquals(1000, tick().get("unsupported").asInt());
        int[] at1000 = measured();
        assertEquals(1000, f.count("SELECT count(*) FROM renewal_case_refusals"));
        declines(1000, "renewal:old-paula");
        assertEquals(1000, tick().get("unsupported").asInt());
        int[] at2000 = measured();
        assertEquals(2000, f.count("SELECT count(*) FROM renewal_case_refusals"));
        System.out.println("tick 2 with 1000 stored: statements=" + at1000[0] + " connections=" + at1000[1]
                + "; with 2000 stored: statements=" + at2000[0] + " connections=" + at2000[1]);
        assertEquals(at1000[0], at2000[0]);
        assertEquals(at1000[1], at2000[1]);
        assertTrue(at2000[0] <= 6 && at2000[1] <= 2, "statements=" + at2000[0] + " connections=" + at2000[1]);
        assertFalse(tick().has("unsupported"));
    }

    @Test
    void concurrentTicksStoreEachNewRefusalOnceAndCountItOnce() throws Exception {
        slot("slot-old", "renewal:old-paula");
        declines(40, "renewal:old-paula");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> run = () -> tick().path("unsupported").asInt(0);
            Future<Integer> a = pool.submit(run);
            Future<Integer> b = pool.submit(run);
            assertEquals(40, a.get() + b.get());
        } finally {
            pool.shutdownNow();
        }
        assertEquals(40, f.count("SELECT count(*) FROM renewal_case_refusals"));
        assertFalse(tick().has("unsupported"));
    }

    @Test
    void anOtherRenewalIdThatIsEmptyOrOver128CharactersIsSkippedAndDoesNotFailTheTick() throws SQLException {
        String longest = "r".repeat(128);
        String tooLong = "r".repeat(129);
        slot("slot-empty", "");
        slot("slot-long", tooLong);
        slot("slot-128", longest);
        declines(1, "");
        declines(1, tooLong);
        declines(1, longest);
        JsonNode r = tick();
        assertEquals(1, r.get("unsupported").asInt());
        assertEquals(1, f.count("SELECT count(*) FROM renewal_case_refusals"));
        assertEquals(1, f.count("SELECT count(*) FROM renewal_case_refusals WHERE renewal_id = ?", longest));
        assertFalse(tick().has("unsupported"));
    }
}
