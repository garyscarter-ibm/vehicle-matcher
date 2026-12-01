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
import java.util.Map;
import java.util.UUID;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.postgresql.ds.PGSimpleDataSource;

/**
 * FUCQ-627 AC1/AC3/AC5: the presenter's Declined order reset, a real accept and real approval ticks end with the order
 * declined at sales-manager approval, the canonical reason and no policy refusal; Main then approves as before.
 */
@QuarkusTest
@TestProfile(DeclinedOrderScenarioHttpTest.Declined.class)
class DeclinedOrderScenarioHttpTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String DECLINED = "declined-order";
    private static final String MAIN = "main-successful-journey";
    private static final String POLICY = "gcsp-policy-v1+offer-journey-v1";
    private static final String PAULA = "employee-paula";
    private static String ownedSchema;

    public static class Declined extends SupplyDevCompositionProfile {
        private static final String OWN = "gcsp_s_declined_" + Long.toHexString(System.nanoTime());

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
        if (ownedSchema == null || !ownedSchema.startsWith("gcsp_s_declined_")) return;
        PGSimpleDataSource ds = new PGSimpleDataSource();
        ds.setUrl(System.getenv("GCSP_TEST_DATABASE_URL"));
        try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
            st.execute("DROP SCHEMA IF EXISTS " + ownedSchema + " CASCADE");
        }
    }

    @Test
    void thePresenterResetDeclinesPaulasAcceptedOrderThenMainApprovesAgain() throws Exception {
        JsonNode catalogue = BuddyJourneySupport.JSON.readTree(BuddyJourneySupport.get(presenter, API + "/presenter/scenarios")
                .then().statusCode(200).extract().asString()).path("value");
        assertEquals(10, catalogue.path("scenarios").size());
        JsonNode entry = entry(catalogue, DECLINED);
        assertTrue(entry.at("/availability/available").asBoolean(), entry.toString());
        assertEquals(0, entry.at("/availability/missingCapabilities").size());
        assertEquals("declined-order-inputs-v1", entry.path("fixtureVersion").asText());
        assertEquals(entry(catalogue, MAIN).path("scenarioVersion").asText(), entry.path("scenarioVersion").asText());

        String retired = currentRun();
        String body = resetBody(DECLINED, retired);
        JsonPath reset = BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", body).then().statusCode(200)
                .body("value.replayed", equalTo(false)).body("value.scenario.scenarioId", equalTo(DECLINED))
                .extract().jsonPath();
        String run = reset.getString("value.activatedRunId");
        assertNotEquals(retired, run);
        assertEquals(DECLINED, current().getString("value.currentScenario.scenarioId"));
        assertEquals(1, s.count("SELECT count(*) FROM scenario_runs WHERE run_id = ? AND scenario_id = ? AND state = 'prepared'",
                run, DECLINED));
        assertEquals(0, s.count("SELECT count(*) FROM approval_orders WHERE run_id = ?", run), "nothing was preinserted");
        assertEquals(0, s.count("SELECT count(*) FROM selection_orders WHERE run_id = ?", run), "no order was fabricated");
        assertCanonicalPolicyUntouched(run);

        String order = acceptPaulasOffer(run);
        JsonNode declined = declineByTicks(order);
        assertEquals("declined", declined.path("outcome").asText());
        assertEquals("scheme team", declined.path("owner").asText());
        assertEquals(PAULA, declined.path("employeeId").asText());
        assertEquals(run, declined.path("runId").asText());
        assertEquals(POLICY, declined.path("policyVersion").asText());
        assertStage(declined, "HR approval", "approved");
        assertStage(declined, "sales-manager approval", "declined");
        assertStage(declined, "sent to ordering", "not-started");

        JsonNode canonical = policy.getAssumption("lifecycle.approval.declineScenario.v1",
                new PolicyRead(run, s.clockNow(presenter), POLICY)).value().path("value");
        assertEquals("sales-manager-declined", canonical.path("reasonCode").asText());
        assertEquals(1, s.count("SELECT count(*) FROM approval_decisions WHERE run_id = ? AND order_uuid = ? "
                + "AND stage = 'sales-manager approval' AND intended_decision = 'declined' AND reason_code = ? AND reason = ?",
                run, order, canonical.path("reasonCode").asText(), canonical.path("reason").asText()));
        assertEquals(1, s.count("SELECT count(*) FROM outbox_events WHERE run_id = ? AND event_type = 'approval-declined' "
                + "AND payload->>'orderUuid' = ? AND payload->>'employeeId' = ? AND payload->>'reasonCode' = ? "
                + "AND payload->>'reason' = ?", run, order, PAULA, canonical.path("reasonCode").asText(),
                canonical.path("reason").asText()));
        assertFalse(canonical.path("enabled").asBoolean(), "the canonical row itself stays off");
        long decisions = s.count("SELECT count(*) FROM approval_decisions WHERE run_id = ?", run);
        long events = s.count("SELECT count(*) FROM outbox_events WHERE run_id = ? AND event_type = 'approval-declined'", run);

        // Replaying the reset, more ticks and another read add no decision or decline event.
        BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", body).then().statusCode(200)
                .body("value.replayed", equalTo(true)).body("value.activatedRunId", equalTo(run));
        assertEquals(run, currentRun());
        approvalsTick();
        approvalsTick();
        assertEquals("declined", progress(order).path("outcome").asText());
        assertEquals(decisions, s.count("SELECT count(*) FROM approval_decisions WHERE run_id = ?", run));
        assertEquals(events, s.count("SELECT count(*) FROM outbox_events WHERE run_id = ? AND event_type = 'approval-declined'", run));

        // Back to Main on a new run: the decline switch has not leaked, and the same order flow is approved.
        String mainRun = BuddyJourneySupport.post(presenter, API + "/presenter/scenarios/reset", resetBody(MAIN, run)).then()
                .statusCode(200).body("value.scenario.scenarioId", equalTo(MAIN)).extract().jsonPath()
                .getString("value.activatedRunId");
        assertNotEquals(run, mainRun);
        String mainOrder = acceptPaulasOffer(mainRun);
        JsonNode approved = declineByTicks(mainOrder);
        assertEquals("sent-to-ordering", approved.path("outcome").asText());
        assertStage(approved, "sales-manager approval", "approved");
        assertEquals(0, s.count("SELECT count(*) FROM outbox_events WHERE run_id = ? AND event_type = 'approval-declined'", mainRun));
        assertEquals(0, s.count("SELECT count(*) FROM approval_decisions WHERE run_id = ? AND intended_decision = 'declined'", mainRun));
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
    private JsonNode declineByTicks(String order) throws Exception {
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

    private void assertCanonicalPolicyUntouched(String run) throws Exception {
        JsonNode row = policy.getAssumption("lifecycle.approval.declineScenario.v1",
                new PolicyRead(run, s.clockNow(presenter), POLICY)).value();
        assertFalse(row.path("value").path("enabled").asBoolean());
        assertEquals("sales-manager approval", row.path("value").path("stage").asText());
    }

    private static void assertStage(JsonNode view, String stage, String state) {
        for (JsonNode row : view.path("stages")) {
            if (stage.equals(row.path("stage").asText())) {
                assertEquals(state, row.path("state").asText(), stage);
                return;
            }
        }
        throw new AssertionError("no stage " + stage + " in " + view.path("stages"));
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
        return "declined-" + UUID.randomUUID();
    }
}
