package gcsp.api.approvals;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import gcsp.api.persistence.RunContext;
import gcsp.api.policy.PolicyClock;
import gcsp.api.policy.PolicyService;
import gcsp.api.policy.RetainedFilePolicySource;
import gcsp.api.scenario.ScenarioLifecycleSelection;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

/** The approvals policy port over the canonical PolicyService and retained seed: no fixture, no default. */
class PolicyApprovalAdapterTest {

    private static PolicyApprovalAdapter adapter(String runId) {
        return new PolicyApprovalAdapter(new PolicyService(new RetainedFilePolicySource()),
                ctx -> Instant.parse("2026-11-13T12:00:00Z"), "isolated-dev", runId);
    }

    @Test
    void theFourApprovalKeysLoadAtThePinnedVersionAndGiveTheHrStageList() {
        ApprovalPolicyPort.Read read = adapter("run-1").entries("gcsp-policy-v1", ApprovalPolicy.KEYS);
        ApprovalPolicyPort.Found found = assertInstanceOf(ApprovalPolicyPort.Found.class, read);
        assertEquals(ApprovalPolicy.KEYS.size(), found.entries().size());
        assertTrue(found.entries().values().stream().allMatch(e -> e.isObject() && e.has("value")));
        ApprovalPolicy.Loaded loaded = ApprovalPolicy.load(adapter("run-1"), "gcsp-policy-v1", ApprovalFixture.FULL);
        ApprovalPolicy.Policy p = assertInstanceOf(ApprovalPolicy.Ok.class, loaded).policy();
        assertTrue(p.stageList().contains("HR approval"), p.stageList().toString());
    }

    @Test
    void anUnknownVersionIsVersionNotFoundAndAnUnknownKeyStaysAbsent() {
        assertInstanceOf(ApprovalPolicyPort.VersionNotFound.class, adapter("run-1").entries("nope-v9", ApprovalPolicy.KEYS));
        assertInstanceOf(ApprovalPolicy.OrderScoped.class, ApprovalPolicy.load(adapter("run-1"), "nope-v9", null));
        ApprovalPolicyPort.Found found = assertInstanceOf(ApprovalPolicyPort.Found.class,
                adapter("run-1").entries("gcsp-policy-v1", List.of("no.such.key")));
        assertTrue(found.entries().isEmpty());
    }

    @Test
    void aMissingRunIsASourceFailureNotADefault() {
        assertEquals("policy-source-unavailable", assertInstanceOf(ApprovalPolicyPort.Unavailable.class,
                adapter("").entries("gcsp-policy-v1", ApprovalPolicy.KEYS)).code());
    }

    private static final String V = "gcsp-policy-v1";
    private static final PolicyClock NOW = ctx -> Instant.parse("2026-11-13T12:00:00Z");

    private static PolicyApprovalAdapter selecting(ScenarioLifecycleSelection.Selection choice, AtomicInteger reads,
            List<String> runs) {
        return new PolicyApprovalAdapter(new PolicyService(new RetainedFilePolicySource()), NOW, "isolated-dev",
                "startup-run", run -> {
                    reads.incrementAndGet();
                    runs.add(run.runId());
                    return choice;
                });
    }

    private static ApprovalPolicy.Policy load(ApprovalPolicyPort port) {
        return assertInstanceOf(ApprovalPolicy.Ok.class, ApprovalPolicy.load(port, V, null)).policy();
    }

    @Test
    void withoutASelectedJourneyTheDeclineSwitchStaysOffAndNothingIsRead() {
        assertFalse(load(adapter("run-1")).decline().enabled());
        AtomicInteger reads = new AtomicInteger();
        List<String> runs = new ArrayList<>();
        assertFalse(load(selecting(ScenarioLifecycleSelection.BASELINE, reads, runs).forRun(new RunContext("e", "run-9", "a")))
                .decline().enabled());
        assertEquals(List.of("run-9"), runs);
    }

    @Test
    void theSelectedJourneyEnablesOnlyTheDeclineSwitchAndKeepsEveryOtherFieldAndTheVersion() {
        ApprovalPolicy.Policy base = load(adapter("run-1"));
        var port = selecting(new ScenarioLifecycleSelection.Selection(true, true, false), new AtomicInteger(), new ArrayList<>());
        ApprovalPolicyPort.Found selected = assertInstanceOf(ApprovalPolicyPort.Found.class,
                port.forRun(new RunContext("e", "run-2", "a")).entries(V, ApprovalPolicy.KEYS));
        ApprovalPolicyPort.Found plain = assertInstanceOf(ApprovalPolicyPort.Found.class,
                adapter("run-2").entries(V, ApprovalPolicy.KEYS));
        for (String key : ApprovalPolicy.KEYS) {
            ObjectNode a = selected.entries().get(key).deepCopy();
            ObjectNode b = plain.entries().get(key).deepCopy();
            if (ApprovalPolicy.DECLINE_KEY.equals(key)) {
                assertTrue(a.get("value").get("enabled").booleanValue());
                ((ObjectNode) a.get("value")).put("enabled", false);
            }
            assertEquals(b, a, key);
        }
        assertEquals(V, selected.policyVersion());
        ApprovalPolicy.Policy chosen = load(port.forRun(new RunContext("e", "run-2", "a")));
        assertTrue(chosen.decline().enabled());
        assertEquals(base.decline().stage(), chosen.decline().stage());
        assertEquals(base.decline().reasonCode(), chosen.decline().reasonCode());
        assertEquals(base.decline().reason(), chosen.decline().reason());
        assertEquals(base.decline().eventType(), chosen.decline().eventType());
        assertEquals(base.policyVersion(), chosen.policyVersion());
        assertEquals(base.ticks(), chosen.ticks());
        assertEquals(base.stageList(), chosen.stageList());
        assertFalse(plain.entries().get(ApprovalPolicy.DECLINE_KEY).get("value").get("enabled").booleanValue());
    }

    @Test
    void policyReadsBindToTheOperationsActualRunNotTheStartupRun() {
        AtomicInteger reads = new AtomicInteger();
        List<String> runs = new ArrayList<>();
        var port = selecting(ScenarioLifecycleSelection.BASELINE, reads, runs);
        ApprovalPolicyPort bound = port.forRun(new RunContext("isolated-dev", "reset-run", "approvals"));
        for (int i = 0; i < 3; i++) load(bound);
        assertEquals(List.of("reset-run"), runs, "one read, for the operation's own run, however many orders load");
        assertEquals(1, reads.get());
        load(port.forRun(new RunContext("isolated-dev", "second-run", "approvals")));
        assertEquals(List.of("reset-run", "second-run"), runs);
        assertEquals("policy-source-unavailable", assertInstanceOf(ApprovalPolicyPort.Unavailable.class,
                port.forRun(new RunContext("isolated-dev", " ", "approvals")).entries(V, ApprovalPolicy.KEYS)).code());
    }

    @Test
    void anUnreadableSelectionRefusesRatherThanFallingBackToTheBaseline() {
        var port = selecting(ScenarioLifecycleSelection.UNAVAILABLE, new AtomicInteger(), new ArrayList<>());
        assertEquals("policy-source-unavailable", assertInstanceOf(ApprovalPolicyPort.Unavailable.class,
                port.forRun(new RunContext("e", "run-3", "a")).entries(V, ApprovalPolicy.KEYS)).code());
        assertInstanceOf(ApprovalPolicy.PolicyWide.class, ApprovalPolicy.load(port.forRun(new RunContext("e", "run-3", "a")), V, null));
    }

    @Test
    void aSelectionNeverRepairsAMalformedCanonicalDeclineRow() {
        PolicyService malformed = new PolicyService(new gcsp.api.policy.PolicySource() {
            private final RetainedFilePolicySource real = new RetainedFilePolicySource();

            @Override
            public List<JsonNode> loadVersions(String runId) throws gcsp.api.policy.PolicySourceException {
                List<JsonNode> copy = new ArrayList<>();
                for (JsonNode version : real.loadVersions(runId)) {
                    ObjectNode v = version.deepCopy();
                    for (JsonNode row : v.get("assumptions")) {
                        if (ApprovalPolicy.DECLINE_KEY.equals(row.path("key").asText())) {
                            ((ObjectNode) row.get("value")).put("enabled", "yes");
                        }
                    }
                    copy.add(v);
                }
                return copy;
            }
        });
        var port = new PolicyApprovalAdapter(malformed, NOW, "e", "run-4", run -> new ScenarioLifecycleSelection.Selection(true, true, false));
        ApprovalPolicyPort bound = port.forRun(new RunContext("e", "run-4", "a"));
        ApprovalPolicyPort.Found found = assertInstanceOf(ApprovalPolicyPort.Found.class, bound.entries(V, ApprovalPolicy.KEYS));
        assertEquals("yes", found.entries().get(ApprovalPolicy.DECLINE_KEY).get("value").get("enabled").asText());
        assertEquals(new ApprovalPolicy.OrderScoped(ApprovalPolicy.INVALID), ApprovalPolicy.load(bound, V, null));
    }

    @Test
    void aMissingCanonicalDeclineRowStillRefusesWhenTheJourneySelectsIt() {
        PolicyService missing = new PolicyService(new gcsp.api.policy.PolicySource() {
            private final RetainedFilePolicySource real = new RetainedFilePolicySource();

            @Override
            public List<JsonNode> loadVersions(String runId) throws gcsp.api.policy.PolicySourceException {
                List<JsonNode> copy = new ArrayList<>();
                for (JsonNode version : real.loadVersions(runId)) {
                    ObjectNode v = version.deepCopy();
                    var rows = (com.fasterxml.jackson.databind.node.ArrayNode) v.get("assumptions");
                    for (int i = rows.size() - 1; i >= 0; i--) {
                        if (ApprovalPolicy.DECLINE_KEY.equals(rows.get(i).path("key").asText())) rows.remove(i);
                    }
                    copy.add(v);
                }
                return copy;
            }
        });
        var port = new PolicyApprovalAdapter(missing, NOW, "e", "run-5", run -> new ScenarioLifecycleSelection.Selection(true, true, false));
        assertEquals(new ApprovalPolicy.OrderScoped(ApprovalPolicy.UNAVAILABLE),
                ApprovalPolicy.load(port.forRun(new RunContext("e", "run-5", "a")), V, null));
    }
}
