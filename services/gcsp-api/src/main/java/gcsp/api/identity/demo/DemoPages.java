package gcsp.api.identity.demo;

import java.net.URI;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** The sign-in page and the plain error page of the demo issuer: server-rendered HTML, no scripts, all text escaped. */
final class DemoPages {

    static final String TITLE = "Sign in";
    // The version query makes browsers drop a cached copy when the page design changes.
    static final String CSS_PATH = DemoIssuerSettings.ISSUER_PATH + "/demo-idp.css?v=3";
    static final String LOGO = "/gcsp/assets/brand-logos/bmwgroup-bmw-mini.svg";

    private DemoPages() {}

    static String signIn(DemoIssuerSettings settings, List<DemoPerson> people, String txn) {
        StringBuilder b = head(TITLE);
        b.append("<header class=\"bar\">");
        String web = webOrigin(settings);
        if (web != null) b.append("<img class=\"mark\" src=\"").append(esc(web + LOGO)).append("\" alt=\"BMW GROUP, BMW and MINI\" width=\"139\" height=\"22\">");
        b.append("<span class=\"title\">Group Car Schemes Portal</span></header><main class=\"picker\">")
                .append("<form method=\"post\" action=\"").append(esc(settings.endpoint("/authorize"))).append("\">")
                .append("<input type=\"hidden\" name=\"txn\" value=\"").append(esc(txn)).append("\">")
                .append("<ul class=\"people\">");
        for (DemoPerson p : people) {
            b.append("<li><button class=\"person\" type=\"submit\" name=\"subject\" value=\"")
                    .append(esc(p.principalId())).append("\" data-subject=\"").append(esc(p.principalId())).append("\">")
                    .append("<span class=\"avatar\" aria-hidden=\"true\">").append(esc(initials(p.name()))).append("</span>")
                    .append("<span class=\"name\">").append(esc(p.name())).append("</span>")
                    .append("<span class=\"role\">").append(esc(roleWords(p.roles()))).append("</span>")
                    .append("</button></li>");
        }
        return b.append("</ul></form></main></body></html>").toString();
    }

    /** First and last initials of a name, ignoring any bracketed note. */
    static String initials(String name) {
        String[] words = name.replaceAll("\\(.*?\\)", " ").trim().split("[\\s-]+");
        if (words.length == 0 || words[0].isEmpty()) return "?";
        String first = words[0].substring(0, 1);
        return (words.length > 1 ? first + words[words.length - 1].substring(0, 1) : first).toUpperCase();
    }

    /** The portal's origin, from the first registered redirect, so the page can show the portal's logo. */
    static String webOrigin(DemoIssuerSettings settings) {
        for (String uri : settings.redirectUris()) {
            URI u = URI.create(uri);
            if (u.getScheme() != null && u.getRawAuthority() != null) return u.getScheme() + "://" + u.getRawAuthority();
        }
        return null;
    }

    static String error(String message) {
        StringBuilder b = head("Sign-in could not continue");
        return b.append("<main class=\"card\"><h1>Sign-in could not continue</h1><p>").append(esc(message))
                .append("</p><p>Close this page and start again.</p></main></body></html>").toString();
    }

    /** Plain words for a person's roles, as the page shows them. */
    static String roleWords(List<String> roles) {
        boolean employee = roles.contains("employee");
        if (roles.contains("greg")) {
            return employee ? "Ordering lead and employee" : "Ordering lead";
        }
        if (roles.contains("presenter")) {
            return "Presenter";
        }
        return employee ? "Employee" : String.join(", ", roles);
    }

    /** form-action must list the redirect origins too, because Chrome applies it to the redirect after a submit. */
    static String csp(DemoIssuerSettings settings) {
        Set<String> origins = new LinkedHashSet<>();
        origins.add("'self'");
        for (String uri : settings.redirectUris()) {
            URI u = URI.create(uri);
            origins.add(u.getScheme() + "://" + u.getRawAuthority());
        }
        return "default-src 'none'; style-src 'self'; form-action " + String.join(" ", origins)
                + "; img-src " + String.join(" ", origins) + "; frame-ancestors 'none'; base-uri 'none'";
    }

    private static StringBuilder head(String title) {
        return new StringBuilder("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>").append(esc(title))
                .append("</title><link rel=\"stylesheet\" href=\"").append(CSS_PATH).append("\"></head><body>");
    }

    static String esc(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16);
        for (char c : s.toCharArray()) {
            switch (c) {
                case '&' -> b.append("&amp;");
                case '<' -> b.append("&lt;");
                case '>' -> b.append("&gt;");
                case '"' -> b.append("&quot;");
                case '\'' -> b.append("&#39;");
                default -> b.append(c);
            }
        }
        return b.toString();
    }
}
