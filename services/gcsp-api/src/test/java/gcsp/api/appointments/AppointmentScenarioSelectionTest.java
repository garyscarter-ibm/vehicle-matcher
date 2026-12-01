package gcsp.api.appointments;

import static gcsp.api.appointments.ApptHarness.DELAY;
import static gcsp.api.appointments.ApptHarness.ORDER;
import static gcsp.api.appointments.ApptHarness.ok;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import gcsp.api.policy.PolicyService;
import gcsp.api.policy.RetainedFilePolicySource;
import gcsp.api.scenario.CountingDataSource;
import gcsp.api.scenario.ScenarioLifecycleSelection;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** The canonical seed policy through the real service: the proposed-handover journey flows through the real service, and the selection is read once per operation. */
class AppointmentScenarioSelectionTest {

    private static ApptHarness proposedJourney(CountingDataSource[] counter, String scenarioId) throws Exception {
        return ApptHarness.create(false, d -> {}, (Path file) -> {
            PolicyService policy = new PolicyService(new RetainedFilePolicySource());
            return new PolicyServiceAppointmentPolicy(policy, run -> counter[0] == null ? ScenarioLifecycleSelection.BASELINE
                    : new ScenarioLifecycleSelection(counter[0]::source).read(run));
        }).prepared(counter, scenarioId);
    }

    @Test
    void aSelectedRunProposesAndEachOperationReadsTheJourneyOnce() throws Exception {
        CountingDataSource[] counter = new CountingDataSource[1];
        try (ApptHarness h = proposedJourney(counter, "proposed-handover-time")) {
            for (int i = 0; i < 3; i++) h.stages.order("order-" + i, "employee-paula", 4);
            String slot = h.firstSlot();
            counter[0].reset();
            ok(h.request(h.paula, ORDER, slot, 0, "sel-0"));
            assertEquals(1, counter[0].count(), "one request reads the run's journey once, whatever its readbacks");
            for (int i = 0; i < 3; i++) ok(h.request(h.paula, "order-" + i, slot, 0, "sel-" + (i + 1)));
            counter[0].reset();
            h.read(h.paula);
            assertEquals(1, counter[0].count(), "one read is one lookup");
            h.advance(DELAY);
            counter[0].reset();
            JsonNode swept = h.tick();
            assertEquals(4, swept.get("orders").asInt());
            assertEquals(1, counter[0].count(), "a sweep binds once however many orders it visits");
            JsonNode view = h.read(h.paula);
            assertEquals("change-proposed", view.get("state").asText());
            assertEquals("The retailer proposed a different time.", h.fx.stringOf("SELECT outcome->>'reason' FROM "
                    + "synthetic_appointment_receipts WHERE operation_id LIKE '%:confirm' AND outcome->>'status' = 'proposed' "
                    + "AND outcome->>'orderUuid' = ?", ORDER));
        }
    }

    @Test
    void aSweepOverOneOrderAndOverManyReadTheJourneyTheSameNumberOfTimes() throws Exception {
        int[] reads = new int[2];
        for (int run = 0; run < 2; run++) {
            CountingDataSource[] counter = new CountingDataSource[1];
            try (ApptHarness h = proposedJourney(counter, "proposed-handover-time")) {
                int orders = run == 0 ? 1 : 6;
                String slot = h.firstSlot();
                for (int i = 0; i < orders; i++) {
                    h.stages.order("many-" + i, "employee-paula", 4);
                    ok(h.request(h.paula, "many-" + i, slot, 0, "many-cmd-" + i));
                }
                h.advance(DELAY);
                counter[0].reset();
                assertTrue(h.tick().get("orders").asInt() >= orders);
                reads[run] = counter[0].count();
            }
        }
        assertEquals(1, reads[0]);
        assertEquals(reads[0], reads[1], "the sweep's scenario lookups do not grow with the number of orders");
    }

    @Test
    void anUnselectedRunSchedulesAsBefore() throws Exception {
        CountingDataSource[] counter = new CountingDataSource[1];
        try (ApptHarness h = proposedJourney(counter, "main-successful-journey")) {
            ok(h.request(h.paula, h.firstSlot(), 0));
            h.advance(DELAY);
            h.tick();
            assertEquals("scheduled", h.read(h.paula).get("state").asText());
        }
    }
}
