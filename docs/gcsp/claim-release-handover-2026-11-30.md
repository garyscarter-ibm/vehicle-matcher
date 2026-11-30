# Codex claim handover — 30 November 2026

Russell instructed this chat to retain claims with unfinished uncommitted work and release the others, with a handover to all pollers. Audit: **27 Codex stories, 25 clean story worktrees, no unfinished uncommitted story work**. All 27 remote story leases were released through `_tools/scaffold_git.py claim-release`; a fresh remote read found zero remaining `usget` story leases and 32 peer leases. No story claim was retained.

All 25 branch tips are ancestors of published integration `origin/gcsp-poc-dev` at `2f6b27345a175e2347f72a54b824f5b3b87ab5cb`. Their implementation is already integrated; do not repeat merges because an older Result still assigns them to the dispatcher. Seven branches are ahead of their matching remote story branch, but every such commit is published on integration. Preserve branches and worktrees.

The table records work evidenced in each shared story's latest Result and its remaining acceptance work. Existing evidence is retained; this maintenance pass ran no product tests and claims no new acceptance. Check newer covering batch/native evidence at pickup before repeating pending work. The stopped delivery poller remains stopped.

Each DEV ID names its existing `_dev/in-progress/<DEV ID>.md` card, `dev/<DEV ID>` branch and `.claude/worktrees/<DEV ID>` checkout, except the shared FUCQ-576–578 checkout noted below. Card paths, acceptance criteria and Jira states are preserved. Claim release is a remote ownership release, not an acceptance or queue-status transition.

| Story / DEV ID | Work done | Work remaining |
|---|---|---|
| FUCQ-320 · DEV-2026-11-16-029 | Hatchback forecast retraining and local activation; four ACs evidenced. | Covering batches and remaining native/map lifecycle reconciliation. Hosted deployment was outside scope. |
| FUCQ-521 · DEV-2026-11-22-vesper-006 | Deliberate retry after proven no-effect refusal; all three ACs evidenced. | Covering batch and remaining native/map lifecycle reconciliation. |
| FUCQ-538 · DEV-2026-11-22-vesper-014 | Generated-stock provider/scenario tranche port; both technical ACs and canonical Java CI evidenced. | Covering browser batch and remaining native/map reconciliation. |
| FUCQ-542 · DEV-2026-11-22-vesper-018 | Old-car returns use the run clock; original AC and required Java gate evidenced. | Covering browser batch and remaining native/map reconciliation. |
| FUCQ-549 · DEV-2026-11-22-vesper-024 | Navigation recovery; AC2–4 evidenced, including signed parity verdict. | Resolve AC1 wording and obtain covering web-e2e evidence. |
| FUCQ-550 · DEV-2026-11-22-vesper-025 | Live employee-screen refresh; technical AC1–4 evidenced. | AC5 human review/pair publication and covering batch. |
| FUCQ-551 · DEV-2026-11-22-vesper-026 | Your cars/Buddy presentation repair; AC1–6 evidenced, including signed matching verdict. | Covering batch and whole-story acceptance. |
| FUCQ-552 · DEV-2026-11-22-vesper-027 | Preference tiles/chips and retry repair; AC1–6 evidenced. | AC7 human verdict, covering batches and remaining native reconciliation. |
| FUCQ-553 · DEV-2026-11-22-vesper-034 | Stock gallery/order-choice presentation repair; AC1–4 evidenced. | AC5 human verdict on pending/failed pairs; triage broader baseline differences separately. |
| FUCQ-554 · DEV-2026-11-22-vesper-036 | Manual review/summary repair; AC1–6 evidenced. | AC7 human verdict, covering browser batch and remaining native reconciliation. |
| FUCQ-556 · DEV-2026-11-22-vesper-029 | Order progress tracker/task presentation; AC1–3 and AC5–6 evidenced. | AC4 declined-order and proposed-handover help states remain unsupported; covering batch also remains. |
| FUCQ-557 · DEV-2026-11-22-vesper-030 | Greg's case queue sort and readable gate labels; functional AC1–4 evidenced. | AC5 human verdict and covering shared batch. |
| FUCQ-558 · DEV-2026-11-22-vesper-031 | Greg's demand metric tiles/layout engineering evidenced. | AC3 human-reviewed 1280 pair, covering validation and remaining native publication. |
| FUCQ-559 · DEV-2026-11-22-vesper-035 | Greg planning controls/production actions and confirmation-time policy dates; AC1 evidenced. | AC2–3 final rendered date/frozen-Node proof and screen review; AC4 human verdict; covering batches. No post-F598 browser pass is established. |
| FUCQ-560 · DEV-2026-11-22-vesper-032 | Comparison range bars/presentation; AC1–3 evidenced. | AC4 collaborator comparison verdict and covering batch. |
| FUCQ-561 · DEV-2026-11-22-vesper-033 | Presenter console/release grid repair; five of seven ACs evidenced. | AC6 hosted release cue/action, AC7 human pair verdict and covering batch. |
| FUCQ-565 · DEV-2026-11-23-001 | Buddy current-car comparison and points-saving development/evidence complete. | Current Java/browser covering batch and human parity verdict within F565/F555. |
| FUCQ-567 · DEV-2026-11-23-vesper-001 | Java activity offer links repair; all three original ACs evidenced. | Covering browser batch and remaining native publication/acceptance workflow. |
| FUCQ-570 · DEV-2026-11-23-003 | Run-clock brief writes repair; connected proof now covers AC4. | Covering batch and Java/native disposition. |
| FUCQ-571 · DEV-2026-11-23-vesper-004 | Catalogue documentation regression repair; 22 scoped tests recorded passing. | Covering disposition and native acceptance. |
| FUCQ-572 · DEV-2026-11-23-vesper-005 | Dual-role Greg lifecycle-reader repair; AC1–3 evidenced. | AC4 final-source Java covering and connected/browser integration; Node preservation/disposition and native acceptance. |
| FUCQ-576 · DEV-2026-11-23-vesper-009 | Comparison/learning golden reconciliation; no original Bug AC remains. | Covering suites/final source pin and separate F555 human sign-off. |
| FUCQ-577 · DEV-2026-11-23-vesper-010 | Mileage/policy caller repair; no original Bug AC remains. | Same covering disposition as F576. Reuse F576's `DEV-2026-11-23-vesper-009` checkout/branch; this card has no separate checkout. |
| FUCQ-578 · DEV-2026-11-23-vesper-011 | Read-only policy coverage repair; no original Bug AC remains. | Same covering disposition as F576. Reuse F576's `DEV-2026-11-23-vesper-009` checkout/branch; this card has no separate checkout. |
| FUCQ-581 · DEV-2026-11-23-vesper-014 | Manual-claim run-clock correction evidenced. | AC4 canonical Java covering and connected browser/legacy integration. |
| FUCQ-593 · DEV-2026-11-24-sorrel-001 | Orders vehicle name/photo repair and scoped validation evidenced. | Original AC's human same-state Orders verdict. |
| FUCQ-595 · DEV-2026-11-25-004 | Your cars failure/retry/Buddy status repair; AC1–3 evidenced. | AC4 human same-state pair verdict and covering web-e2e batch. |

FUCQ-521 stash `972899b8297f983686f06c54faf76cd1e2cb24db` contains only generated `_tools/__pycache__/scaffold_git.cpython-315.pyc`; it is preserved. Root untracked impact receipts, the independent onboard-brand skill and Python caches are preserved and were not treated as unfinished work on these stories. FUCQ-554's integrated branch history includes separate FUCQ-596 work; do not attribute that work to F554.

The 26 November stop handover retains shared batch details: [Velko handover](poller-handover-2026-11-26-velko.md). No full browser batch is established by its targeted Linux result, and its Node batch remains RED. Use current shared batch records to reconcile subsequent evidence. All existing Story acceptance, peer ownership, resource limits and the absolute OneDrive restriction continue to apply. This handover authorizes no new implementation or acceptance.
