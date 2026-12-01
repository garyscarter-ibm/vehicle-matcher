package gcsp.api.clock;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import gcsp.api.auth.Access;
import gcsp.api.auth.BearerAuthentication;
import gcsp.api.auth.Role;
import gcsp.api.error.ApiError;
import gcsp.api.identity.Principal;
import io.smallrye.common.annotation.Blocking;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import java.util.Optional;

/** GET /api/gcsp/v1/run/pulse: the caller's own run id and clock version, so a separate client sees a change. */
@Path("/api/gcsp/v1/run/pulse")
@Produces(MediaType.APPLICATION_JSON)
@Blocking
public class RunPulseResource {

    @Inject
    BearerAuthentication auth;

    @Inject
    RunClockHolder holder;

    @GET
    public Response pulse(@HeaderParam(HttpHeaders.AUTHORIZATION) String authorization, @Context UriInfo uri) {
        Principal p = auth.authenticate(authorization);
        Access.requireAnyRole(p, Role.EMPLOYEE, Role.GREG, Role.PRESENTER);
        if (!uri.getQueryParameters().isEmpty()) {
            return secure(ApiError.response(400, "invalid", "unsupported-query",
                    "The run pulse uses the caller's own run.", false));
        }
        if (!holder.available()) {
            return secure(ApiError.response(503, "unavailable", "persistence-not-configured",
                    "The database is not configured on this service.", false));
        }
        try {
            Optional<ClockReading> reading = holder.clock().now(p.environmentId(), p.runId());
            if (reading.isEmpty()) {
                if (!p.runId().equals(holder.activeRun().runId())) {
                    return secure(ApiError.response(409, "stale-run", "stale-run",
                            "This page is out of date. Reload to see the latest.", false));
                }
                return secure(ApiError.response(503, "unavailable", "clock-not-initialized",
                        "The run clock is not ready.", true));
            }
            ObjectNode value = JsonNodeFactory.instance.objectNode().put("runId", p.runId())
                    .put("clockVersion", reading.get().clockVersion()).put("now", Instants.format(reading.get().now()));
            ObjectNode body = JsonNodeFactory.instance.objectNode().put("status", "ok");
            body.set("value", value);
            return secure(Response.ok(body).build());
        } catch (ClockUnavailableException | IllegalStateException e) {
            return secure(ApiError.response(503, "unavailable", "database-unavailable",
                    "The database could not be reached.", true));
        }
    }

    private static Response secure(Response r) {
        return Response.fromResponse(r).header("Cache-Control", "no-store").header("Referrer-Policy", "no-referrer").build();
    }
}
