package gcsp.api.demand;

import gcsp.api.auth.Access;
import gcsp.api.auth.BearerAuthentication;
import gcsp.api.auth.Role;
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

/** Greg's release history; scope comes only from the bearer principal, never from the request. */
@Path("/api/gcsp/v1/greg/history")
@Produces(MediaType.APPLICATION_JSON)
@Blocking
public class GregHistoryResource {

    @Inject
    BearerAuthentication auth;

    @Inject
    DemandServices services;

    @GET
    public Response read(@HeaderParam(HttpHeaders.AUTHORIZATION) String authorization, @Context UriInfo uri) {
        Principal principal = auth.authenticate(authorization);
        Access.requireAnyRole(principal, Role.GREG);
        if (!uri.getQueryParameters().isEmpty()) {
            return GregDemandResource.respond(Response.status(400).type(MediaType.APPLICATION_JSON_TYPE).entity(
                    GregDemandResource.unsupportedQuery("History uses the current trusted role and run.")));
        }
        DemandScope scope = GregDemandResource.scope(principal);
        if (scope == null) {
            return GregDemandResource.respond(Response.status(503).type(MediaType.APPLICATION_JSON_TYPE).entity(
                    DemandResult.Refusal.unavailable("history-unavailable").body()));
        }
        Optional<GregHistoryService> service = services.history();
        if (service.isEmpty()) return GregDemandResource.notConfigured();
        return GregDemandResource.respond(service.get().read(scope));
    }
}
