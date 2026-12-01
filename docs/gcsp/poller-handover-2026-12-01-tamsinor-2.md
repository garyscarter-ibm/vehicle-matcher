# Poller hand-over 2, 1 Dec 2026 ~16:50 UTC (usget-tamsinor)

Read this first, then the `Next, in order` list in `docs/gcsp/poller-handover-2026-12-01-tamsinor.md` (hand-over 1).
To keep the same name, resume it with `dev_mail.py --poller tamsinor poller start tamsinor`; the lease runs to 2026-12-02T03:36Z.
Every builder's brief is in `.claude/plans/tamsinor-common-brief.md`.

## Russell's scope for this run (unchanged)

1. Build FUCQ-627, then FUCQ-556 AC4 on top of it.
2. Finish FUCQ-557 to 561.
3. Pull in FUCQ-624, 625 and 626.
4. Never touch epic FUCQ-612 (FUCQ-613 to 623; cards DEV-2026-12-01-tamsinor-001 to 011).
5. FUCQ-255 and FUCQ-308 were Rejected in Jira on Russell's yes. Card 046 is closed as rejected. Don't ask about them again.

## Done this session

- Gateway PASS (claude, codex). Kit current. The poller resumed as `tamsinor`.
- **f557 and f561 reds were diagnosed as one cause, filed as FUCQ-629** (card 016), `defect: test`.
  - FUCQ-606 moved the Java seed +60 days.
  - The frozen Node reference (e44ed08a9) still has the 1 Dec 2026 dates, and the replay doesn't adjust them.
- **FUCQ-561 AC6 is evidenced.** Hosted dev shows "Next release: Thu 26 Nov, 9:30am" with the button enabled. It was not pressed. Evidence: `docs/gcsp/evidence/f561-hosted-cue-20261201/` (the screenshot is untracked by .gitignore). AC6 is ticked on card vesper-033.
- **Batch lines are in `_dev/batches.md`:**
  - the targeted web-e2e f556 to f561 run (15:15);
  - node batch c9ae7d03d, red. 37 known plus the Node 26 load error, then 8 new failures from 3 causes. Filed:
    - FUCQ-630: stale seed hash, card 018.
    - FUCQ-631: order-plan canonical lead time, card 019.
    - FUCQ-632: order-plan submit fixture, card 020.
- **Triage done:** 012, 014, 015, 016, 018, 019, 020.
- **FUCQ-626 split** into FUCQ-633 (inventory; blocks the other two), FUCQ-634 and FUCQ-635 (cards 021 to 023). Old card 013 is closed as split. FUCQ-626 is not yet transitioned in Jira.
- **FUCQ-625 (card 014):** merged at b2ed6a30a, closed, Jira In Review. I reran `gcsp.api.cases`: 84 of 84 pass.
- **FUCQ-630 (card 018):** merged at 7f02e54e2. **Not yet closed**: run step C for it, and the Jira push.
- New Bug FUCQ-628 (card 017, current-vehicle page flicker, reporter Russell, Medium) was imported. Not triaged.

## In flight when this was written (branches and worktrees exist; each agent writes its own Result)

| Card | Jira | Agent | State |
|---|---|---|---|
| 015 | FUCQ-627 | story-owner Scooby Doo | Building to plan `.claude/plans/DEV-2026-12-01-tamsinor-015.md`, which ends with a "Rulings" section. Review, then merge. Then do FUCQ-556 AC4 (below). |
| 012 | FUCQ-624 | bug-fixer Yosemite Sam | **Built** at ff1c3995b. I reviewed the diff and the 390 capture (OK). Runner Doug the Dog is rerunning the specs into `.claude/test-runs/tamsinor-012-review/`. Merge if green. Before merging, read `docs/dev-inbox-ext/before-merge.md` (experience evidence: present in the Result). |
| 016 | FUCQ-629 | bug-fixer Timone | Building. It adds the `demo-renewal-dates` drift line; keep both lines in `_dev/test-drift.md` on merge. |
| 019 | FUCQ-631 | bug-fixer Charlie Dog | Building. |
| 020 | FUCQ-632 | bug-fixer Maximus the Horse | They escalated: the regenerated fixture also picks up FUCQ-321's wording and the f70 data. I ruled: accept the wider re-record (the test compares keys), and build it. |

If the notifications for these agents reach a session that didn't start them, read each card's `## Result` in its worktree under `.claude/worktrees/DEV-2026-12-01-tamsinor-<n>/_dev/in-progress/`. Use `scripts/agent_check.py` only from the session that owns them.

## Next, in order

1. As each card reports, review its diff and rerun its covering tests, then merge, then run step C (close the card, `drop-branch`, `jira_sync push` for that key only).
   - `jira_sync push` lists about 300 operations for other issues. **Apply none of them.** That backlog needs a collaborator to look first.
2. **FUCQ-556 AC4**, once 015 merges. Card vesper-029. In `apps/gcsp-web/e2e/orders-parity.test.mjs`, replace the unconditional declined skip. Select the new declined journey through the presenter scenario selector, then run f556. The journey keys are in 015's Result.
3. **Rerun f557 and f561**, once 016 merges. If they're green, the engineering work on FUCQ-557 and 561 is done.
4. Triage 017 (FUCQ-628), then 021 (FUCQ-633), then 022 and 023, which wait on 021, 014 and 015.
5. After about 5 merges, run the batch: node (for 018 to 020), java (for 014 and 015), web-e2e.
6. File Bug candidates the builders reported, through the defects skill:
   - FUCQ-624's siblings: "Version N" on preferences, "Policy" on the Greg case queue, "Result … · Policy" on comparison;
   - FUCQ-625's per-trigger command loop. Its measurement is already in FUCQ-635, so just name FUCQ-635.
7. Log in `docs/gcsp/dispatcher-learnings.md`: the shared `node link` for apps/gcsp-web gives NG0203 in `ng test` (cache key 444772cc…). Builders hand-link the older `a02ca099…` install. It recurred today (FUCQ-606, FUCQ-624).
8. Send one message to Russell (`mcp__opentabs__browser_notify` plus the reply) listing the human verdicts still open:
   - FUCQ-557 AC5, 558 AC3, 559 AC4, 560 AC4 and 561 AC7, on the 1280 pairs in `docs/gcsp/evidence/offer-and-bell-parity-2026-11-23.md`;
   - FUCQ-552 AC7;
   - also flag the ~300 pending Jira operations;
   - also flag that **prod Node (`gcsp-poc`) still has the 1 Dec dates** (`fixtures.js` requiredBy, `seed-v1.json` validUntil). The live demo may block cars from 2 Dec. Unchecked live.

## Memory added

`poller-delegate-follow-ups`: Russell asked why so much work was done inline. Send a scoper's open questions back to the same agent, and give probes to a runner.
