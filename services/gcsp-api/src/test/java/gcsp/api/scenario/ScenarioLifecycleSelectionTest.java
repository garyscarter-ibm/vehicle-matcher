package gcsp.api.scenario;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import gcsp.api.persistence.RunContext;
import java.sql.SQLException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** The run's prepared journey selects the lifecycle switches, from its own environment and run only. */
class ScenarioLifecycleSelectionTest {

    private static final RunContext RUN = new RunContext(ScenarioFixture.ENV, "run-1", "test");
    private ScenarioFixture fx;
    private CountingDataSource counting;
    private ScenarioLifecycleSelection selection;

    @BeforeEach
    void open() throws Exception {
        fx = ScenarioFixture.create();
        counting = new CountingDataSource(fx.pool(), "scenario_runs");
        selection = new ScenarioLifecycleSelection(counting::source);
    }

    @AfterEach
    void close() throws Exception {
        if (fx != null) fx.close();
    }

    /** A prepared row is final, so each case gets its own (retired) run to carry it. */
    private RunContext prepared(String run, String scenario, String state) throws SQLException {
        fx.update("INSERT INTO runs (environment_id, run_id, status, retired_at) VALUES (?, ?, 'retired', now())",
                ScenarioFixture.ENV, run);
        fx.update("INSERT INTO scenario_runs (environment_id, run_id, scenario_id, scenario_version, fixture_version, "
                + "policy_version, preparation_version, state, prepared_at) VALUES (?, ?, ?, 'v', 'f', 'gcsp-policy-v1', 'p', ?, "
                + "CASE WHEN ? = 'prepared' THEN now() END)", ScenarioFixture.ENV, run, scenario, state, state);
        return new RunContext(ScenarioFixture.ENV, run, "test");
    }

    @Test
    void theDeclinedJourneySelectsOnlyTheDeclineSwitchAndAnUnselectedRunIsBaseline() throws Exception {
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(RUN), "no scenario row yet");
        RunContext preparing = prepared("run-preparing", MainJourneyStart.DECLINED_ORDER_ID, "preparing");
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(preparing), "an unfinished preparation selects nothing");
        RunContext done = prepared("run-declined", MainJourneyStart.DECLINED_ORDER_ID, "prepared");
        var chosen = selection.read(done);
        assertTrue(chosen.available());
        assertTrue(chosen.declineEnabled());
        assertFalse(chosen.proposeChangeEnabled(), "the declined journey selects no appointment switch");
    }

    @Test
    void theProposedHandoverJourneySelectsOnlyTheProposalSwitchAndRespectsTheSameBoundaries() throws Exception {
        RunContext preparing = prepared("run-preparing", MainJourneyStart.PROPOSED_HANDOVER_ID, "preparing");
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(preparing), "an unfinished preparation selects nothing");
        RunContext done = prepared("run-proposed", MainJourneyStart.PROPOSED_HANDOVER_ID, "prepared");
        var chosen = selection.read(done);
        assertTrue(chosen.available());
        assertTrue(chosen.proposeChangeEnabled());
        assertFalse(chosen.declineEnabled(), "the proposed journey selects no approval switch");
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(RUN), "another run is baseline");
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(new RunContext("other-env", "run-proposed", "test")),
                "another environment is baseline");
    }

    @Test
    void mainAndEveryOtherExistingScenarioStayBaseline() throws Exception {
        int n = 0;
        for (JsonNode scenario : fx.file.scenarios()) {
            String id = scenario.path("scenarioId").asText();
            if (MainJourneyStart.DECLINED_ORDER_ID.equals(id) || MainJourneyStart.PROPOSED_HANDOVER_ID.equals(id)) continue;
            assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(prepared("run-other-" + n++, id, "prepared")), id);
        }
        assertEquals(9, n);
    }

    @Test
    void anotherRunOrAnotherEnvironmentNeverSelectsForThisRun() throws Exception {
        RunContext declined = prepared("run-0", MainJourneyStart.DECLINED_ORDER_ID, "prepared");
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(RUN), "run-1 has no row of its own");
        assertTrue(selection.read(declined).declineEnabled());
        RunContext elsewhere = new RunContext("other-env", "run-0", "test");
        assertSame(ScenarioLifecycleSelection.BASELINE, selection.read(elsewhere), "the key includes the environment");
    }

    @Test
    void aFailedReadIsUnavailableNotBaseline() {
        var broken = new ScenarioLifecycleSelection(() -> {
            throw new IllegalStateException("source down");
        });
        var chosen = broken.read(RUN);
        assertFalse(chosen.available());
        assertSame(ScenarioLifecycleSelection.UNAVAILABLE, chosen);
        var noTable = new ScenarioLifecycleSelection(() -> {
            try {
                fx.update("ALTER TABLE scenario_runs RENAME TO unavailable_scenario_runs");
                return fx.pool();
            } catch (SQLException e) {
                throw new IllegalStateException(e);
            }
        });
        try {
            assertSame(ScenarioLifecycleSelection.UNAVAILABLE, noTable.read(RUN));
        } finally {
            try {
                fx.update("ALTER TABLE unavailable_scenario_runs RENAME TO scenario_runs");
            } catch (SQLException e) {
                throw new IllegalStateException(e);
            }
        }
    }

    @Test
    void eachReadIsOneKeyedLookup() throws Exception {
        RunContext declined = prepared("run-0", MainJourneyStart.DECLINED_ORDER_ID, "prepared");
        counting.reset();
        selection.read(declined);
        assertEquals(1, counting.count());
        selection.read(declined);
        assertEquals(2, counting.count());
    }
}
