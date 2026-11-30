# Poller hand-over: usget-quillon, 30 November 2026

Russell asked for the dev poller with the session focused on defects. Poller name `quillon` (`usget-quillon`); a
successor may reuse it (`poller start quillon` prints `RESUMED`). Every rule in `AGENTS.md`, including the absolute
OneDrive ban, still applies.

## Done

- Kit tools refreshed (dev_mail 1.21.0, jira_sync 1.10.0), `6e0875b4b`. Gateway check PASS.
- **FUCQ-600 fixed, merged at 5acdf1245, closed** (DEV-2026-11-30-quillon-001, cleanup complete). The static build's
  separation guard missed symlinked macOS temp paths. Reviewer pass. Jira is In Review, waiting for a collaborator.
- **Node batch** at b1053da51 recorded red: the known FUCQ-555 37, plus a Node 26 load error (environment), plus
  FUCQ-600 (now fixed) and FUCQ-601 (`/api/nearby` 300 s timeout in the suite, passes alone).
- FUCQ-600 and FUCQ-601 filed under the defects procedure; FUCQ-601 is held (origin unresolved, label `origin-unknown`).
- SCAF-91 filed for two jira_sync.py 1.10.0 faults: (1) Jira omits empty `attachment`/`issuelinks`, so pull and the
  parenting audit refuse forever; (2) `bug_origin()` says "conflicting originating Stories" whenever a Bug links two or
  more Stories, even when the description names one of them. The audit is unrun until SCAF-91 is fixed.
- Workaround for (1), used three times this session: a JQL `attachments IS EMPTY` witness whose `updated` matches
  exactly, then set `attachment: []` in the saved file before `pull`.

## In flight at hand-over

- **Web batch recorded** (`abd0052c3`): red at 428eef5d8. On Node 24.22.3 (the pinned engine) one full run timed
  out 104 tests in 30 files; the same 30 files pass in chunks of five (124/124). Filed FUCQ-602. Always run the web suite
  with `PATH=/opt/homebrew/opt/node@24/bin:$PATH`; Node 26 also breaks oidc-auth. Lease released, worktree dropped.
- **FUCQ-601 and FUCQ-602 linked to originating Stories** (Russell asked that no Bug stay origin-unknown): FUCQ-601
  relates to FUCQ-23 (its test came from FUCQ-23's commit 2177a53f4), FUCQ-602 to FUCQ-439 (its single-process
  vitest config came from FUCQ-439's commit 9572feacd). `origin-unknown` removed; parents already matched.
- **Claimed and briefed** to bug-fixers: DEV-2026-11-30-quillon-002 (FUCQ-601, Emmet) and -003 (FUCQ-602, Barnyard
  Dawg), in their own worktrees. Review each diff and rerun its covering tests before merging.
- **UI triage done** (Cool Cat, 4f3b3dca7). Claimed for bug-fixers: DEV-2026-11-10-GC-010 (FUCQ-329, Hugh),
  DEV-2026-11-10-GC-025 (FUCQ-344, Dibble), DEV-2026-11-16-012 (FUCQ-494, Speedy Gonzales; reproduce in Angular first).
  FUCQ-377 (dog, story-lead) waits on a scope ruling (names follow the FUCQ-279 rule, request wording stays?).
  FUCQ-349, 400, 404 and 402 are not real at HEAD (retired by the Angular migration, or already repaired): closing
  them is a collaborator's decision, put to Russell.
- **Merged and closed this session (cleanup complete):** FUCQ-601 (5c6b72ba9, test servers bound to 127.0.0.1),
  FUCQ-344 (ecee71570), FUCQ-329 partial (d7ab54f44; browser check and new empty-state wording open), FUCQ-494 partial
  (75a77c0c2; not reproducible in Angular, regression spec only), FUCQ-591 (87f1f8240, checker marked historical),
  FUCQ-602 (bb2819f39, leaked fake timers; full web `npm test` now 2185/2185 in one run), FUCQ-395 (e6729e211, F71
  fixture). Jira: In Review, except 329 and 494, which stay In Progress. Branch-link ops are still queued.
- **Infra triage done** (Scrappy Doo, e03ca5aca). Open questions for a collaborator: swap the links on FUCQ-266
  (170 to 112) and FUCQ-395 (81 to 71); FUCQ-266 needs a ruling on next action and due time for closed cases (then
  story-lead, 5 points); close FUCQ-379 and FUCQ-393 as fixed in code?; FUCQ-590 can't name a Story origin (dev_mail
  refuses an Epic; SCAF story or reject).
- **Java triage done** (Sniffles, d31eb28d7). Claimed for bug-fixers at 17:10: DEV-2026-11-22-vesper-003 (FUCQ-517,
  Grub), DEV-2026-11-22-vesper-017 (FUCQ-541, Spike), DEV-2026-11-16-025 (FUCQ-508, Stanley Tiger; prove the timeout
  first). Results: FUCQ-508 merged 5dbcffadd and FUCQ-517 merged 027b0c1ba, both closed and In Review. FUCQ-541
  escalated (needs a refusal-receipt table or a TransactionRunner contract change; a design decision, then a
  story-lead), back in the inbox. FUCQ-517 rerun: one of six java-test runs errored 10/18 with its log lost; watch the
  next Java batch for a boot-guard error.
  Ready but not claimed: FUCQ-540 (dog, 5, route: story-lead) and FUCQ-497 (dog, 3; prerequisite: Gary's 19 Nov
  comment left item 3, the return location label, as his decision). For a collaborator: close FUCQ-518 and 519
  (fixed by 084c8e531) after a green Java batch; close FUCQ-543 as a duplicate of FUCQ-509; close FUCQ-498 as
  superseded.
- **16:15 pass:** no ready Bug is unclaimed. FUCQ-391 (DEV-2026-11-16-050): the Angular shell's Retry calls
  `auth.retry()` and shell.component.spec covers it, so it looks fixed by the migration (close is a collaborator's
  call). FUCQ-403 (DEV-2026-11-16-040): Angular CSS now uses `object-fit: cover` everywhere except
  `apps/gcsp-web/src/app/orders/orders.component.css` (`.order-media img`, contain), so a small remnant may be real.
  Both cards still fail check-story for a missing `ui:` line; add it in Jira (top of the description) before claiming.
- **Three triage agents** on the 23 held Bugs (they commit triage lines to the cards and append Jira description
  headings; no code). Java set (FUCQ-517, 518, 519, 540, 541, 543, 497, 498, 508); UI set (FUCQ-349, 329, 344, 377,
  400, 494, 404, 402); infra set (FUCQ-266, 379, 393, 395, 590, 591). Read the cards' `triage:` lines and git log for
  their results. Cards whose Bug links two or more Stories revert on every pull until SCAF-91 is fixed.

- **18:20 to 18:40, Russell's rulings applied.** FUCQ-540 merged c3fd959fe (113/113 covering Java tests rerun by
  the poller), closed and In Review. Closed on Russell's yes (f47e2fa2e, Jira Done or Rejected with comments):
  FUCQ-349, 400, 402, 404, 379, 393, 390, 522, 391 (Done), 543 and 498 (Rejected). FUCQ-518 and 519 wait for a green
  Java batch, then close. FUCQ-329 wording approved (comment). FUCQ-590: SCAF-92 filed, Bug left open.
  Rulings written into Jira and the cards (db1617906), then claimed for story-leads: FUCQ-541 (refusal-receipt table,
  DEV-2026-11-22-vesper-017, Pinky), FUCQ-266 (closed cases show no next action or due time, DEV-2026-11-10-GC-026,
  Miss Prissy), FUCQ-497 (one stored Return Location object per order, BCA Blackbushe, DEV-2026-11-16-016, Buzz
  Lightyear), FUCQ-524 (repair the preview with the empty sandbox kept and a reviewer pass, DEV-2026-11-22-vesper-007,
  Mugsy). Review each diff and rerun its tests before merging.
  **Link swaps approved but not done:** the Atlassian tools here can create links but not delete them, and the
  browser pane is not signed in. FUCQ-266 still links FUCQ-170 (wanted FUCQ-112), FUCQ-395 still links FUCQ-81
  (wanted FUCQ-71). FUCQ-541 merged 7d4fb2e99 (new table renewal_case_refusals, migration V541_1; poller rerun
  135/136 plus the running-database test 3/3), closed, In Review; the next Java batch must include it. FUCQ-524 merged d175fa4f0 (preview HTML trusted only inside the sandbox=""
  iframe with a no-script CSP; reviewer approved with changes, applied; poller rerun kit+outbox 409/409, check:boundaries
  pass); stays In Progress until the overnight web-e2e runs case f524. FUCQ-266 merged afc5e77df (migration V546_2; poller rerun Java 233/233, Angular cases+help pass)
  and FUCQ-497 merged 94a091f7d (migration V497_1, table return_locations with the one BCA Blackbushe row; poller rerun
  166/166); both stay In Progress until the overnight web-e2e runs f266 and the Orders Return place check. The overnight
  web-e2e batch now covers f524, f266, FUCQ-497, FUCQ-329 and FUCQ-494; the next Java batch must include migrations V541_1,
  V546_2 and V497_1. Merges into .product-map/work.json conflict every time (each story appends); /tmp/quillon-tools/pm-merge.py
  keeps both sides. FUCQ-377 waits: Russell asked what the FUCQ-279 naming rule is.

## Next

1. Read `dev_mail.py queue` after the triage commits; claim the ready Bugs (bug-fixer per Bug, capacity check first).
2. **FUCQ-524** (DEV-2026-11-22-vesper-007) is a real, unfixed preview-formatting Bug. Its card says "capture only, no
   repair claim" and `design_impact: yes`; check whether a repair is authorised before claiming it.
3. FUCQ-390 (DEV-2026-11-16-051) and FUCQ-522 (DEV-2026-11-22-vesper-008) are already fixed on base (fix commits
   10fec0636/b97700010 and f06505772, regression tests present). Closing them was put to Russell and not yet answered.
   FUCQ-403 and FUCQ-391 need the current Angular screens checked before any close.
4. The web-e2e batch is overdue but needs 3.5 GiB: overnight (00:00–07:30) or CI only.
5. Jira push: the queue holds about 129 older operations for other issues; Gary's poller found many stale
   (DL-20261126-ISHBEL-01). Only FUCQ-600's were applied and marked.
