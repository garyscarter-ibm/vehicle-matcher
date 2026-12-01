package gcsp.api.scenario;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;

/** Counts the prepared statements that mention a table, so a test can prove how many lookups an operation made. */
public final class CountingDataSource {

    private final AtomicInteger count = new AtomicInteger();
    private final DataSource delegate;
    private final String needle;

    public CountingDataSource(DataSource delegate, String needle) {
        this.delegate = delegate;
        this.needle = needle;
    }

    public int count() {
        return count.get();
    }

    public void reset() {
        count.set(0);
    }

    public DataSource source() {
        return (DataSource) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] {DataSource.class}, (p, m, a) -> {
            Object out = call(delegate, m, a);
            return out instanceof Connection c ? connection(c) : out;
        });
    }

    private Connection connection(Connection real) {
        return (Connection) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] {Connection.class}, (p, m, a) -> {
            if ("prepareStatement".equals(m.getName()) && a != null && a[0] instanceof String sql && sql.contains(needle)
                    && sql.trim().toUpperCase().startsWith("SELECT")) {
                count.incrementAndGet();
            }
            Object out = call(real, m, a);
            return out instanceof PreparedStatement ps ? ps : out;
        });
    }

    private static Object call(Object target, java.lang.reflect.Method m, Object[] a) throws Throwable {
        try {
            return m.invoke(target, a);
        } catch (InvocationTargetException e) {
            throw e.getCause();
        }
    }
}
