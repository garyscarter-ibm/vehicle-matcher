# Poller hand-over, 1 Dec 2026 15:15 UTC (usget-tamsinor)

Read this first, then `docs/gcsp/session-handover-2026-12-01-russell.md`. Poller name `tamsinor` (lease until
2026-12-02T02:42Z; a successor may resume it with `poller start tamsinor`).

## What Russell asked for (1 Dec, 14:40)

1. Start the dev poller.
2. FUCQ-556: add the demo data it needs, as a new story, then pick that story.
3. Fix bugs FUCQ-557 to FUCQ-561.
4. Triage every To Do story for deprecation by the Angular/Java migration; pull in the ones that still stand.
5. Don't touch anything under epic FUCQ-612 (FUCQ-613 to 623, all imported as DEV-2026-12-01-tamsinor-001 to 011).

## Done

- Gateway PASS (claude and codex). Kit current (`inbox_setup.py check`: stale false).
- Jira pull at 14:55: 117 issues, 15 imported, 0 failed. FUCQ-624 sync comment posted.
- **FUCQ-627 created** (Story, High, parent FUCQ-433, "Blocks" FUCQ-556): Java demo scenarios for a declined order
  and a retailer-proposed handover time. Card `DEV-2026-12-01-tamsinor-015`, check-story OK. Cause it fixes:
  `lifecycle.approval.declineScenario.v1` and `lifecycle.appointments.scenario.v1.proposeChange` are off in the seed and
  nothing in the scenario catalogue (`demo-preparation-v1.json`) can switch them on; the approvals policy-file seam
  needs a composed policyVersion nothing exports (f556 declined case got 503 lifecycle-policy-unavailable).
  **Not yet claimed or triaged.** Claim it first, then FUCQ-556 AC4 resumes on it.
- FUCQ-624 description given Acceptance, Out of scope and `ui:` lines from its own Validate text; check-story OK.
- Closed thread MSG-2026-11-30-claimcheck-002.

## Bugs 557 to 561: where they really stand

All six (556 to 561) are claimed by usget, `status: partial`, branches fully merged into `gcsp-poc-dev` (0 commits ahead).
What is left on each, from their Results and the 30 Nov release hand-over:

| Bug | Card | Left |
| --- | --- | --- |
| FUCQ-556 | vesper-029 | AC4 (needs FUCQ-627), covering batch |
| FUCQ-557 | vesper-030 | AC5 human verdict (pairs in `docs/gcsp/evidence/offer-and-bell-parity-2026-11-23.md`), batch |
| FUCQ-558 | vesper-031 | AC3 human verdict, batch |
| FUCQ-559 | vesper-035 | AC2/3 final rendered date proof vs frozen Node, AC4 human verdict, batch |
| FUCQ-560 | vesper-032 | AC4 human verdict, batch |
| FUCQ-561 | vesper-033 | AC6 hosted release cue (see below), AC7 human verdict, batch |

The only engineering gaps are FUCQ-556 AC4, FUCQ-559 AC2/3 proof and FUCQ-561 AC6. The rest is human verdicts on
existing 1280 pairs (blank rows in the parity ledger above) and a covering browser run.

**FUCQ-561 AC6:** hosted dev shows "No future release cue is configured" because it boots in the mechanics scenario
(`gcsp-clock-scenario-v1`); `RunClock.controls` only offers Next release when a future `release` named time or a
generated release window exists. Starting Main successful journey on hosted dev should give the cue: check that first,
read-only, before any code change. Hosted dev auto-deploys `gcsp-poc-dev` (`render.gcsp-buddy-dev.yaml`).

**Browser run, f556 to f561, at base edbbef3e8:**
- Run 1 (15:03) was invalid: 12 fails, every one "frozen reference required", because `GCSP_NODE_REFERENCE` was not set.
- Run 2 (started 15:10) sets it. Log `.claude/test-runs/tamsinor-f556-561/run2.log`; suite log under
  `.claude/test-runs/web-e2e/` (newest folder). Worktree `.claude/worktrees/batch-web-e2e-20261201-1505`; drop it with
  `scaffold_git.py drop-branch --id batch-web-e2e-20261201-1505` when done.
- **Run 2 result (15:07 to 15:15):** 28 pass, 4 fail, 1 skip (the known f556 declined skip). Suite log
  `.claude/test-runs/web-e2e/web-e2e-20261201-150706-91fe6d/suite.log`.
  - Green: f556 (both groups), f558, f559 (both, so its AC2/3 date proof now passes against frozen Node), f560.
  - **f557 red**, one subtest, "frozen live-path same-case-state pair at 1280": Alex's case differs between Java and
    frozen Node. Java shows renewalDeadline 2026-12-01, reason "The renewal deadline is close...", dueAt 2026-11-23T09:00Z;
    Node shows 2027-01-30, "Please review my renewal.", 2026-11-24T11:30Z. Likely another fixed date that has now
    passed (like FUCQ-603 and FUCQ-605): 2026-12-01 is today. Diagnose before filing.
  - **f561 red**, AC7 precheck, "Both live release projections use the same actual scenario inputs and stock":
    Angular/Java has pending 1, buddyAllocated 1, onScheme 99; Node has 0, 0, 100. Same red as the 03:48 batch line.
  - No `_dev/batches.md` line written yet; write one as a targeted run (not a full batch).
- Env for a correct local run: `GCSP_E2E_NODE=/Users/usget/.npm/_npx/010ee680b2e968d8/node_modules/node/bin/node`,
  `GCSP_NODE_REFERENCE=/Users/usget/Claude/vehicle-matcher/.claude/worktrees/f555-node-reference` (clean, e44ed08a9),
  `GCSP_E2E_PG_MODULE=/Users/usget/Library/Caches/gcsp-test-stack/node/ce2f2e5a0c6256be373fe242/node_modules/pg/lib/index.js`,
  `GCSP_E2E_BROWSER_PATH=/Users/usget/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell`,
  then `_tools/test_stack.py heavy --ram-gib 3.5 --allow-daytime -- python3 -B apps/gcsp-web/e2e/run.py --case ...`.

## Migration triage of To Do (outside FUCQ-612)

Evidence gathered by a read-only agent and spot-checked (FUCQ-255's paths are Node-only `server/recommendation/`).

| Item | Verdict | Why |
| --- | --- | --- |
| FUCQ-255 | Deprecated | Refactor of Node `server/recommendation/` callers; Java has its own `RecommendationService`. |
| FUCQ-308 | Deprecated | Node 20 memory for the GCSP Node service, which FUCQ-482 retired; Java sizing is FUCQ-614 (612). |
| FUCQ-518, 519 | Already done | Fixed in 084c8e531, In Review in Jira; inbox cards vesper-004/005 are stale and held. |
| FUCQ-334 | Stands, blocked | Java/Angular presenter; AC needs the setup retention lifetime agreed first. |
| FUCQ-336 | Stands, blocked | Java clock; AC needs pacing, pause/reset and reconnect semantics agreed first. |
| FUCQ-337 | Stands, blocked | Needs FUCQ-338. |
| FUCQ-338 | Stands, blocked | Needs the minimal history fields agreed (recommendation awaits Russell). |
| FUCQ-341 | Stands | Process task, not tied to Node. |
| FUCQ-394 | Stands, deferred | Repo-wide evidence bloat; card says don't build until prioritised; card lacks AC headings. |
| FUCQ-535, 536 | Stand, blocked | Wait on Gary's Render setup (Authelia; Brevo variables). |
| FUCQ-537 | Stands, blocked | Live BMW systems not available. |
| FUCQ-590 | Stands, held | Card's related_story unresolved; Node half goes with retirement. |
| FUCQ-624, 625, 626, 627 | Stand, ready | New today; need triage lines, then claim. |

Rejecting FUCQ-255 and 308 in Jira waits on a collaborator's yes (not done).

## Next, in order

1. Record run 2 in `_dev/batches.md` (targeted, not a full batch). Diagnose the f557 and f561 reds (above); file each
   as a Bug through the defects skill if it isn't the date drift already covered.
2. Triage agent over DEV-2026-12-01-tamsinor-012, 013, 014, 015 (the stacks are `_tools/stacks/quarkus.md` and
   `postgres.md`), then claim tamsinor-015 (FUCQ-627) and build it; then FUCQ-624 and FUCQ-625 (bug-fixers), FUCQ-626.
3. FUCQ-561 AC6 hosted check; FUCQ-559 date proof from run 2.
4. Resume FUCQ-556 AC4 once FUCQ-627 merges.
5. Ask a collaborator for the six human verdicts (557, 558, 559, 560, 561, and 556 is done) in one message.
