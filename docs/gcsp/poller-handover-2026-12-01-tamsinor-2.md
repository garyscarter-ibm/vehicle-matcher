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

## State at ~17:15 UTC (updated)

**Merged, closed and In Review in Jira (6):**

| Jira | Card | Merge commit |
|---|---|---|
| FUCQ-625 | 014 | b2ed6a30a |
| FUCQ-630 | 018 | 7f02e54e2 |
| FUCQ-624 | 012 | c4190ad8e |
| FUCQ-631 | 019 | 87f9dfc87 |
| FUCQ-632 | 020 | ac69cffc9 |
| FUCQ-629 | 016 | 6a3679b60 |

Notes on these:
- FUCQ-632 also re-recorded FUCQ-321's wording and the f70 data. It also mirrored the derivative `name` into `blocks/gcsp/greg/plan/fixtures.js` and `docs/gcsp/shared-contracts.md`. Both were my rulings.
- After FUCQ-629, f557 and f561 run 14 of 14, and both Node-parity subtests pass. An independent rerun confirmed it (`.claude/test-runs/web-e2e/web-e2e-20261201-170346-a9cec4/suite.log`). **The engineering work on FUCQ-557 and FUCQ-561 is done**; only the human verdicts are left.
- The two new drift lines, `demo-renewal-dates` and `seed-hash-pin`, are both in `_dev/test-drift.md`.
- Learnings entry DL-20261201-TAMSINOR-01 covers the NG0203 fault from `node link` for apps/gcsp-web.

**Still building:** card 015, FUCQ-627, with story-owner Scooby Doo, to plan `.claude/plans/DEV-2026-12-01-tamsinor-015.md`, which ends with a "Rulings" section. Branch `dev/DEV-2026-12-01-tamsinor-015`. If its notification doesn't reach you, read the `## Result` in `.claude/worktrees/DEV-2026-12-01-tamsinor-015/_dev/in-progress/DEV-2026-12-01-tamsinor-015.md`. Review the diff and rerun the plan's Java command, then merge, close it, and push its Jira status.

**New Bugs filed this session, untriaged:**
- FUCQ-638, card 026: the intermittent f555 "Tab keeps focus inside the dialog". It fails on base commits too.
- FUCQ-639, 027: "Version N" on saved preferences. Check-story warns that its AC2 parity item names no screen.
- FUCQ-640, 028: policy version on the Greg case queue.
- FUCQ-641, 029: result id and policy on comparison.
- FUCQ-628, 017: current-vehicle page flicker, reported by Russell.

**Other new Bugs, not ours:**
- FUCQ-636, card 024: Java/Angular stock gallery shows no images, High. Outside this run's scope.
- FUCQ-637, card 025: Paula's hosted contract expired. Its text says GC's poller owns it, because the fix needs Render access. Leave it.

## Next, in order

1. When 015 merges, do **FUCQ-556 AC4** (card vesper-029):
   - in `apps/gcsp-web/e2e/orders-parity.test.mjs`, replace the unconditional declined skip;
   - select the new declined journey with the presenter scenario selector, using the keys from 015's Result;
   - run f556.
2. **Batch run:**
   - node covers 018, 019, 020 and 016. It should come back to the 37 known failures plus the Node 26 load error.
   - java covers 014 and 015.
   - web-e2e covers 012, 016 and 015.
3. Triage 017, then 026 to 029, then 021, which blocks 022 and 023.
4. **One message to Russell** (`mcp__opentabs__browser_notify` plus the reply):
   - the human verdicts on FUCQ-557 AC5, 558 AC3, 559 AC4, 560 AC4, 561 AC7 and 552 AC7, on the 1280 pairs in `docs/gcsp/evidence/offer-and-bell-parity-2026-11-23.md`;
   - the ~300 pending `jira_sync push` operations, none applied;
   - prod Node (`gcsp-poc`) still has the 1 Dec dates, so it may block cars from 2 Dec. Unchecked live.
   - FUCQ-626 needs a Jira transition now that the split is imported.

## Memory added

`poller-delegate-follow-ups`: Russell asked why so much work was done inline. Send a scoper's open questions back to the same agent, and give probes to a runner.
