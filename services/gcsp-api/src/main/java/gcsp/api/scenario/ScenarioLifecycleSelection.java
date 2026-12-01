package gcsp.api.scenario;

import com.fasterxml.jackson.databind.JsonNode;
import gcsp.api.persistence.RunContext;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.function.Supplier;
import javax.sql.DataSource;

/**
 * Which lifecycle switches the run's prepared journey selects. One keyed read of the immutable preparation record;
 * callers read it once per operation and carry the answer, never a process-wide value.
 */
public final class ScenarioLifecycleSelection {

    public static final String DECLINE_KEY = "lifecycle.approval.declineScenario.v1";
    /** The only lifecycle switch the declined-order journey selects. */
    public static final String DECLINE_FIELD = "enabled";

    public static final String PROPOSE_KEY = "lifecycle.appointments.scenario.v1";
    /** The only lifecycle switch the proposed-handover-time journey selects. */
    public static final String PROPOSE_FIELD = "proposeChange";

    /** available is false when the record could not be read; the baseline switches are all off. */
    public record Selection(boolean available, boolean declineEnabled, boolean proposeChangeEnabled) {}

    public static final Selection BASELINE = new Selection(true, false, false);
    public static final Selection UNAVAILABLE = new Selection(false, false, false);

    private final Supplier<DataSource> source;
    private volatile DemoPreparationFile loaded;

    public ScenarioLifecycleSelection(Supplier<DataSource> source) {
        this.source = source;
    }

    /** Baseline for a run with no prepared journey or an unselected one; UNAVAILABLE when the read fails. */
    public Selection read(RunContext run) {
        try (Connection c = source.get().getConnection(); PreparedStatement ps = c.prepareStatement(
                "SELECT scenario_id FROM scenario_runs WHERE environment_id = ? AND run_id = ? AND state = 'prepared'")) {
            ps.setString(1, run.environmentId());
            ps.setString(2, run.runId());
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? of(rs.getString(1)) : BASELINE;
            }
        } catch (Exception e) {
            return UNAVAILABLE;
        }
    }

    private Selection of(String scenarioId) {
        if (!MainJourneyStart.supports(scenarioId)) return BASELINE;
        DemoPreparationFile definitions = loaded;
        if (definitions == null) loaded = definitions = DemoPreparationFile.load();
        JsonNode scenario = definitions.scenario(scenarioId).orElse(null);
        if (scenario == null) return BASELINE;
        JsonNode lifecycle = scenario.path("inputs").path("lifecycle");
        boolean decline = on(lifecycle.path(DECLINE_KEY).path(DECLINE_FIELD));
        boolean propose = on(lifecycle.path(PROPOSE_KEY).path(PROPOSE_FIELD));
        return decline || propose ? new Selection(true, decline, propose) : BASELINE;
    }

    private static boolean on(JsonNode value) {
        return value.isBoolean() && value.booleanValue();
    }
}
