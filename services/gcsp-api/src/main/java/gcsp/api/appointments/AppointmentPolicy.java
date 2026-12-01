package gcsp.api.appointments;

import gcsp.api.persistence.RunContext;
import java.time.Instant;

/** Appointment assumptions by key at a pinned policy version and instant. No consumer defaults exist. */
public interface AppointmentPolicy {

    PolicyResult<AppointmentConfig> config(String runId, String policyVersion, Instant asOf);

    PolicyResult<OutcomeTiming> timing(String runId, String policyVersion, Instant asOf);

    /** This policy bound to one operation's run; sources with no run scope are their own binding. */
    default AppointmentPolicy forRun(RunContext run) {
        return this;
    }
}
