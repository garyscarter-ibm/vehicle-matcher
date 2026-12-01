# PostgreSQL: what agents get wrong

Status: kit stack file, trialled; the source of each lesson is in the notes file. Meant to stand, with no end date.
Last checked against: PostgreSQL 17, 2026-12-01.

Read this before you write or change SQL, a migration or a data-access class. It holds only the places where an
agent got PostgreSQL wrong, or where knowing the rule didn't stop it happening. The general method (plan queries
before indexes, batch instead of per-row work, native plans on representative data) is in the kit's data design
guide; it isn't repeated here. Where the project's own instructions differ, theirs win. Apply a lesson only when its
condition holds in the code you are changing.

- **Count the round trips, not the local time.** Per-row reads and writes look fine against localhost and fall over
  hosted. In one project a scheduled tick took 233 s on a hosted database with a 25 to 30 ms round trip, because it
  issued 4,487 queries. When your change runs inside a loop over employees, events or rows, count the statements it
  issues per call and give the count in your report. One set-based statement (`= ANY(?)` with one array parameter, a
  join, or one multi-row write) beats a statement per row.
- **A plan on a tiny fixture proves nothing.** At a few hundred rows the planner picks a sequential scan whatever the
  indexes are, so an EXPLAIN check on a 200-row fixture passes or fails by chance. To show a plan, load enough rows to
  matter (tens of thousands or more), run `ANALYZE`, then `EXPLAIN (ANALYZE, BUFFERS)`, which runs the statement:
  wrap writes in `BEGIN ... ROLLBACK`. Otherwise assert the statement count, not the plan.
- **One shared row is a queue.** A single-row counter or "last changed" row bumped on every write makes every writer
  wait for the one before it to commit. In one project a revisions row bumped by triggers on 22 tables let a long
  reset in one environment stall others past the 10 s statement timeout. Key such state by the thing that changes
  (environment, run), or derive it.
- **Nullable numbers through JDBC.** `rs.getLong` and `rs.getInt` return 0 for SQL NULL. Read a nullable column
  with `rs.getObject(col, Long.class)` (or check `rs.wasNull()`) and keep it as a `Long`. This shipped once and broke
  a reload.
- **Functions that read tables.** A trigger or function runs with the caller's `search_path`, not the app's
  connection setting. Give every `CREATE FUNCTION` that reads or writes tables `SET search_path FROM CURRENT` (or
  qualify every name), so a restore, another role or another session finds the same tables.
- **`CREATE INDEX CONCURRENTLY` from Flyway.** Flyway runs it outside a transaction by itself, but with its default
  PostgreSQL transactional advisory lock the migration can wait on Flyway's own connection and hang at start-up. The
  fix is `postgresql.transactional.lock=false`. Quarkus 3.40 has no `quarkus.flyway` property for it, so in a Quarkus
  service that migrates at start, use a plain `CREATE INDEX` in its own migration on a table that is still small,
  and say so in your report. On a large live table, raise it with the owner instead.
- **Test databases that outlive a branch.** A reused test database that has applied another branch's migration fails
  Flyway validation on start. Get a fresh database per run from the project's test stack. Don't drop the check or
  ignore missing migrations.
