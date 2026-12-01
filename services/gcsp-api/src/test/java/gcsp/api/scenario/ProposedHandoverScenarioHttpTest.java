package gcsp.api.scenario;

import static gcsp.api.allocation.BuddyJourneySupport.API;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import gcsp.api.allocation.BuddyJourneySupport;
import gcsp.api.clock.RunClockDocumentClock;
import gcsp.api.documents.DocumentClock;
import gcsp.api.documents.RunClockBackedTestClock;
import gcsp.api.policy.PolicyRead;
import gcsp.api.policy.PolicyService;
import gcsp.api.supply.SupplyDevCompositionProfile;
import io.agroal.api.AgroalDataSource;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import io.restassured.path.json.JsonPath;
import jakarta.inject.Inject;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.postgresql.ds.PGSimpleDataSource;

/**
 * FUCQ-627 AC2/AC3/AC5: the presenter's Proposed handover time reset, a real accept, real approvals and a real slot request end
 * with the retailer proposing a different time under the canonical reason; Main then schedules and the decline journey is unchanged.
 */
@QuarkusTest
@TestProfile(ProposedHandoverScenarioHttpTest.Proposed.class)
class ProposedHandoverScenarioHttpTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String DECLINED = "declined-order";
    private static final String PROPOSED = "proposed-handover-time";
    private static final String MAIN = "main-successful-journey";
    private static final String POLICY = "gcsp-policy-v1+offer-journey-v1";
    private static final String PAULA = "employee-paula";
    private static String ownedSchema;

    public static class Proposed extends SupplyDevCompositionProfile {
        private static final String OWN = "gcsp_s_proposed_" + Long.toHexString(System.nanoTime());

        @Override
        public Map<String, String> getConfigOverrides() {
            Map<String, String> c = super.getConfigOverrides();
            c.put("gcsp.environment.policy-version", POLICY);
            c.put("gcsp.supply.provider", "generated-stock");
            Path root = Path.of("../..").toAbsolutePath().normalize();
            c.put("gcsp.evidence.store", root.resolve("server/data/gcsp/vehicle-evidence/demo-fleet.v1").toString());
            c.put("gcsp.evidence.reference-dir", root.resolve("server/data/gcsp/vehicle-evidence").toString());
            c.put("gcsp.evidence.assets-root", root.toString());
            c.put("gcsp.allocation.candidates.provider", "recommendation");
            c.put("gcsp.approvals.provider", "synthetic");
            c.put("gcsp.appointments.provider", "synthetic");
            c.put("quarkus.arc.exclude-types", "gcsp.api.offers.OffersTestPorts$Records,gcsp.api.documents.DocumentsTestPorts$Policy,"
                    + "gcsp.api.documents.DocumentsTestPorts$Cases,gcsp.api.documents.DocumentsTestPorts$Clock");
            c.put("gcsp.mail.transport", "");
            c.put("gcsp.notify.drain-interval", "10m");
            if (System.getenv("GCSP_TEST_DATABASE_URL") != null) {
                c.put("quarkus.datasource.jdbc.additional-jdbc-properties.currentSchema", OWN);
                c.put("quarkus.flyway.schemas", OWN);
                c.put("quarkus.flyway.default-schema", OWN);
            }
            return c;
        }
    }

    @ConfigProperty(name = "quarkus.flyway.default-schema")
    String schema;

    @ConfigProperty(name = "gcsp.test.signing-jwk")
    String signingJwk;

    @Inject
    AgroalDataSource dataSource;

    @Inject
    RunClockDocumentClock runClockDocuments;

    @Inject
    PolicyService policy;

    private BuddyJourneySupport s;
    private String presenter;
    private String paula;

    @BeforeEach
    void setUp() throws Exception {
        ownedSchema = schema;
        QuarkusMock.installMockForType(new RunClockBackedTestClock(runClockDocuments), DocumentClock.class);
        s = new BuddyJourneySupport(dataSource, signingJwk);
        presenter = s.token("sub-presenter", "presenter");
        paula = s.token("sub-paula", "employee");
    }

    @AfterAll
    static void drop() throws Exception {
        if (ownedSchema == null || !ownedSchema.startsWith("gcsp_s_proposed_")) return;
        PGSimpleDataSource ds = new PGSimpleDataSource();
        ds.setUrl(System.getenv("GCSP_TEST_DATABASE_URL"));
        try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
            st.execute("DROP SCHEMA IF EXISTS " + ownedSchema + " CASCADE");
        }
    }

    @Test
    void thePresenterResetLeadsToARetailerProposedTimeThenMainSchedulesAndDeclineIsUnaffected() throws Exception {
        JsonNode catalogue = BuddyJourneySupport.JSON.readTree(BuddyJourneySupport.get(presenter, API + "/presenter/scenarios")
                .then().statusCode(200).extract().asString()).path("value");
        assertEquals(11, catalogue.path("scenarios").size());
        JsonNode entry = entry(catalogue, PROPOSED);
        assertTrue(entry.at("/availability/available").asBoolean(), entry.toString());
        assertEquals(0, entry.at("/availability/missingCapabilities").size());
        assertEquals("proposed-handover-time-inputs-v1", entry.path("fixtureVersion").asText());
        assertEquals(entry(catalogue, MAIN).path("scenarioVersion").asText(), entry.path("scenarioVersion").asText());

        String retired = currentRun();
        String body = resetBody(PROPOSED, retired);
        JsonPath reset = BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", body).then().statusCode(200)
                .body("value.replayed", equalTo(false)).body("value.scenario.scenarioId", equalTo(PROPOSED))
                .extract().jsonPath();
        String run = reset.getString("value.activatedRunId");
        assertNotEquals(retired, run);
        assertEquals(PROPOSED, current().getString("value.currentScenario.scenarioId"));
        assertEquals(1, s.count("SELECT count(*) FROM scenario_runs WHERE run_id = ? AND scenario_id = ? AND state = 'prepared'",
                run, PROPOSED));
        assertEquals(0, s.count("SELECT count(*) FROM appointments WHERE run_id = ?", run), "nothing was preinserted");
        assertEquals(0, s.count("SELECT count(*) FROM selection_orders WHERE run_id = ?", run), "no order was fabricated");
        JsonNode canonicalScenario = canonical(run, SCENARIO_KEY);
        assertFalse(canonicalScenario.path("proposeChange").asBoolean(), "the canonical row itself stays off");

        String order = acceptPaulasOffer(run);
        JsonNode sent = approveByTicks(order);
        assertEquals("sent-to-ordering", sent.path("outcome").asText());
        assertEquals(POLICY, sent.path("policyVersion").asText());
        JsonNode open = appointment(order);
        assertEquals("not-requested", open.path("state").asText());
        assertTrue(open.at("/eligibility/eligible").asBoolean(), "handover opening was reached through approvals");
        JsonNode requestedSlot = open.path("offeredSlots").path(0);
        assertTrue(requestedSlot.has("slotId"), open.toString());

        String requestId = id();
        String requestBody = JSON.createObjectNode().put("commandId", requestId).put("orderUuid", order)
                .put("slotId", requestedSlot.path("slotId").asText()).put("expectedVersion", 0).toString();
        JsonNode requested = BuddyJourneySupport.JSON.readTree(BuddyJourneySupport.post(paula, API + "/appointments/request",
                requestBody).then().statusCode(200).extract().asString()).path("value");
        assertEquals("requested", requested.path("state").asText());
        assertEquals(POLICY, requested.path("policyVersion").asText());

        long delay = canonical(run, "lifecycle.appointments.confirmation.v1").path("confirmDelaySeconds").asLong();
        assertTrue(delay > 0);
        s.advance(presenter, delay - 1);
        clockTick();
        assertEquals("requested", appointment(order).path("state").asText(), "before the canonical delay nothing is proposed");
        s.advance(presenter, 2);
        clockTick();
        JsonNode proposed = appointment(order);
        assertEquals("change-proposed", proposed.path("state").asText());
        assertFalse(proposed.path("booked").asBoolean());
        assertEquals(PAULA, proposed.path("employeeId").asText());
        assertEquals(run, proposed.path("runId").asText());
        assertEquals(POLICY, proposed.path("policyVersion").asText(), "the pinned version is unchanged");
        assertNotEquals(requestedSlot.path("slotId").asText(), proposed.at("/proposedSlot/slotId").asText());
        assertTrue(proposed.at("/proposedSlot/start").asText().compareTo(requestedSlot.path("start").asText()) > 0);
        assertEquals("employee", proposed.path("owner").asText());
        assertEquals("The retailer proposed a different time.", canonicalScenario.path("proposalReason").asText());
        assertEquals(canonicalScenario.path("proposalReason").asText(), s.text("SELECT outcome->>'reason' FROM "
                + "synthetic_appointment_receipts WHERE run_id = ? AND operation_id = ?", run,
                s.text("SELECT operation_id FROM synthetic_appointment_receipts WHERE run_id = ? AND outcome->>'status' = "
                        + "'proposed'", run)));
        assertEquals(List.of("requested", "change-proposed"), states(proposed));
        assertEquals(0, s.count("SELECT count(*) FROM appointment_history WHERE run_id = ? AND state = 'scheduled'", run));
        assertFalse(canonical(run, SCENARIO_KEY).path("proposeChange").asBoolean());
        long receipts = s.count("SELECT count(*) FROM synthetic_appointment_receipts WHERE run_id = ?", run);
        long history = s.count("SELECT count(*) FROM appointment_history WHERE run_id = ?", run);

        // Replaying the reset, the request and more ticks add no confirmation receipt and no second proposal.
        BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", body).then().statusCode(200)
                .body("value.replayed", equalTo(true)).body("value.activatedRunId", equalTo(run));
        assertEquals(run, currentRun());
        assertEquals(proposed.path("version").asLong(), JSON.readTree(BuddyJourneySupport.post(paula, API + "/appointments/request",
                requestBody).then().statusCode(200).extract().asString()).path("value").path("version").asLong());
        s.advance(presenter, delay);
        clockTick();
        clockTick();
        assertEquals(proposed.path("proposalId").asText(), appointment(order).path("proposalId").asText());
        assertEquals("change-proposed", appointment(order).path("state").asText());
        assertEquals(receipts, s.count("SELECT count(*) FROM synthetic_appointment_receipts WHERE run_id = ?", run));
        assertEquals(history, s.count("SELECT count(*) FROM appointment_history WHERE run_id = ?", run));

        // Main on a new run: the proposal switch has not leaked, so the same flow schedules the requested slot.
        String mainRun = BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", resetBody(MAIN, run)).then()
                .statusCode(200).body("value.scenario.scenarioId", equalTo(MAIN)).extract().jsonPath()
                .getString("value.activatedRunId");
        assertNotEquals(run, mainRun);
        String mainOrder = acceptPaulasOffer(mainRun);
        assertEquals("sent-to-ordering", approveByTicks(mainOrder).path("outcome").asText());
        JsonNode mainOpen = appointment(mainOrder);
        String mainSlot = mainOpen.path("offeredSlots").path(0).path("slotId").asText();
        BuddyJourneySupport.post(paula, API + "/appointments/request", JSON.createObjectNode().put("commandId", id())
                .put("orderUuid", mainOrder).put("slotId", mainSlot).put("expectedVersion", 0).toString()).then().statusCode(200);
        s.advance(presenter, delay + 1);
        clockTick();
        JsonNode scheduled = appointment(mainOrder);
        assertEquals("scheduled", scheduled.path("state").asText());
        assertTrue(scheduled.path("booked").asBoolean());
        assertEquals(mainSlot, scheduled.at("/slot/slotId").asText());
        assertEquals(0, s.count("SELECT count(*) FROM appointments WHERE run_id = ? AND state = 'change-proposed'", mainRun));

        // The declined journey is untouched by the appointment switch: it still declines and no handover opens.
        String declinedRun = BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", resetBody(DECLINED, mainRun))
                .then().statusCode(200).body("value.scenario.scenarioId", equalTo(DECLINED)).extract().jsonPath()
                .getString("value.activatedRunId");
        String declinedOrder = acceptPaulasOffer(declinedRun);
        JsonNode declined = approveByTicks(declinedOrder);
        assertEquals("declined", declined.path("outcome").asText());
        JsonNode closed = appointment(declinedOrder);
        assertFalse(closed.at("/eligibility/eligible").asBoolean());
        assertEquals("not-requested", closed.path("state").asText());
        assertEquals(0, s.count("SELECT count(*) FROM appointments WHERE run_id = ?", declinedRun));
    }

    // ---- steps ----

    /** Releases the cars with the presenter's own tick, then Paula accepts her actual offer and ordering acknowledges it. */
    private String acceptPaulasOffer(String run) throws Exception {
        JsonPath clock = BuddyJourneySupport.get(presenter, API + "/presenter/controls").then().statusCode(200).extract().jsonPath();
        BuddyJourneySupport.post(presenter, API + "/presenter/controls/tick", "{\"commandId\":\"" + id()
                + "\",\"expectedClockVersion\":" + clock.getLong("value.clockVersion") + ",\"mode\":\"next-release\"}")
                .then().statusCode(200).body("value.tick.state", equalTo("completed"));
        assertEquals(1, s.count("SELECT count(*) FROM buddy_offers WHERE run_id = ? AND employee_id = ? AND state = 'active'",
                run, PAULA));
        String offerId = s.text("SELECT offer_id FROM buddy_offers WHERE run_id = ? AND employee_id = ?", run, PAULA);
        String order = s.text("SELECT order_uuid FROM buddy_offers WHERE offer_id = ?", offerId);
        String offerPath = API + "/offers/" + offerId;
        var offerRead = BuddyJourneySupport.get(paula, offerPath);
        assertEquals(200, offerRead.statusCode(), offerPath + " " + offerRead.asString());
        JsonNode offer = JSON.readTree(offerRead.asString()).path("value");
        String digest = JSON.readTree(BuddyJourneySupport.get(paula, API + "/manual/order/terms").then().statusCode(200)
                .extract().asString()).path("value").path("termsDigest").asText();
        ObjectNode accept = JSON.createObjectNode().put("commandId", id()).put("decision", "accept")
                .put("runId", offer.path("runId").asText())
                .put("expectedQuoteVersion", offer.path("quote").path("revisions").path("quote").asLong())
                .put("expectedOfferVersion", offer.path("offerVersion").asLong())
                .put("expectedHoldVersion", offer.path("holdVersion").asLong()).put("termsDigest", digest)
                .put("expectedReturnMileage", 5400);
        accept.putObject("declarations").put("terms", true).put("driver", true).put("return", true);
        BuddyJourneySupport.post(paula, offerPath + "/decision", accept.toString()).then().statusCode(200)
                .body("value.state", equalTo("accepted"));
        BuddyJourneySupport.get(paula, API + "/manual/order").then().statusCode(200).body("value.status", equalTo("acknowledged"));
        assertEquals(1, s.count("SELECT count(*) FROM selection_orders o JOIN pending_operations p USING (environment_id, run_id, "
                + "operation_id) WHERE o.run_id = ? AND o.order_uuid = ? AND o.employee_id = ? AND p.state = 'acknowledged'",
                run, order, PAULA));
        return order;
    }

    /** Real approval ticks until the order leaves in-progress; each read is Paula's own, so a refusal fails here. */
    private JsonNode approveByTicks(String order) throws Exception {
        JsonNode view = progress(order);
        for (int i = 0; i < 20 && "in-progress".equals(view.path("outcome").asText()); i++) {
            approvalsTick();
            view = progress(order);
        }
        return view;
    }

    private void approvalsTick() throws Exception {
        JsonPath clock = BuddyJourneySupport.get(presenter, API + "/presenter/clock").then().statusCode(200).extract().jsonPath();
        String tick = "dt-" + UUID.randomUUID();
        BuddyJourneySupport.post(presenter, API + "/presenter/approvals/ticks", "{\"commandId\":\"" + tick + "\",\"tickId\":\"" + tick
                + "\",\"now\":\"" + clock.getString("value.now") + "\",\"clockVersion\":" + clock.getLong("value.clockVersion") + "}")
                .then().statusCode(200).body("status", equalTo("ok"));
    }

    private JsonNode progress(String order) throws Exception {
        var response = BuddyJourneySupport.get(paula, API + "/orders/progress?orderUuid=" + order);
        assertEquals(200, response.statusCode(), "no lifecycle-policy-unavailable refusal: " + response.asString());
        return JSON.readTree(response.asString()).path("value");
    }

    private JsonPath current() {
        return BuddyJourneySupport.get(presenter, API + "/presenter/scenarios/current").then().statusCode(200).extract().jsonPath();
    }

    private String currentRun() {
        return current().getString("value.runId");
    }

    private static JsonNode entry(JsonNode catalogue, String id) {
        for (JsonNode e : catalogue.path("scenarios")) if (id.equals(e.path("scenarioId").asText())) return e;
        throw new AssertionError("no scenario " + id);
    }

    private String resetBody(String scenarioId, String expectedRun) throws Exception {
        JsonNode e = entry(BuddyJourneySupport.JSON.readTree(BuddyJourneySupport.get(presenter, API + "/presenter/scenarios")
                .then().statusCode(200).extract().asString()).path("value"), scenarioId);
        return JSON.createObjectNode().put("commandId", id()).put("expectedRunId", expectedRun).put("scenarioId", scenarioId)
                .put("scenarioVersion", e.path("scenarioVersion").asText()).put("fixtureVersion", e.path("fixtureVersion").asText())
                .put("policyVersion", e.path("policyVersion").asText()).toString();
    }

    private static String id() {
        return "proposed-" + UUID.randomUUID();
    }

    private static final String SCENARIO_KEY = "lifecycle.appointments.scenario.v1";

    private JsonNode canonical(String run, String key) throws Exception {
        return policy.getAssumption(key, new PolicyRead(run, s.clockNow(presenter), POLICY)).value().path("value");
    }

    private JsonNode appointment(String order) throws Exception {
        var response = BuddyJourneySupport.get(paula, API + "/appointments?orderUuid=" + order);
        assertEquals(200, response.statusCode(), response.asString());
        return JSON.readTree(response.asString()).path("value");
    }

    private static List<String> states(JsonNode appointment) {
        List<String> out = new ArrayList<>();
        appointment.path("history").forEach(h -> out.add(h.path("state").asText()));
        return out;
    }

    /** The presenter's own clock tick: every registered handler runs, appointments included. */
    private void clockTick() throws Exception {
        s.tick(presenter, "pt-" + UUID.randomUUID());
    }
}
