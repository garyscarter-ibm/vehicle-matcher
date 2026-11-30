package gcsp.api.notify;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import gcsp.api.cases.OutboxCaseNotifications;
import gcsp.api.persistence.Command;
import gcsp.api.persistence.Outcome;
import gcsp.api.persistence.RunContext;
import gcsp.api.persistence.TransactionRunner;
import gcsp.api.persistence.WorkResult;
import java.sql.SQLException;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** A case update emitted by the real OutboxCaseNotifications is delivered through the notification dispatcher. */
class CaseDeliveryTest {

    static final String EVENT = "case:renewal-abc:update:2";

    NotifyFixture f;
    NotifyFixture.Clock clock;
    Doubles.Facts facts;
    Doubles.Mail mail;

    @BeforeEach
    void setUp() throws SQLException {
        f = NotifyFixture.create();
        clock = new NotifyFixture.Clock();
        facts = new Doubles.Facts();
        mail = new Doubles.Mail();
    }

    @AfterEach
    void tearDown() throws SQLException {
        if (f != null) f.close();
    }

    NotificationDispatcher dispatcher() throws SQLException {
        return new NotificationDispatcher(f.pool(), new Doubles.Rules(), facts, mail, clock, NotifyFixture.ENV,
                Optional.empty());
    }

    DispatchResult.Counts drain(NotificationDispatcher d) {
        return assertInstanceOf(DispatchResult.Counts.class, d.dispatchPending());
    }

    ObjectNode update(String runId, String employeeId) {
        ObjectNode u = CaseMessagesTest.update().put("caseId", "renewal-abc").put("runId", runId)
                .put("employeeId", employeeId);
        return u;
    }

    void emit(ObjectNode update) {
        Outcome o = new TransactionRunner(pool()).execute(f.ctx(), new Command("case.update", "c-" + update.hashCode(),
                NotifyFixture.obj().put("a", 1)), tx -> {
                    tx.write("INSERT INTO stock_cars (environment_id, run_id, order_uuid, configuration_id, state) "
                            + "VALUES (?, 'run-1', ?, 'c', 's')", NotifyFixture.ENV, "car-" + update.hashCode());
                    new OutboxCaseNotifications().caseUpdated(tx, update);
                    return WorkResult.ok(NotifyFixture.obj());
                });
        assertInstanceOf(Outcome.Committed.class, o);
    }

    private javax.sql.DataSource pool() {
        try {
            return f.pool();
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void emitsTheRecipientKeyTheDispatcherReads() throws Exception {
        emit(update("run-1", "emp-1"));
        assertEquals("renewal-case-update", f.outbox("event_type", EVENT));
        assertEquals("emp-1", f.text("SELECT payload->>'recipientEmployeeId' FROM outbox_events"));
        assertEquals("emp-1", f.text("SELECT payload->>'recipientId' FROM outbox_events"));
    }

    @Test
    void aCaseUpdateIsCapturedOnceToTheOwningEmployee() throws Exception {
        emit(update("run-1", "emp-1"));
        NotificationDispatcher d = dispatcher();
        assertEquals(new DispatchResult.Counts(1, 0, 0), drain(d));
        assertEquals(new DispatchResult.Counts(0, 0, 0), drain(d));
        assertEquals(1, mail.calls.size());
        assertEquals(0, facts.lookups, "a case message reads no offer facts");
        assertEquals("sent", f.delivery("state", EVENT));
        assertEquals("captured", f.delivery("transport", EVENT));
        assertEquals("delivered", f.outbox("state", EVENT));
        assertEquals("emp-1", mail.calls.get(0).recipientEmployeeId());
        JsonNode stored = NotifyFixture.JSON.readTree(f.delivery("message", EVENT));
        assertEquals("emp-1", stored.path("recipient").path("employeeId").asText());
        assertEquals("Alex Example", stored.path("recipient").path("name").asText());
        assertTrue(stored.path("recipient").path("fictional").asBoolean());
        assertEquals("Your renewal case has been updated", stored.path("subject").asText());
        assertEquals("renewal-abc", stored.path("caseId").asText());
        assertEquals(2, stored.path("caseVersion").asInt());
        assertTrue(stored.path("textBody").asText().startsWith("Hello Alex Example,\n\n"));
        assertTrue(stored.path("htmlBody").asText().contains("<p>Hello Alex Example,</p>"));
        assertTrue(stored.path("offerLink").isMissingNode());
        assertNull(mail.messages.get(0).offerLink());
    }

    @Test
    void aMissingEmployeeFailsWithoutRetry() throws Exception {
        emit(update("run-1", "emp-gone"));
        assertEquals(new DispatchResult.Counts(0, 0, 1), drain(dispatcher()));
        assertEquals("fictional-recipient-required", f.delivery("error", EVENT));
        assertEquals("failed", f.outbox("state", EVENT));
        assertEquals(0, mail.calls.size());
    }

    @Test
    void aMismatchedRunFailsWithoutRetry() throws Exception {
        emit(update("run-other", "emp-1"));
        assertEquals(new DispatchResult.Counts(0, 0, 1), drain(dispatcher()));
        assertEquals("recipient-mismatch", f.delivery("error", EVENT));
        assertEquals(0, mail.calls.size());
    }

    @Test
    void aMismatchedEmployeeFailsWithoutRetry() throws Exception {
        emit(update("run-1", "emp-2"));
        f.update("UPDATE outbox_events SET payload = jsonb_set(payload, '{recipientEmployeeId}', '\"emp-1\"')");
        assertEquals(new DispatchResult.Counts(0, 0, 1), drain(dispatcher()));
        assertEquals("recipient-mismatch", f.delivery("error", EVENT));
        assertEquals(0, mail.calls.size());
    }

    @Test
    void invalidFactsFailAsMessageInvalid() throws Exception {
        emit(update("run-1", "emp-1").put("dueAt", "soon"));
        assertEquals(new DispatchResult.Counts(0, 0, 1), drain(dispatcher()));
        assertEquals("message-invalid", f.delivery("error", EVENT));
        assertEquals("failed", f.outbox("state", EVENT));
        assertEquals(0, mail.calls.size());
    }

    @Test
    void aRetryableFailureThenAcceptedKeepsTheEventAndRecipient() throws Exception {
        mail.then(Doubles::retryable).then(Doubles::accepted);
        emit(update("run-1", "emp-1"));
        NotificationDispatcher d = dispatcher();
        assertEquals(new DispatchResult.Counts(0, 1, 0), drain(d));
        String stored = f.delivery("message", EVENT);
        clock.advance(30);
        assertEquals(new DispatchResult.Counts(1, 0, 0), drain(d));
        assertEquals("2", f.delivery("attempts", EVENT));
        assertEquals("sent", f.delivery("state", EVENT));
        assertEquals(stored, f.delivery("message", EVENT));
        assertEquals(2, mail.calls.size());
        assertEquals(EVENT, mail.calls.get(0).eventId());
        assertEquals(EVENT, mail.calls.get(1).eventId());
        assertEquals(1, mail.calls.get(0).attempts());
        assertEquals(2, mail.calls.get(1).attempts());
        assertEquals("emp-1", mail.calls.get(0).recipientEmployeeId());
        assertEquals("emp-1", mail.calls.get(1).recipientEmployeeId());
        assertEquals(mail.messages.get(0), mail.messages.get(1));
        assertNull(mail.messages.get(1).offerLink());
    }

    @Test
    void anUnknownVersionIsStillUnsupported() throws Exception {
        emit(update("run-1", "emp-1"));
        f.update("UPDATE outbox_events SET payload = jsonb_set(payload, '{messageVersion}', '\"2\"')");
        assertEquals(new DispatchResult.Counts(0, 0, 1), drain(dispatcher()));
        assertEquals("message-version-unsupported", f.delivery("error", EVENT));
        assertEquals(0, mail.calls.size());
    }

    @Test
    void anUnknownKindIsStillUnsupported() throws Exception {
        emit(update("run-1", "emp-1"));
        f.update("UPDATE outbox_events SET payload = jsonb_set(payload, '{messageKind}', '\"mystery\"')");
        assertEquals(new DispatchResult.Counts(0, 0, 1), drain(dispatcher()));
        assertEquals("message-version-unsupported", f.delivery("error", EVENT));
        assertEquals(0, mail.calls.size());
    }

    @Test
    void theOutboxViewListsTheCaseMessage() throws Exception {
        emit(update("run-1", "emp-1"));
        drain(dispatcher());
        var rows = OutboxView.list(f.pool(), f.ctx(), 10);
        assertEquals(1, rows.size());
        OutboxView.Message m = rows.get(0);
        assertEquals(EVENT, m.jobId());
        assertEquals("renewal-case-update", m.messageKind());
        assertEquals("sent", m.state());
        assertEquals("captured", m.transport());
        assertEquals("emp-1", m.recipient().employeeId());
        assertEquals("Alex Example", m.recipient().name());
        assertEquals("Your renewal case has been updated", m.subject());
        assertTrue(m.textBody().contains("Next action:"));
        assertTrue(m.htmlBody().contains("<h1>"));
        assertNull(m.offerLink());
    }
}
