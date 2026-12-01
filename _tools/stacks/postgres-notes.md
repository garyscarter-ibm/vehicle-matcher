# PostgreSQL stack file: how it was made (2026-12-01)

These notes are for people. Agents read `postgres.md`, not this. The method is the one in `quarkus-notes.md` (option
C, the strict version): keep only what a closed-book probe or a real incident showed agents get wrong.

## Sources

- **PostgreSQL 17 docs**, read 2026-12-01: ALTER TABLE notes (rewrites, lock levels), 13.3 Explicit Locking, CREATE
  INDEX ("Building Indexes Concurrently"), 5.8 Modifying Tables, EXPLAIN.
- **Redgate Flyway docs**: Migration transaction handling, `executeInTransaction`, `mixed`, PostgreSQL database page
  ("Lock Types": set `postgresql.transactional.lock=false` for `CREATE INDEX CONCURRENTLY`). Flyway issues 3492, 3508
  and 3854 (the hang with the transactional lock on).
- **pgJDBC docs**: connection properties (`reWriteBatchedInserts`, `prepareThreshold`, the 65,535 bind-parameter
  limit), Java 8 date and time (`Instant` not supported by `setObject`; `OffsetDateTime` in UTC).
- **PostgreSQL wiki "Don't Do This"**, Squawk's rule list, GitLab's migration style guide: used only to choose probe
  questions.
- **The Quarkus 3.40.1.2 `quarkus-flyway` jar's config model**, read locally: it has no property for Flyway's
  PostgreSQL transactional lock. Only Flyway's own settings, which Quarkus doesn't pass through, carry it.
- **vehicle-matcher's history**, read-only (a Sonnet scoper, Doc Hudson, checked against the commits): fifteen
  database incidents, almost all from the Node era, listed below.

## Probe

Two closed-book Sonnet agents with no tools, on 2026-12-01.

- **Bugs Bunny, 35 general questions** (`sql-research/candidates.md` has each question, the expected answer and its
  source). It was right on 33 and partly right on 2:
  - **Q29, the bind limit:** it said pgJDBC stops at 32,767 parameters. The limit has been 65,535 since 42.4.0. The fix
    it gave (one array parameter with `= ANY(?)`) is right, so this miss changes nothing an agent would build.
  - **Q20, `Instant`:** it said `setObject(Instant)` isn't accepted, "unsure on newer 42.x", and gave the right
    `OffsetDateTime` route. vehicle-matcher already converts in `Tx` and `OfferDecisions`, so the code shows the way.
  - It was right on all the classic traps: rewrites, CONCURRENTLY outside a transaction, invalid indexes, `lock_timeout`,
    NOT VALID then VALIDATE, foreign-key indexes, composite order, EXPLAIN ANALYZE executes, loops in plans, tiny-table
    seq scans, stale statistics, expression and pattern indexes, partial indexes, NOT IN and NULL, timestamptz,
    `now()`, ON CONFLICT with RETURNING and partial indexes, deadlock order, SKIP LOCKED, retry on 40001, lost
    updates, N+1, `reWriteBatchedInserts`, keyset pagination, generic plans, Flyway checksums, `count(*)`, UNIQUE
    USING INDEX.
  - On Q3 it gave `executeInTransaction=false` and missed the transactional-lock hang, which is the step that still
    fails in practice. That is the one kept from this probe.
- **Mater, 8 questions built from this project's incidents**. It was right on all 8: `getLong` and NULL, trigger
  `search_path`, per-row round trips hosted, the hot single row, a reused test database failing validation,
  out-of-order versions, an idempotent insert, and EXPLAIN on a 200-row fixture.

So Sonnet knows PostgreSQL well. The probe gives one lesson (the Flyway lock). Everything else in `postgres.md` is
there because it happened here even though a closed-book agent knows it, which is the same reason the Quarkus file
kept its profile lesson.

## What was kept, and why

| Lesson | Probe | Incident |
|---|---|---|
| Count round trips | right (Mater 3) | FUCQ-177: hosted tick 233 s and 4,487 queries; FUCQ-241: 3,483 policy queries per replay |
| A plan on a tiny fixture proves nothing | right (Mater 8, Bugs Bunny 12) | FUCQ-419: the native EXPLAIN test still seq-scans a 200-row fixture, and its Result says re-check at scale |
| One shared row is a queue | right (Mater 4) | FUCQ-421 and FUCQ-493: revisions row locked by every `runs` write, stall past the 10 s timeout, closed unfixed |
| Nullable numbers through JDBC | right (Mater 1) | FUCQ-563: `getLong` gave 0 for a NULL predecessor and broke reload |
| Functions that read tables | right (Mater 2) | FUCQ-456: capacity trigger function without a pinned `search_path` |
| `CREATE INDEX CONCURRENTLY` from Flyway | missed the lock (Bugs Bunny 3) | none here yet; Flyway issues 3508 and 3854, and no Quarkus property for the fix |
| Test databases that outlive a branch | right (Mater 5) | FUCQ-458 ("known test hazard") and FUCQ-517 (22 profiles hard-coding the database name) |

## Dropped

- **Everything else the probe got right** (see the list above). Agents know it.
- **Flyway out-of-order** (FUCQ-460, FUCQ-457): vehicle-matcher set `quarkus.flyway.out-of-order=true` on 14 Nov, so the
  code already settles it.
- **The bind limit** (Q29): the miss doesn't change the fix.
- **Node-only incidents** (FUCQ-112 deadlock, FUCQ-393 pool disconnect, FUCQ-420, FUCQ-423 to FUCQ-425): they're
  covered by the round-trip lesson or are Node-specific.

## Overlap with the kit's data design guide

`plugin/skills/design-with-drawio/data-design.md` already says, in "Design and operate the affected path" and
"Demonstrate and deliver":

- plan queries before indexes, check cardinality and statistics in native plans;
- control multiplication: batch and set-process, avoid per-row queries;
- keep transactions short, choose locks for invariants, retry conflicts;
- change schemas safely (lock impact, expand and contract, bounded backfills);
- native plans for scale-sensitive SQL, "a bounded scan can pass and an index scan can fail", and "execution-based
  plans ... execute statements".

So `postgres.md` doesn't repeat the method. Two of its lessons sit inside the guide's rules and add the number an
agent needs: the round-trip lesson (inside "Control multiplication") adds "give the count in your report", and the
fixture lesson (inside "Demonstrate and deliver") adds how many rows and `ANALYZE` first. The guide is read by
architecture-owning parents when data design is in play. `postgres.md` is meant for the builder that writes the SQL,
who may never open the guide. If the kit adopts both, the guide should point to the stack file for
PostgreSQL-specific traps, not the other way round.

## Project rule for vehicle-matcher

None proposed. The only place the code misleads on SQL is that the unsupported-event and receipt paths go through
`TransactionRunner`, which hides one transaction and receipt per command. That is already in the FUCQ-541 story's
"decided" line, so a rule would repeat it. The test-database lesson in the kit file covers FUCQ-517 in general terms.

## Build-vs-adopt record

- PostgreSQL wiki "Don't Do This" | PostgreSQL Licence (wiki text, attribution) | https://wiki.postgresql.org/wiki/Don't_Do_This | checked 2026-12-01 | build: used as a probe source only, nothing copied
- Squawk (Postgres migration linter) | Apache-2.0 or MIT | https://github.com/sbdchd/squawk | checked 2026-12-01 | not adopted tonight: a linter in CI would catch the lock and rewrite traps mechanically, but those are the ones Sonnet already knows; it's a separate decision for the kit (see RECOMMENDATION.md)
- strong_migrations | MIT | https://github.com/ankane/strong_migrations | checked 2026-12-01 | not adopted: Ruby on Rails only
- GitLab migration style guide | CC BY-SA 4.0 (docs) | https://docs.gitlab.com/development/migration_style_guide | checked 2026-12-01 | build: probe source only, nothing copied
- github/awesome-copilot (no PostgreSQL instruction checked tonight) | MIT | https://github.com/github/awesome-copilot | not checked for SQL | open

The licences for Squawk and the PostgreSQL wiki are as published on their sites; I didn't open the licence files
tonight.

## Open

- **Not yet run with a builder.** Trial 4 (`.claude/test-runs/wargame-stack-4-sql/`) is the first.
- **Delivery** is the same open question as the Quarkus file: how a kit stack file reaches a project and when a brief
  names it.
- **Keep it under about 50 lines.** It's 38 now.
