package gcsp.api.appointments;

import com.fasterxml.jackson.databind.JsonNode;
import gcsp.api.persistence.RunContext;
import gcsp.api.policy.PolicyClock;
import gcsp.api.policy.PolicyRead;
import gcsp.api.policy.PolicyService;
import gcsp.api.scenario.ScenarioLifecycleSelection;
import gcsp.api.scenario.ScenarioProvider;
import io.agroal.api.AgroalDataSource;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Instance;
import jakarta.inject.Inject;
import java.time.Instant;
import java.util.function.Function;
import java.util.function.Supplier;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/** Appointment assumptions read through the canonical PolicyService and validated by the shared rules; no defaults. */
@ApplicationScoped
public class PolicyServiceAppointmentPolicy implements AppointmentPolicy {

    private final PolicyService policy;
    private final Function<RunContext, ScenarioLifecycleSelection.Selection> selections;
    private final RunContext bound;
    private ScenarioLifecycleSelection.Selection selected;

    /** Only a demo scenario provider can select a journey; every other provider never reads the selection. */
    @Inject
    public PolicyServiceAppointmentPolicy(PolicyService policy, Instance<AgroalDataSource> dataSource,
            @ConfigProperty(name = "gcsp.scenario.provider", defaultValue = ScenarioProvider.NONE) String scenarioProvider) {
        this(policy, selector(dataSource, scenarioProvider), (RunContext) null);
    }

    public PolicyServiceAppointmentPolicy(PolicyService policy) {
        this(policy, (Function<RunContext, ScenarioLifecycleSelection.Selection>) null, (RunContext) null);
    }

    /** selections reads the run's journey choice, or is null when no journey can select a lifecycle switch. */
    public PolicyServiceAppointmentPolicy(PolicyService policy,
            Function<RunContext, ScenarioLifecycleSelection.Selection> selections) {
        this(policy, selections, (RunContext) null);
    }

    private static Function<RunContext, ScenarioLifecycleSelection.Selection> selector(Instance<AgroalDataSource> dataSource,
            String scenarioProvider) {
        if (!ScenarioProvider.DEMO.equals(scenarioProvider == null ? "" : scenarioProvider.trim())) return null;
        return new ScenarioLifecycleSelection(dataSource::get)::read;
    }

    private PolicyServiceAppointmentPolicy(PolicyService policy,
            Function<RunContext, ScenarioLifecycleSelection.Selection> selections, RunContext bound) {
        this.policy = policy;
        this.selections = selections;
        this.bound = bound;
    }

    /** One operation's binding: the actual run, and at most one selection read, made on first use. */
    @Override
    public AppointmentPolicy forRun(RunContext run) {
        return run == null || selections == null ? this : new PolicyServiceAppointmentPolicy(policy, selections, run);
    }

    @Override
    public PolicyResult<AppointmentConfig> config(String runId, String policyVersion, Instant asOf) {
        PolicyResult<AppointmentConfig> canonical = read(runId, policyVersion, asOf,
                () -> AppointmentRules.config(policyVersion, rows(runId, policyVersion, asOf)));
        if (bound == null || !(canonical instanceof PolicyResult.Ok<AppointmentConfig> ok)) return canonical;
        ScenarioLifecycleSelection.Selection choice = selection();
        if (!choice.available()) return PolicyResult.unavailable();
        return choice.proposeChangeEnabled() ? new PolicyResult.Ok<>(proposing(ok.value())) : canonical;
    }

    @Override
    public PolicyResult<OutcomeTiming> timing(String runId, String policyVersion, Instant asOf) {
        return read(runId, policyVersion, asOf, () -> AppointmentRules.timing(policyVersion, rows(runId, policyVersion, asOf)));
    }

    private synchronized ScenarioLifecycleSelection.Selection selection() {
        if (selected == null) selected = selections.apply(bound);
        return selected;
    }

    /** A copy of the validated config with only the switch on; the slot rule, reason and pinned version stay canonical. */
    private static AppointmentConfig proposing(AppointmentConfig c) {
        AppointmentConfig.Scenario s = c.scenario();
        return new AppointmentConfig(c.policyVersion(), c.openingStage(), c.openingState(), c.slotPolicy(),
                c.confirmDelaySeconds(), c.providerTimeoutMs(), new AppointmentConfig.Scenario(true, s.proposedSlot(),
                        s.proposalReason()), c.ownership(), c.outcomes(), c.assumptions());
    }

    private static <T> PolicyResult<T> read(String runId, String policyVersion, Instant asOf, Supplier<PolicyResult<T>> rules) {
        if (!Values.id(runId, 200) || !Values.id(policyVersion, 200) || asOf == null) return PolicyResult.unavailable();
        try {
            return rules.get();
        } catch (RuntimeException e) {
            return PolicyResult.unavailable();
        }
    }

    private AppointmentRules.Rows rows(String runId, String policyVersion, Instant asOf) {
        PolicyRead read = new PolicyRead(runId, PolicyClock.iso(asOf), policyVersion);
        return key -> {
            gcsp.api.policy.PolicyResult found = policy.getAssumption(key, read);
            JsonNode row = found.value();
            return found.ok() && row != null && row.isObject() ? row : null;
        };
    }
}
