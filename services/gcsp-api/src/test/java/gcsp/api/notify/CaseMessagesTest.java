package gcsp.api.notify;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

/** The renewal case email, byte for byte against the frozen Node renderCaseMessage. */
class CaseMessagesTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private static final String HEAD = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Your renewal case has been "
            + "updated</title></head><body><main><h1>Your renewal case has been updated</h1>";
    private static final String TAIL = "This case gives no automatic allocation priority. Review your employee account "
            + "for the current case status.";

    static ObjectNode update() {
        ObjectNode u = JSON.createObjectNode().put("caseId", "renewal-abc").put("runId", "run-1")
                .put("employeeId", "employee-paula").put("renewalId", "ren-1").put("caseVersion", 2)
                .put("status", "in-progress").put("nextAction", "Scheme team to review your renewal and contact you.")
                .put("dueAt", "2026-11-19T09:00:00.000Z").put("reason", "Paula's — help request")
                .put("occurredAt", "2026-11-17T09:00:00.000Z").put("fictional", true);
        u.putObject("owner").put("role", "greg").put("name", "Greg <Ops> & Co");
        u.putNull("remedy");
        return u;
    }

    @Test
    void rendersTheNodeGoldenOutput() {
        CaseMessages.Rendered r = CaseMessages.render(update(), "employee-paula", "Paula Example");
        assertEquals("{\"recipient\":{\"employeeId\":\"employee-paula\",\"name\":\"Paula Example\",\"fictional\":true},"
                + "\"subject\":\"Your renewal case has been updated\",\"caseId\":\"renewal-abc\",\"caseVersion\":2,"
                + "\"textBody\":" + quote(r.textBody()) + ",\"htmlBody\":" + quote(r.htmlBody()) + "}", r.toJson().toString());
        assertEquals("Hello Paula Example,\n\nYour renewal case has been updated\n\nStatus: in-progress. "
                + "Owner: Greg <Ops> & Co.\n\nPaula's - help request\n\nNext action: Scheme team to review your renewal "
                + "and contact you.\n\nDue: 2026-11-19T09:00:00.000Z\n\n" + TAIL, r.textBody());
        assertEquals(HEAD + "<p>Hello Paula Example,</p><p>Status: in-progress. Owner: Greg &lt;Ops&gt; &amp; Co.</p>"
                + "<p>Paula&#39;s - help request</p><p>Next action: Scheme team to review your renewal and contact "
                + "you.</p><p>Due: 2026-11-19T09:00:00.000Z</p><p>" + TAIL + "</p></main></body></html>", r.htmlBody());
    }

    @Test
    void rendersTheNodeGoldenOutputForAnEmptyNameAndReason() {
        ObjectNode u = update().put("reason", "");
        CaseMessages.Rendered r = CaseMessages.render(u, "employee-paula", "");
        assertEquals("Hello Scheme employee,\n\nYour renewal case has been updated\n\nStatus: in-progress. "
                + "Owner: Greg <Ops> & Co.\n\n\n\nNext action: Scheme team to review your renewal and contact "
                + "you.\n\nDue: 2026-11-19T09:00:00.000Z\n\n" + TAIL, r.textBody());
        assertEquals(HEAD + "<p>Hello Scheme employee,</p><p>Status: in-progress. Owner: Greg &lt;Ops&gt; &amp; Co.</p>"
                + "<p></p><p>Next action: Scheme team to review your renewal and contact you.</p>"
                + "<p>Due: 2026-11-19T09:00:00.000Z</p><p>" + TAIL + "</p></main></body></html>", r.htmlBody());
    }

    @Test
    void transportReceivesTheSameBodiesWithNoOfferLink() {
        OfferMessage m = CaseMessages.render(update(), "employee-paula", "Paula Example").toOfferMessage();
        assertEquals("Your renewal case has been updated", m.subject());
        assertEquals("employee-paula", m.recipient().employeeId());
        assertEquals(null, m.offerLink());
        assertEquals(null, m.vehicleImage());
    }

    @Test
    void aClosedCaseRendersWithNoNextActionOrDueLines() {
        ObjectNode u = update().put("status", "closed");
        u.putNull("nextAction");
        u.putNull("dueAt");
        CaseMessages.Rendered r = CaseMessages.render(u, "employee-paula", "Paula Example");
        assertEquals("Hello Paula Example,\n\nYour renewal case has been updated\n\nStatus: closed. "
                + "Owner: Greg <Ops> & Co.\n\nPaula's - help request\n\n" + TAIL, r.textBody());
        assertEquals(HEAD + "<p>Hello Paula Example,</p><p>Status: closed. Owner: Greg &lt;Ops&gt; &amp; Co.</p>"
                + "<p>Paula&#39;s - help request</p><p>" + TAIL + "</p></main></body></html>", r.htmlBody());
        u.remove("nextAction");
        u.remove("dueAt");
        assertEquals(r.textBody(), CaseMessages.render(u, "employee-paula", "Paula Example").textBody());
    }

    @Test
    void refusesUnavailableOrMismatchedFacts() {
        refuses(null, "employee-paula");
        refuses(update(), null);
        refuses(update(), "employee-other");
        refuses(update().put("caseId", ""), "employee-paula");
        ObjectNode noOwner = update();
        noOwner.remove("owner");
        refuses(noOwner, "employee-paula");
        ObjectNode noRole = update();
        ((ObjectNode) noRole.get("owner")).remove("role");
        refuses(noRole, "employee-paula");
        refuses(update().put("nextAction", " \u0007 "), "employee-paula");
        refuses(update().put("dueAt", "2026-11-19"), "employee-paula");
        refuses(update().put("dueAt", "2026-02-30T09:00:00Z"), "employee-paula");
        refuses(update().put("dueAt", "2026-11-19T24:00:00Z"), "employee-paula");
        refuses(update().put("occurredAt", "yesterday"), "employee-paula");
        refuses(update().put("occurredAt", "2026-11-17T09:60:00Z"), "employee-paula");
        ObjectNode noDue = update();
        noDue.remove("dueAt");
        refuses(noDue, "employee-paula");
    }

    private static void refuses(ObjectNode update, String employeeId) {
        assertThrows(IllegalArgumentException.class, () -> CaseMessages.render(update, employeeId, "Paula Example"));
    }

    private static String quote(String value) {
        return JSON.valueToTree(value).toString();
    }
}
