package gcsp.api.notify;

import static gcsp.api.notify.OfferMessages.copy;
import static gcsp.api.notify.OfferMessages.escape;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.LocalDate;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Renders the renewal case email, word for word as server/gcsp/cases/notification.js renderCaseMessage. */
public final class CaseMessages {

    static final String SUBJECT = "Your renewal case has been updated";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern INSTANT = Pattern.compile(
            "^(\\d{4}-\\d{2}-\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.\\d{1,3})?(?:Z|[+-](\\d{2}):(\\d{2}))$");

    private CaseMessages() {}

    /** The stored form: the recipient, the case it reports, and both bodies. */
    public record Rendered(String employeeId, String name, String caseId, JsonNode caseVersion, String textBody,
            String htmlBody) {

        public ObjectNode toJson() {
            ObjectNode n = JSON.createObjectNode();
            n.putObject("recipient").put("employeeId", employeeId).put("name", name).put("fictional", true);
            n.put("subject", SUBJECT).put("caseId", caseId);
            if (caseVersion != null && caseVersion.isNumber()) n.set("caseVersion", caseVersion);
            n.put("textBody", textBody).put("htmlBody", htmlBody);
            return n;
        }

        /** What a transport receives: the same recipient and bodies, with no offer link or image. */
        public OfferMessage toOfferMessage() {
            return new OfferMessage(new OfferMessage.Recipient(employeeId, name), SUBJECT, textBody, htmlBody, null, null);
        }
    }

    /** Unsafe or missing facts throw IllegalArgumentException. */
    public static Rendered render(JsonNode update, String employeeId, String employeeName) {
        String state = update == null ? "" : text(update, "status");
        boolean ended = state.equals("resolved") || state.equals("closed");
        if (update == null || !update.isObject() || employeeId == null
                || !employeeId.equals(text(update, "employeeId")) || text(update, "caseId").isEmpty()
                || text(update.path("owner"), "role").isEmpty() || !validInstant(text(update, "occurredAt"))
                || !ended && (!validInstant(text(update, "dueAt")) || copy(text(update, "nextAction")).isEmpty())) {
            throw new IllegalArgumentException("Case message facts unavailable");
        }
        String fullName = copy(employeeName);
        String name = fullName.isEmpty() ? "Scheme employee" : fullName;
        List<String> content = new java.util.ArrayList<>(List.of("Hello " + name + ",", SUBJECT,
                "Status: " + copy(text(update, "status")) + ". Owner: " + copy(text(update.path("owner"), "name")) + ".",
                copy(text(update, "reason"))));
        if (!ended) {
            content.add("Next action: " + copy(text(update, "nextAction")));
            content.add("Due: " + text(update, "dueAt"));
        }
        content.add("This case gives no automatic allocation priority. Review your employee account for the current case status.");
        StringBuilder html = new StringBuilder("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + SUBJECT
                + "</title></head><body><main><h1>" + SUBJECT + "</h1>");
        for (String part : content) {
            if (!part.equals(SUBJECT)) html.append("<p>").append(escape(part)).append("</p>");
        }
        html.append("</main></body></html>");
        return new Rendered(employeeId, name, text(update, "caseId"), update.get("caseVersion"),
                String.join("\n\n", content), html.toString());
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        return v.isTextual() ? v.asText() : "";
    }

    private static boolean validInstant(String value) {
        Matcher m = INSTANT.matcher(value);
        if (!m.matches()) return false;
        try {
            LocalDate.parse(m.group(1));
        } catch (java.time.format.DateTimeParseException e) {
            return false;
        }
        boolean offsetOk = m.group(5) == null || Integer.parseInt(m.group(5)) < 24 && Integer.parseInt(m.group(6)) < 60;
        return offsetOk && Integer.parseInt(m.group(2)) < 24 && Integer.parseInt(m.group(3)) < 60
                && Integer.parseInt(m.group(4)) < 60;
    }
}
