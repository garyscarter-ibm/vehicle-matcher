package gcsp.api.scenario;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ScenarioCatalogueTest {

    private static final Set<String> CAPABILITIES = Set.of("brief-confirmation", "stock-release", "buddy-allocation",
            "buddy-offers", "captured-notifications", "offer-decisions", "brief-change", "order-handoff");

    private ScenarioCatalogue catalogue(Set<String> capabilities) {
        return ScenarioCatalogue.build(DemoPreparationFile.load(), "gcsp-policy-v1", "clock-v1", "fixtures-v1",
                "2026-11-25T09:00:00.000Z", JsonNodeFactory.instance.objectNode(), capabilities);
    }

    private static final Set<String> REVIEWED = Set.of(MainJourneyStart.SCENARIO_ID, MainJourneyStart.DECLINED_ORDER_ID,
            MainJourneyStart.PROPOSED_HANDOVER_ID);

    @Test
    void onlyTheReviewedJourneysHaveALoaderAndTheLifecycleOnesNeedTheirSyntheticProviders() {
        Set<String> all = new HashSet<>(CAPABILITIES);
        all.add("synthetic-approvals");
        all.add("synthetic-appointments");
        ScenarioCatalogue catalogue = catalogue(all);
        for (var scenario : DemoPreparationFile.load().scenarios()) {
            String id = scenario.path("scenarioId").asText();
            var entry = catalogue.find(id).orElseThrow();
            assertEquals(REVIEWED.contains(id), MainJourneyStart.supports(id), id);
            if (entry.mechanics() || REVIEWED.contains(id)) {
                assertTrue(entry.available(), id);
            } else {
                assertFalse(entry.available());
                assertEquals(scenario.path("requiredCapabilities").size(), entry.missingCapabilities().size());
            }
        }
        var declined = catalogue(CAPABILITIES).find(MainJourneyStart.DECLINED_ORDER_ID).orElseThrow();
        assertFalse(declined.available());
        assertEquals(java.util.List.of("synthetic-approvals"), declined.missingCapabilities());
        assertTrue(catalogue(CAPABILITIES).find(MainJourneyStart.SCENARIO_ID).orElseThrow().available());
        var proposed = catalogue(CAPABILITIES).find(MainJourneyStart.PROPOSED_HANDOVER_ID).orElseThrow();
        assertEquals(java.util.List.of("synthetic-approvals", "synthetic-appointments"), proposed.missingCapabilities());
        Set<String> approvalsOnly = new HashSet<>(CAPABILITIES);
        approvalsOnly.add("synthetic-approvals");
        var half = catalogue(approvalsOnly).find(MainJourneyStart.PROPOSED_HANDOVER_ID).orElseThrow();
        assertFalse(half.available(), "reaching handover opening needs approvals as well as appointments");
        assertEquals(java.util.List.of("synthetic-appointments"), half.missingCapabilities());
        assertTrue(catalogue(approvalsOnly).find(MainJourneyStart.DECLINED_ORDER_ID).orElseThrow().available());
    }

    @Test
    void theProposedHandoverJourneyKeepsMainsStartingInputsAndSelectsOnlyTheProposalSwitch() {
        var file = DemoPreparationFile.load();
        var main = file.scenario(MainJourneyStart.SCENARIO_ID).orElseThrow().path("inputs");
        var proposed = file.scenario(MainJourneyStart.PROPOSED_HANDOVER_ID).orElseThrow();
        assertEquals(main.path("briefs"), proposed.path("inputs").path("briefs"));
        assertEquals(main.path("stockTranches"), proposed.path("inputs").path("stockTranches"));
        assertEquals(main.path("pendingOperations"), proposed.path("inputs").path("pendingOperations"));
        var lifecycle = proposed.path("inputs").path("lifecycle");
        assertEquals(1, lifecycle.size());
        assertEquals(1, lifecycle.path("lifecycle.appointments.scenario.v1").size());
        assertTrue(lifecycle.path("lifecycle.appointments.scenario.v1").path("proposeChange").booleanValue());
        assertEquals("proposed-handover-time-inputs-v1", proposed.path("fixtureVersion").asText());
        assertEquals("FUCQ-627", proposed.path("ownerStory").asText());
        assertEquals("FUCQ-433", proposed.path("epics").path(0).asText());
    }

    @Test
    void theDeclinedJourneyKeepsMainsStartingInputsAndSelectsOnlyTheDeclineSwitch() {
        var file = DemoPreparationFile.load();
        var main = file.scenario(MainJourneyStart.SCENARIO_ID).orElseThrow().path("inputs");
        var declined = file.scenario(MainJourneyStart.DECLINED_ORDER_ID).orElseThrow();
        assertEquals(main.path("briefs"), declined.path("inputs").path("briefs"));
        assertEquals(main.path("stockTranches"), declined.path("inputs").path("stockTranches"));
        assertEquals(main.path("pendingOperations"), declined.path("inputs").path("pendingOperations"));
        assertFalse(main.has("lifecycle"));
        var lifecycle = declined.path("inputs").path("lifecycle");
        assertEquals(1, lifecycle.size());
        assertEquals(1, lifecycle.path("lifecycle.approval.declineScenario.v1").size());
        assertTrue(lifecycle.path("lifecycle.approval.declineScenario.v1").path("enabled").booleanValue());
        assertEquals("declined-order-inputs-v1", declined.path("fixtureVersion").asText());
    }

    @Test
    void mainReportsOnlyTheActuallyMissingRequiredCapability() {
        for (String missing : CAPABILITIES) {
            Set<String> available = new HashSet<>(CAPABILITIES);
            available.remove(missing);
            var main = catalogue(available).find(MainJourneyStart.SCENARIO_ID).orElseThrow();
            assertFalse(main.available());
            assertEquals(java.util.List.of(missing), main.missingCapabilities());
        }
        assertTrue(catalogue(Set.of()).mechanics().available());
    }
}
