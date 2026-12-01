# Session handover, 1 Dec 2026 (Russell's Code session)

Read this first. Then read `docs/gcsp/poller-handover-2026-12-01-quillon.md` (overnight run) only if you need its detail.

## Done today

- Jira now matches git. Merged cards that only need a person's yes say `built`, and Jira has them In Review.
  Rule: merged and not `status: partial` means In Review. Closing a card never moves Jira: run
  `SCAFFOLDING_HARNESS=claude-code SCAFFOLD_POLLER=quillon python3 -B _tools/jira_sync.py push` and apply its TRANSITIONs.
- f552 test compares offered cards only (7fba75c7f). FUCQ-494 Tab check added to f555 (1a8dc268d).
  Targeted browser run f552/f339/f555 17/17 at 1a8dc268d (`_dev/batches.md` 11:30 line).
- In Review: FUCQ-329, 454, 552, 320. Done: FUCQ-494, FUCQ-388 (its four Angular faults moved to Bug FUCQ-624).
- FUCQ-535 redrafted: Authelia beside hosted dev. FUCQ-536 redrafted: recipient gary.carter@ibm.com, prod's Brevo sender.
- Hosted dev: every demo employee's Notification email is gary.carter@ibm.com (stored per run; a reset may clear it).
- Gary has dev_mail note MSG-2026-12-01-quillon-002: copy Brevo settings prod to dev on Render. Only he has Render access.
- New epic FUCQ-612 "Finalise Java/Angular build and retire Node codebase", Stories FUCQ-613 to 623 (untracked
  leftovers found in finished cards' Results). New Bug FUCQ-624 under FUCQ-432.

## Open, for a person

- FUCQ-552 AC7: human verdict on the 1280 Node and Angular screenshot pair.
- FUCQ-607 f552 parity sign-off is now settled by Russell's ruling (Angular hides ineligible cars).
- FUCQ-606 f561 dates and option A; FUCQ-350 counting; FUCQ-338; FUCQ-394 priority; FUCQ-357 copy; FUCQ-549 AC1 wording.
- FUCQ-620: decide whether to switch the learned forecast on hosted.
- Russell: Cmd+Q Desktop to finish the scaffolding update, if not done.

## Known traps

- Daytime local browser runs: `_tools/test_stack.py heavy --ram-gib 3.5 --allow-daytime -- python3 -B apps/gcsp-web/e2e/run.py --case ...`
  with `GCSP_E2E_NODE` set to a pinned Node 24.22.3 (`~/.npm/_npx/*/node_modules/node/bin/node`).
- CI browser mode refuses every case: `FAMILIES` in `scripts/gcsp/browser-ci-batch.py` lags `apps/gcsp-web/e2e/run.py`.
- Hosted dev has no stock and Paula is past ordering, so offer journeys can't be checked there yet.
