package gcsp.api.approvals;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import gcsp.api.persistence.RunContext;
import gcsp.api.policy.PolicyClock;
import gcsp.api.policy.PolicyRead;
import gcsp.api.policy.PolicyResult;
import gcsp.api.policy.PolicyService;
import gcsp.api.scenario.ScenarioLifecycleSelection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** Approval assumptions from the canonical PolicyService at the order's pinned version; built by ApprovalDefaults. */
public final class PolicyApprovalAdapter implements ApprovalPolicyPort {

    private static final String SOURCE_DOWN = "policy-source-unavailable";

    private final PolicyService policy;
    private final PolicyClock clock;
    private final String environmentId;
    private final String runId;
    private final Function<RunContext, ScenarioLifecycleSelection.Selection> selections;
    private final boolean bound;
    private ScenarioLifecycleSelection.Selection selected;

    public PolicyApprovalAdapter(PolicyService policy, PolicyClock clock, String environmentId, String runId) {
        this(policy, clock, environmentId, runId, null);
    }

    /** selections reads the run's journey choice, or is null when no journey can select a lifecycle switch. */
    public PolicyApprovalAdapter(PolicyService policy, PolicyClock clock, String environmentId, String runId,
            Function<RunContext, ScenarioLifecycleSelection.Selection> selections) {
        this(policy, clock, environmentId, runId, selections, false);
    }

    private PolicyApprovalAdapter(PolicyService policy, PolicyClock clock, String environmentId, String runId,
            Function<RunContext, ScenarioLifecycleSelection.Selection> selections, boolean bound) {
        this.policy = policy;
        this.clock = clock;
        this.environmentId = environmentId == null ? "" : environmentId;
        this.runId = runId == null ? "" : runId;
        this.selections = selections;
        this.bound = bound;
    }

    /** One operation's binding: the actual run, and at most one selection read, made on first use. */
    @Override
    public ApprovalPolicyPort forRun(RunContext run) {
        if (run == null) return this;
        return new PolicyApprovalAdapter(policy, clock, run.environmentId(), run.runId(), selections, true);
    }

    @Override
    public Read entries(String policyVersion, List<String> keys) {
        if (runId.isBlank() || policyVersion == null || policyVersion.isBlank()) return new Unavailable(SOURCE_DOWN);
        try {
            ScenarioLifecycleSelection.Selection choice = selection();
            if (!choice.available()) return new Unavailable(SOURCE_DOWN);
            String asOf = PolicyClock.iso(clock.now(new RunContext(environmentId, runId, "approvals-policy")));
            Map<String, JsonNode> found = new LinkedHashMap<>();
            for (String key : keys) {
                PolicyResult r = policy.getAssumption(key, new PolicyRead(runId, asOf, policyVersion));
                JsonNode row = r.value();
                if (r.ok()) {
                    if (row == null || !row.isObject() || !policyVersion.equals(r.policyVersion())) {
                        return new Unavailable(SOURCE_DOWN);
                    }
                    found.put(key, choice.declineEnabled() && ApprovalPolicy.DECLINE_KEY.equals(key) ? declining(row) : row);
                } else if ("not-found".equals(r.status()) && "policy-version-not-found".equals(r.code())) {
                    return new VersionNotFound();
                } else if ("invalid".equals(r.status()) && "unknown-assumption".equals(r.code())) {
                    continue;
                } else {
                    return new Unavailable(r.code() == null ? SOURCE_DOWN : r.code());
                }
            }
            return new Found(policyVersion, found);
        } catch (RuntimeException e) {
            return new Unavailable(SOURCE_DOWN);
        }
    }

    private synchronized ScenarioLifecycleSelection.Selection selection() {
        if (selections == null) return ScenarioLifecycleSelection.BASELINE;
        if (!bound) return selections.apply(new RunContext(environmentId, runId, "approvals-policy"));
        if (selected == null) selected = selections.apply(new RunContext(environmentId, runId, "approvals-policy"));
        return selected;
    }

    /** A copy with only the enabled switch on; a row whose switch is missing or not boolean stays as it is to refuse. */
    private static JsonNode declining(JsonNode row) {
        JsonNode value = row.path("value");
        if (!value.isObject() || !value.path(ScenarioLifecycleSelection.DECLINE_FIELD).isBoolean()) return row;
        ObjectNode copy = row.deepCopy();
        ((ObjectNode) copy.get("value")).put(ScenarioLifecycleSelection.DECLINE_FIELD, true);
        return copy;
    }
}
