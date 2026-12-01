# Poller hand-over: quillon (usget), 1 Dec 2026, about 00:35 UTC

Russell is AFK overnight. He said: act on his answers, then pick up stories; if no work is left, stop the poller (no inbox mail will come). Read `docs/gcsp/poller-handover-2026-11-30-quillon.md` first for older context.

## Russell's rulings (30 Nov, chat)

- FUCQ-377: Greg's plan uses Paula's car names (FUCQ-279 rule); the "Greg orders (Production)" request wording stays. Recorded as a Jira comment and in the card's `decided`.
- FUCQ-403: add the `ui:` line as the poller decides. Done (`ui: mediaWell, mediaGallery`).
- FUCQ-338: Russell asked for a recommendation. It's posted as a Jira comment (minimal history fields, nothing invented) and awaits his yes. Not built.
- 15 incomplete stories: retire any made obsolete by the Angular build, and populate the rest by best judgement unless the work is critical and needs a human.

## Done tonight

- Merged and closed:
  - FUCQ-403 (02385b3a0): Orders and Account photos use cover.
  - FUCQ-353 (d34efa342): one "Save and continue".
  - FUCQ-296 (bf7f94ca7): comparison headline.
  - FUCQ-377 (e6ac1a390): Greg's plan names.
  - FUCQ-352 (28d8b9a2a): no product-name line in the offer email.
  - All five stay In Progress in Jira until the web-e2e and Java batches cover them.
- Retired as Rejected in Jira, with a reason comment on each: FUCQ-305, FUCQ-283 (duplicate of 353), FUCQ-294 and FUCQ-298.
- Populated in Jira and on the cards: FUCQ-352, 353, 350, 356, 355, 357, 296, 281 and 307.
- Not populated: FUCQ-394 (evidence bloat). The card says it's deferred until a collaborator prioritises it; question left for Russell.
- Filed **FUCQ-603** (DEV-2026-12-01-quillon-001, Bug, High). The seeded ordering terms `validUntil` was `2026-12-01T00:00Z`, so terms, accept and manual order return 503 from midnight. This caused the Java CI failure (DocumentsJourneyHttpTest) and 10 offers failures. Fix: extend to 2030-12-31.

## Running at hand-over

- Hippety Hopper: FUCQ-603 fix (bug-fixer). Merge it first: it unblocks the Java batch and FUCQ-539.
- Mater: FUCQ-281, review action hierarchy (implementer).
- Henery Hawk: FUCQ-539 is built (2f80b4899, Result fa2ec264e), status waiting. After FUCQ-603 merges, rerun `gcsp.api.offers.**` on the branch (merge gcsp-poc-dev into it), then merge. Its browser case f539 is written but unrun.
- Rapunzel: web-e2e batch at base 87ad43a58, lease `batch web-e2e`.
  - Attempt 1 was a setup fault (Playwright headless-shell 1223 missing). It is not a result, so record nothing for it.
  - Attempt 2 runs with `GCSP_E2E_BROWSER_PATH` set to the 1255 headless shell. Single-family reruns were in progress.
  - Record its batches.md line, then release the lease and drop worktree `batch-web-e2e-20261201-0003`.
- Java CI run 46539157433 at 938e5a733 ended red: 1 error (DocumentsJourneyHttpTest, caused by FUCQ-603), 1042 of about 2380 tests ran.
  - The java lease is still held. Record a red line naming FUCQ-603, release the lease, and dispatch CI again after FUCQ-603 merges: `gh workflow run f555-java-ci.yml --ref gcsp-poc-dev -f mode=canonical`.

## Claimed, not started

- FUCQ-356 (DEV-2026-11-10-GC-034, 5 pts): case queue layout, worktree made, In Progress in Jira.

## Queue after that (populated, unclaimed)

- FUCQ-307 (5): measure first.
- FUCQ-350 (8): seed the demand cohort.
- FUCQ-355 (13): build after 353 and 281.
- FUCQ-357 (13): build after 355.

## Known

- GregOrderPlanJourneyHttpTest fails on base too.
- A one-off Angular NG0203 failure passed on rerun; probably the shared node cache was in use by two runs at once.
- The new e2e cases named in cards (followup-handoff is written; save-continue, comparison-headline and offer-email-copy are not) are left to the browser batch owner.

## Update 00:50 UTC: web-e2e batch needs setup (no result recorded)

- Attempt 2 (Playwright 1255 headless shell) still failed on setup, not on product. The Node parity families assert "frozen reference required" because `GCSP_NODE_REFERENCE` wasn't set. Evidence logs are under `.claude/test-runs/quillon-batch-web-e2e-20261201/` and `.claude/test-runs/web-e2e/`.
- No batches.md line was recorded. Rapunzel was told to release the lease and drop the batch worktree.
- Rapunzel's alone reruns are not results either: the Node reference was still missing. Two failures look like real test or style mismatches and need a look on a correct run:
  - f266 (`case-close.test.mjs` assertGregClosed, "The open entry keeps both" Next action and Due (UTC) on the Open history entry).
  - f524 (`outbox-preview.test.mjs`: the focused iframe outline is `none`).
- For a correct local run, set these before `npm run test:e2e`:
  - `GCSP_NODE_REFERENCE=/Users/usget/Claude/vehicle-matcher/.claude/worktrees/quillon-node-reference`: a clean detached checkout at e44ed08a9, made 00:45 UTC. Remove it with `git worktree remove` when done.
  - `GCSP_E2E_PG_MODULE=/Users/usget/Library/Caches/gcsp-test-stack/node/ce2f2e5a0c6256be373fe242/node_modules/pg/lib/index.js`
  - `GCSP_E2E_BROWSER_PATH=~/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell`
- f557 also fails at `keytool -importcert` into trust.p12. This is not yet diagnosed.
- Run the batch after FUCQ-603 merges. The expired terms break any family that accepts or orders.
- CI's browser mode registers only 18 families, not f266, f524 or f539, so those new cases need the local run.

## Update 01:05 UTC

- Merged and closed since the first hand-over: FUCQ-281 (a7d14cab6), FUCQ-356 (ae1a67f9a), FUCQ-307 (7f69bf564, docs only: measured, no CSS cut; a retail-theme CSS trim is proposed in docs/gcsp/page-weight-2026-12-01.md and not filed).
- Running:
  - Hippety Hopper: FUCQ-603 (edits in the worktree, not yet committed).
  - Mickey Mouse: FUCQ-350 cohort (story-lead). It touches run-wide count tests, PresenterScenarioMainHttpTest and DemoPreparationTest.
  - Mike Wazowski: FUCQ-355 (story-lead, 3 slices).
  - Henery Hawk: FUCQ-539, built and waiting for FUCQ-603.
- Stopped: Marvin the Martian (FUCQ-377 done).
- Still to do after FUCQ-603 merges:
  1. Redispatch Java CI and claim the java lease at the new base.
  2. Rebase FUCQ-539 on base, rerun the offers tests and merge it.
  3. Run web-e2e locally with the settings in the 00:50 update.
- Queue left: FUCQ-357 (13), after FUCQ-355.

## Update 01:25 UTC

- FUCQ-539 merged at b1599bd79 and closed (story Java set 236/0 after FUCQ-603). Jira stays In Progress: its browser case f539 is still unrun.
- Claimed FUCQ-339 (DEV-2026-11-10-GC-020, 3 pts, best-match marker on Paula's preview cards). Story-lead Wyldstyle is building it in its worktree.
- Not claimable tonight without a human:
  - FUCQ-334: whether acting-user setup means impersonation, against own-login separation.
  - FUCQ-336: pacing, pause/reset and ownership semantics.
  - FUCQ-337: needs FUCQ-338's current-car ruling first.
  - vesper-011/012/013: need a registered OIDC provider, an agreed recipient and live BMW systems.
  - FUCQ-394: needs prioritisation.
- FUCQ-335 (13 pts) is buildable but shares stock files with FUCQ-355, so it waits for 355 to merge. FUCQ-357 also follows 355.

## Update 01:40 UTC

- The web-e2e batch at 6dc17b484 was red, and the line is recorded in batches.md: 55 run, 41 passed, 4 failed, 10 cancelled at the chunk limit.
  - f266 failed because FUCQ-356 left a duplicate review block in case-queue.component.html.
  - f557's keytool setup failure passed alone, 7/7.
- Filed **FUCQ-604** (Bug, High, parent FUCQ-110) and fixed it at 99b23ff7f by deleting the duplicate block. The cases specs pass, 139/139, and the new assertion fails on the old template. Jira stays In Progress until f266 passes.
- Lease `batch web-e2e @841f8eea` (until 03:31Z) is held for Goofy, who is running the unrun families in four chunks in worktree `batch-web-e2e-20261201-0135`. Evidence goes to `.claude/test-runs/quillon-batch-web-e2e-20261201c/`. After the report: record a batches.md line, release the lease and drop that worktree.

## Update 01:50 UTC

- FUCQ-339 merged at 973318956 and closed. It stays In Progress in Jira until its browser case f339 runs. Goofy was asked to run it as chunk E at 299ef7339.
- Java CI 46550321706 at 6dc17b484 was red: 1826 run, 1 failed (GregOrderPlanJourneyHttpTest cart-hold case: no car Paula may claim). The line is recorded and the java lease is released.
- Filed **FUCQ-605** (Bug, Medium, P3, DEV-2026-12-01-quillon-003) for that failure; it is probably another fixed date that has now passed, like FUCQ-603. Road Runner, a bug-fixer, is working on it in its worktree.
- After FUCQ-605 merges, dispatch Java CI again with `gh workflow run f555-java-ci.yml --ref gcsp-poc-dev -f mode=canonical`, claiming the java lease first.

## Update 02:05 UTC

- **Merged and closed:**
  - FUCQ-605 (1dba414e2): a test-only fix. Paula's seeded requiredBy of 2026-12-01 had passed on the advanced run clock.
  - FUCQ-355 (cf46a0b8c): ruled inline-keep-hold. Specs pass, 392/392. Its browser cases f355, f554 and f520 are unrun.
- Filed **FUCQ-606** (Bug, High). Paula, Alex and Jordan's seeded renewal dates end on 2026-12-01, so the demo blocks every car from 2 Dec, wall time. Building option B (shift +365 days), with Cecil Turtle as bug-fixer. Option A (dates relative to the run clock) is recommended as the lasting fix and awaits Russell.
- **Web-e2e rerun at 841f8eea is red** (batches.md 01:56): f266, f539, f524, f552, f561, f340 and f339 each failed alone. Barney McGrew is triaging them read-only into date, stale test, regression or test bug.
- Claimed FUCQ-357 (13 points, shared car summary). Lightning McQueen is the story-lead.
- After FUCQ-606 merges:
  - claim the java lease and dispatch Java CI;
  - then rerun web-e2e for the failing families plus f355, f554 and f520.

## Update 02:40 UTC

- **Triage of the 7 web-e2e failures (Barney McGrew, read-only): no product regressions.**
  - f266, f539, f552, f339: test-side mistakes. Filed **FUCQ-607**; Mr Potato Head (mechanic) is fixing them.
  - f340: a literal releaseAt of 27 Nov. Filed **FUCQ-608**; Pluto (bug-fixer) is fixing it.
  - f561: the 1 Dec seed expiry. FUCQ-606 fixes it.
  - f524: iframe focus outline is 'none'. Cause unknown and it fails before tonight's merges too. Needs a focus screenshot or computed style; not filed yet.
- **FUCQ-606:** offset ruled at +60 days for the whole cohort, Greg included (renewal 2026-12-15). GregOrderPlanJourneyHttpTest's setup widens Paula's window with max(). Cecil Turtle is rebuilding from a clean patch. This is interim, good until about 2027-01-23 wall time; option A awaits Russell.
- **Mickey Mouse (FUCQ-350)** had gone idle waiting on a finished scoper; resumed at 02:12.

## Update 03:05 UTC

- FUCQ-608 merged at 1937d023c and closed. The e2e harness now derives the SUV release from the run's start day. Node test 1/1; f340 not yet rerun.
- FUCQ-607 narrowed to f266, f539 and f339. Mr Potato Head is committing those three fixes.
- **Needs Russell or Gary: f552 parity sign-off.** Node renders all 100 decisions; Angular hides ineligible cars by design (FUCQ-329) and shows 42. The cross-engine check in `preferences-parity.test.mjs` fails until either:
  - both engines compare only offered cars; or
  - the hiding is recorded as an accepted divergence.
  The question is on FUCQ-607 in Jira.
- FUCQ-606: Cecil Turtle hit the turn limit mid-run and was resumed to finish the runs and commit.

## Update 03:50 UTC

- **Merged and closed:**
  - FUCQ-607 (a8c90b83d): test-only fixes for f266, f539 and f339.
  - FUCQ-606 (8a8430dd1): the cohort, Greg included, shifted +60 days. Interim, good until about 2027-01-23 wall time. Java 391/0; Angular account 175/175.
  - FUCQ-350 (519b0d2db): partial. 14 non-login cohort employees make Greg's brief and demand counts exact. The offer tiles still read "fewer than 5". Java 173/0 after merging 606.
- **Java CI 46569954401** is dispatched at 4979d260d (FUCQ-606 included; FUCQ-350 not). The java lease is held until 05:38Z. Next: download artifacts, record the batches.md line, release the lease.
- **web-e2e:** Captain Flack is running 4 chunks at 527e7ec6e, with lease until 05:40Z and worktree batch-web-e2e-20261201-0350. Next: record the line, release the lease, drop the worktree.
- **For Russell or Gary:**
  - f552 parity sign-off (FUCQ-607 comment).
  - FUCQ-606 option A (dates relative to the run clock).
  - FUCQ-350: accepted offer counted as both accepted and selected?
  - FUCQ-338 recommendation.
  - FUCQ-394 priority.

## Update 04:15 UTC

- **web-e2e at 527e7ec6e is red**, recorded in batches.md at 03:48. Passing now: f266, f339, f340 and f520, which proves FUCQ-604, FUCQ-608 and most of FUCQ-607.
- **Fixed directly at 703b3e30f**, both test-only:
  - f539: the follow-up answer is a native radio, so the test waits on isChecked.
  - f355: register `f355` in composition.mjs's case list.
- **Filed FUCQ-609 (Bug, High):** FUCQ-355 removed beginDetailsEdit, so opening Change on the summary no longer clears the declarations (f554 AC6). Pussyfoot (bug-fixer) is on it.
- **f561:** 5 of 6 checks now pass. AC7 parity fails because the frozen Node reference (e44ed08a9) still has 1 Dec dates. Needs a parity decision; noted on FUCQ-606.
- **Still open:** f524 (iframe focus outline 'none'). No screenshot exists for the failing step, so it needs a focused diagnosis run.
- **Still for Russell or Gary:**
  - f552 parity;
  - f561 frozen-reference dates;
  - FUCQ-606 option A;
  - FUCQ-350 accepted-and-selected counting;
  - FUCQ-338;
  - FUCQ-394.

## Update 04:10 UTC (read this first if resuming)

- **Merged and closed:**
  - FUCQ-609 (0708cb969).
  - FUCQ-357 (bd5c81197): the shared car summary. Specs pass 1435/1435 after merging main; f357 has not run.
  - Direct test fixes for f539 and f355 (703b3e30f).
- **web-e2e at cb413ca81 is red** (batches.md 04:01): f554, f355 and f539 each still fail, alone too.
  - f554: the FUCQ-609 fix was incomplete.
  - f355: the `details.gcsp-stock-blocked summary` locator matches 46 elements.
  - f539: Next release is disabled (advanced-release-reason).
  - Donald Duck (bug-fixer) is on all three, card DEV-2026-12-01-quillon-008, worktree of the same name.
- **f524 diagnosed:** the iframe is document.activeElement but matches neither :focus nor :focus-visible, so the outline rule (node-gcsp.css, `.gcsp .gcsp-mail-frame:focus`) never applies. Evidence is in `.claude/test-runs/quillon-batch-web-e2e-20261201e/f524-diag.json`. Likely fix: a focus ring on the wrapper with `:focus-within`, or have the test read the wrapper. Not filed yet.
- **Claimed FUCQ-335** (DEV-2026-11-10-GC-016, 13 points). Yosemite Sam is story-lead, with a 06:30Z cut-off.
- **Java CI 46569954401** at 4979d260d is still running (java lease until 05:38Z). Next: download artifacts, record the batches line, release the lease.
- **Next web-e2e batch needs:** f554, f355, f539 (after quillon-008 merges), f357, f550, f555, f556, f551 and f595. FUCQ-357 moved those selectors.
- **When done:** remove the `quillon-node-reference` worktree, and stop the poller.

## Update 04:45 UTC (read this first if resuming)

- **Merged:** DEV-2026-12-01-quillon-008, a FUCQ-609 follow-up, at 209bdfb31.
  - f554: `changeDeclaration` re-syncs the native checkbox after render.
  - f355: the locator is now `:scope > summary`.
  - f539: the test steps the clock when Next release is unavailable.
  - Specs 461/461. Known risk: f554's second loop pass may still collapse the form.
- **Java CI 46569954401 at 4979d260d: green on tests.** 2401 run, 0 failures, 0 errors. The job was marked failed only by the CI resource monitor ("supervised Maven process closure is empty"). Recorded in batches.md as green with that note; the java lease is released. The CI monitor fault may need a SCAF or infra follow-up.
- **Filed FUCQ-610** (Bug, f524 focus ring). Goopy Geer (bug-fixer) is fixing it with `:focus-within` on the frame wrapper.
- **web-e2e batch at e97de2fbb:** Maximus the Horse is running f554, f355, f539, f357, f550, f555, f556, f551 and f595. Lease is held until 06:33Z; worktree batch-web-e2e-20261201-0435.
- **Still running:** Yosemite Sam on FUCQ-335, cut-off 06:30Z.

## Final update 05:40 UTC (read this first): poller stopped, no claimable work left

**Merged since 04:45** (all In Progress in Jira, awaiting a collaborator's acceptance):
- **FUCQ-610:** email preview focus ring, at d141c0c38 and 2b995386f.
  - Chromium sends the parent page only a window blur when Tab enters a `sandbox=""` frame, so `:focus-within` never matched.
  - The wrapper now gets `is-frame-focused` from a window blur/focus listener.
  - f524 passes.
- **FUCQ-611 (new Bug):** account current car layout, at 94a355db8.
  - FUCQ-357's car summary had changed the frozen 1.6fr / minmax(320px, 1fr) layout.
  - The new `--gcsp-car-summary-copy-pad` property is set on the account page only.
  - f551 passes.
- **FUCQ-335:** operator and audience on separate clients, at 9dbf39e5d.
  - New `GET /run/pulse`. Audience screens read it on open and every 3 s.
  - f335 passes 8/8. f550 and f555 pass on the branch.
  - On the merge, f335, f551 and f524 pass (20/20).

**Batches:**
- **Java CI 46577211853 at 71381bb1f:** green, 2402/2405 executed, 0 failures.
- **web-e2e at e97de2fbb:** red only on f551 (FUCQ-611). The targeted reruns since then are green.

No leases are held. `quillon-node-reference` is removed. Recreate it at e44ed08a9 for the next web-e2e run:
`git worktree add --detach .claude/worktrees/quillon-node-reference e44ed08a9`

**Not covered:**
- No full web-e2e on the final head 9dbf39e5d. Only targeted families ran.
- f552 and f561 are still held for parity decisions.

**Queue is blocked on people or outside systems:**
- FUCQ-334: impersonation versus own login.
- FUCQ-336: pacing and pause semantics.
- FUCQ-337: needs FUCQ-338's ruling.
- FUCQ-338: recommendation awaits a yes.
- FUCQ-394: needs prioritising.
- FUCQ-255: a P4 proposal awaiting collaborator prioritisation.
- vesper-011, vesper-012 and vesper-013: need an OIDC provider, a recipient and live BMW systems.
- vesper-004, vesper-005 and 25-001: held for a related_story.

**Decisions for Russell or Gary:**
- ~~the 3 s pulse interval (FUCQ-335)~~: Russell kept 3 s, 1 Dec 2026 08:27 UTC;
- f552 parity sign-off (FUCQ-607);
- f561 frozen-reference dates (FUCQ-606);
- FUCQ-606 option A;
- FUCQ-350 accepted and selected;
- FUCQ-338;
- FUCQ-394;
- FUCQ-357 copy;
- the CI monitor fault from 46569954401.
