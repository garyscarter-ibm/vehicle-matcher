package gcsp.api.approvals;

import static gcsp.api.approvals.ApprovalFixture.FULL;
import static gcsp.api.approvals.ApprovalFixture.order;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import gcsp.api.policy.PolicyService;
import gcsp.api.policy.RetainedFilePolicySource;
import gcsp.api.scenario.CountingDataSource;
import gcsp.api.scenario.ScenarioLifecycleSelection;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** The approval service reads the run's journey once per operation, however many orders it covers. */
class ApprovalScenarioSelectionTest {

    private static ApprovalService service(ApprovalFixture f, CountingDataSource counting) throws Exception {
        var adapter = new PolicyApprovalAdapter(new PolicyService(new RetainedFilePolicySource()),
                ctx -> Instant.parse("2026-11-13T12:00:00Z"), ApprovalFixture.ENV, "run-1",
                new ScenarioLifecycleSelection(counting::source)::read);
        return new ApprovalService(f.pool(), adapter, f.orders, f.status, new NoHandover());
    }

    private static void prepare(ApprovalFixture f, String scenario) throws Exception {
        f.update("INSERT INTO scenario_runs (environment_id, run_id, scenario_id, scenario_version, fixture_version, "
                + "policy_version, preparation_version, state, prepared_at) VALUES (?, 'run-1', ?, 'v', 'f', "
                + "'gcsp-policy-v1', 'p', 'prepared', now())", ApprovalFixture.ENV, scenario);
    }

    private static int tickAll(ApprovalService service, ApprovalFixture f, int times) {
        for (int i = 0; i < times; i++) assertInstanceOf(ApprovalResult.Ok.class, service.tick(f.ctx(), f.nextTick()));
        return times;
    }

    @Test
    void theDeclinedJourneyDeclinesEveryOrderWithOneScenarioLookupPerOperation() throws Exception {
        try (ApprovalFixture f = ApprovalFixture.create()) {
            prepare(f, "declined-order");
            CountingDataSource counting = new CountingDataSource(f.pool(), "scenario_runs");
            ApprovalService service = service(f, counting);
            for (String id : new String[] {"o-1", "o-2", "o-3", "o-4", "o-5"}) f.orders.ready(order(id, "paula", FULL));

            counting.reset();
            service.read(f.ctx(), f.greg.greg, "o-1");
            int read = counting.count();
            counting.reset();
            service.list(f.ctx(), f.greg.greg, null, 50);
            int list = counting.count();
            counting.reset();
            assertInstanceOf(ApprovalResult.Ok.class, service.tick(f.ctx(), f.nextTick()));
            int tickFive = counting.count();
            counting.reset();
            assertInstanceOf(ApprovalResult.Ok.class, service.reconcile(f.ctx(), 100));
            int reconcile = counting.count();
            System.out.printf("F627 scenario_runs SELECTs: read=%d list(5 orders)=%d tick(5 orders)=%d reconcile=%d%n", read,
                    list, tickFive, reconcile);
            assertEquals(1, read);
            assertEquals(1, list);
            assertEquals(1, tickFive);
            assertTrue(reconcile <= 1, "reconcile reads the journey at most once");

            for (int i = 0; i < 12; i++) tickAll(service, f, 1);
            for (String id : new String[] {"o-1", "o-5"}) {
                JsonNode view = ApprovalFixture.value(service.read(f.ctx(), f.greg.greg, id));
                assertEquals("declined", view.get("outcome").asText(), id);
            }
            assertEquals(5, f.count("SELECT count(*) FROM outbox_events WHERE event_type = 'approval-declined'"));
            assertEquals(1, f.count("SELECT count(*) FROM approval_decisions WHERE order_uuid = 'o-1' "
                    + "AND stage = 'sales-manager approval' AND reason_code = 'sales-manager-declined'"));
        }
    }

    @Test
    void oneOrderAndManyOrdersCostTheSameNumberOfLookups() throws Exception {
        try (ApprovalFixture f = ApprovalFixture.create()) {
            prepare(f, "declined-order");
            CountingDataSource counting = new CountingDataSource(f.pool(), "scenario_runs");
            ApprovalService service = service(f, counting);
            f.orders.ready(order("o-1", "paula", FULL));
            counting.reset();
            service.tick(f.ctx(), f.nextTick());
            int one = counting.count();
            for (int i = 2; i <= 9; i++) f.orders.ready(order("o-" + i, "paula", FULL));
            counting.reset();
            service.tick(f.ctx(), f.nextTick());
            int nine = counting.count();
            System.out.printf("F627 scenario_runs SELECTs per tick: 1 order=%d, 9 orders=%d%n", one, nine);
            assertEquals(1, one);
            assertEquals(one, nine);
        }
    }

    @Test
    void mainAndAnUnpreparedRunNeverDeclineAndNoOtherScenarioChangesTheSwitch() throws Exception {
        for (String scenario : new String[] {null, "main-successful-journey", "decline-then-change", "offer-expires"}) {
            try (ApprovalFixture f = ApprovalFixture.create()) {
                if (scenario != null) prepare(f, scenario);
                ApprovalService service = service(f, new CountingDataSource(f.pool(), "scenario_runs"));
                f.orders.ready(order("o-1", "paula", FULL));
                for (int i = 0; i < 12; i++) tickAll(service, f, 1);
                JsonNode view = ApprovalFixture.value(service.read(f.ctx(), f.greg.greg, "o-1"));
                assertEquals("sent-to-ordering", view.get("outcome").asText(), String.valueOf(scenario));
                assertEquals(0, f.count("SELECT count(*) FROM outbox_events WHERE event_type = 'approval-declined'"));
            }
        }
    }

    @Test
    void anUnreadableJourneyRefusesTheOperationRatherThanApprovingAsMain() throws Exception {
        try (ApprovalFixture f = ApprovalFixture.create()) {
            prepare(f, "declined-order");
            f.orders.ready(order("o-1", "paula", FULL));
            var adapter = new PolicyApprovalAdapter(new PolicyService(new RetainedFilePolicySource()),
                    ctx -> Instant.parse("2026-11-13T12:00:00Z"), ApprovalFixture.ENV, "run-1",
                    new ScenarioLifecycleSelection(() -> {
                        throw new IllegalStateException("down");
                    })::read);
            ApprovalService service = new ApprovalService(f.pool(), adapter, f.orders, f.status, new NoHandover());
            ApprovalResult read = service.read(f.ctx(), f.greg.greg, "o-1");
            ApprovalResult.Unavailable refused = assertInstanceOf(ApprovalResult.Unavailable.class, read);
            assertEquals("policy-source-unavailable", refused.code());
            assertFalse(f.count("SELECT count(*) FROM approval_orders") > 0);
        }
    }
}
