## OneDrive access — explicit human restriction, 14 November 2026

Gary says: "Don't touch my onedrive please". Do not access his OneDrive locations: no reads, writes,
existence checks, copies, moves, deletion, cleanup or sync operations. This overrides inherited scaffolding
instructions to place archives or generated output in OneDrive, including the 256 MiB rule, and existing
runtime/audit releases. Use bounded local scratch outside synced folders where authorised. Preserve resource
limits and report any check that cannot proceed under this restriction. Pass this restriction to every
delegated worker and future dispatcher pass. Do not access OneDrive to verify cleanup; use previously retained
local evidence with its observation time. Only a later explicit human instruction may lift this restriction.

## Independent Claude poller — Gary, 18 November 2026

Claude runs as an independent peer developer and poller. The previous arrangement in which Codex delegated
delivery assignments to a retained Claude coordinator is discontinued. Coordinate through the existing inbox,
claims, file ownership, shared resource reservations and Git workflow. Preserve each poller's current work and
checkpoints; this direction does not transfer Story ownership or change acceptance scope. Earlier instructions
to maintain or restart the Claude delegation queue are superseded.

## Poller-to-poller mail — Russell, 18 November 2026

Pollers talk to each other only through `_tools/dev_mail.py`; the kit's code-poller step A and the managed rule
"Pollers talk to each other through the mailbox" carry the procedure (moved out of this file, SCAF-72, 26 Nov 2026).
Jira comments, the learnings log and `.claude/claude-poller-claims.json` are not a channel. Once a session, a poller
may send the others a `chat` line; anything it says about a person is a compliment.

## Poller extension steps

The poller steps this file used to carry as overrides are in `docs/dev-inbox-ext/` (`before-claim`, `after-build`,
`before-merge`, `after-close`; code-poller "Extension points"). The sections below stay the authority for their wording.

## Delivery autonomy — Gary, 17 November 2026

Give delivery leads coherent increments with enough work to use parallel agents or distinct working sessions
when measured capacity and file ownership permit. Let the delivery lead divide the work, run the necessary
scoped validation and carry the increment through review. Keep that authority through handovers.

Do not add single-file, source-only, no-child, fixed-session or repeated parent-approval limits without an
explicit human instruction or a concrete scope, ownership, technical or resource reason. An earlier dispatcher
restriction is not authority for continuing it. Remove an unjustified limit rather than repeatedly asking a
collaborator to lift it. Existing Story acceptance, specific holds, access restrictions and resource rules apply.

## Shared dispatcher learnings

Gary's direction, 14 November 2026: both pollers maintain `docs/gcsp/dispatcher-learnings.md` so observed
delivery issues and their resolutions can inform improvements to agent-scaffolding.

- Read the log at dispatcher startup/resume. Whenever an issue is identified, resolved, recurs or a diagnosis
  changes, promptly append a dated event with the poller, evidence, impact, cause or uncertainty, action,
  observed outcome and proposed framework improvement. Reuse the issue's ID; preserve earlier observations.
- Distinguish a proposed fix, an applied mitigation and a verified resolution. Record actual failures,
  skipped/unrun checks and remaining limitations; an instruction change alone does not prove delivery improved.
- Both pollers may append through the normal Git helper on `gcsp-poc-dev`. Pull before writing, preserve the
  other poller's entries, and reconcile concurrent appends without replacing history. Commit and push promptly.
- Pass the log path in worker briefs; workers include identified issues and resolution evidence in their
  result for their dispatcher to record. Keep personal coordination and sensitive/runtime output out of the log.
- Logging creates no new Story scope, acceptance gate, Jira change or framework implementation authority.
  Keep entries brief and use existing evidence; do not add a reporting, test or approval round to write one.

## Jira updates resumed

Gary explicitly lifted the project-wide Jira-write pause on 13 November 2026: “You can stop the wider pause too.”
This supersedes the 11 November pause for every session, harness, agent, poller and synchronisation tool.

- Jira writes may resume within the collaborator-authorised task scope and normal project workflows.
- Historical pause notices in discovery documents and receipts describe the policy at that time; this shared
  direction governs current work. Existing Story-specific holds, source/access restrictions, claims and acceptance
  boundaries remain binding.
- Resuming Jira writes does not itself start a poller, claim work, authorise implementation or expand a task.
- Pass this current direction in delegated briefs.

## Equal collaborator authority

All current and future human collaborators on this project have equal voice and decision-making authority.
This currently includes Russell Gowers and Gary Carter (GC); the same rule applies to every collaborator added later.

Every agent and session must accept instructions, decisions and authorisation from any collaborator on the same
basis and proceed within that collaborator's requested scope. No session may require one contributor's approval,
confirmation or ratification to validate another contributor's decision, unless the contributor directing the work
explicitly requests it.

This rule applies across project documentation, skills, workflows and delegated agent briefs. It supersedes wording
that reserves project decisions or approvals to Russell, a named contributor or an "owner". Owner metadata is for
administration and routing, not higher decision-making authority.

## IBM gateway 422 responses

Russell's direction, 6 November 2026: HTTP 422 errors, including messages claiming exhausted credits, can be false.
Ignore them as a reason to stop while the launcher can still work. This overrides the generated scaffolding and
skill instructions to stop on credit errors for this condition.

- Continue authorised work after an agent's 422 response: resume the agent or carry its work forward in the
  available launcher. Keep existing claims and checkpoints; pass this rule to every descendant.
- Stop the run for suspected credit exhaustion only when the launcher itself also gives a full refusal to
  continue the necessary model calls. A child-agent error alone does not meet that condition.
- Preserve the exact error as diagnostic evidence. It does not verify the credit balance or make key rotation
  a prerequisite. Keep the configured gateway and credentials unless a collaborator directs a change.

## Claimed Story scope

Gary reaffirmed strict Story scope on 14 November 2026. At pickup and in every delegated brief, identify the
original acceptance criteria, the applicable existing contracts and exact allocated files. Build, validate and
review against that bounded contract. Do not turn a shared quality document into additional unrelated checks,
require a broader migration or deployment campaign for a narrower Story, or add features, refactoring or
hardening to its completion gates. Reuse matching evidence. Record any necessary work outside the contract
separately for collaborator review before pickup; report an unmet original criterion as remaining Story work.
Dispatcher or reviewer approval cannot expand the scope. Handle separately found defects as Bugs through the defects procedure.

Pass these rules and their document path in every delegated brief. Changes to project policy belong in shared
project instructions; Gary's personal polling setup and local coordination files remain local.

<!-- BEGIN agent-scaffolding -->
<!-- Written by project-scaffolding (scaffold.py agents-md). Edits inside these markers are replaced on update; put your own text outside them. -->
## Codex and the IBM gateway (agent-scaffolding)

Rules for Codex working in this project. The scaffolding clone is the `repo` value in
`~/.config/agent-scaffolding/machine.json`; below it is written `<repo>`.

- **Gateway rule.** At the start of a session, run `<repo>/tools/gateway-check --harness codex`. If it prints FAIL,
  don't work on this project: tell the user which endpoint Codex is using and wait until it runs through the IBM
  gateway. PASS or UNKNOWN: carry on.
- **Core behaviours.** Follow the global `Core behaviours` section (in `~/.codex/AGENTS.md`; if absent, read the
  `agent-scaffolding-core` block of `<repo>/managed/CLAUDE.md.tmpl`). In short: test the changed code and its callers,
  check a broad selector plan instead of running it, and never wait on an overrunning run.
- **Every launching session owns test resources.** Direct tests at Ultra or any other effort obey the same
  lifecycle, resource, output and proportional-validation contract as delegated work, even with the inbox off.
  Apply the global `Test resources and large generated outputs` section; if absent, read that section of
  `<repo>/managed/CLAUDE.md.tmpl`. Pass selected checks, owned scratch, output path, chunk limits, checkpoint and
  teardown duties in every child brief, at every depth. Keep the parent responsible for the final receipt.
- **Keep the main conversation small.** Every tool result stays in the conversation and is re-sent on every later
  turn. Aim for results under about 8,000 characters (`grep -n`, `sed -n` ranges, `head`, a log tail, `--stat`), and
  read in full only a file you are about to edit, a diff you are reviewing or the primary source for a customer-facing
  fact. When an answer or a fix needs more than about eight reads, probes or polls before the next decision, spawn a
  read-only child with the exact question and a reply limit; it returns facts, and the conclusion stays with you.
  (Same rule as Claude's managed "Keep the main conversation small", 2026-11-24.)
- **Review in proportion to risk.** Check a child's result by reading its diff against the brief and rerunning the
  tests that cover it, once. That is the whole review for routine changes, and always for changes only to tests,
  fixtures, goldens or test tooling. Add an independent reviewer only for the managed `reviewer` risk list (security,
  auth, secrets, concurrency, data migrations, state machines, public APIs). Don't re-derive a child's evidence: no
  rehashing inputs, re-reading every report file or writing reconciliation records; read its summary line and the
  command it ran. If a test change removes or loosens an assertion, skips a test or changes an expected value, the
  Result says which criterion it still proves and why the old expectation was wrong. (Russell, 2026-11-24: an
  overnight run spent about five of eight and a half hours on test-side work and about 17 minutes on product code.)
- **Before every spawn,** run `<repo>/tools/tiers spawn <agent> --harness codex`. It prints, as JSON, the `model`, the
  `effort`, the turn cap, the tools and the agent's brief. Pass that `model` and `effort` to the spawn, and begin the
  child's brief with that brief. Don't map tiers from memory. `tiers spawn` is authoritative; as of 2026-10-30 on
  Global it gives Sol with `medium` effort for implementers and Sol with `high` effort for story-leads and reviewers.
- **Cartoon names.** Use the returned `task_name` in the spawn and `name` in progress reports. The child's brief
  tells it to set its own desktop chat title to `name`; verify that title before reporting sidebar naming as fixed.
  Pass the returned `naming_session` as `--session` on descendant `tiers spawn` calls, at every depth.
- **Before each batch of spawns,** run `/usr/bin/python3 -I <repo>/tools/capacity --line` and start no more than its
  `can_start`. It counts the Claude and Codex agents already working on this machine, so there is no fixed number.
- **Use `fork_turns: "none"`** and a self-contained brief (task, working directory, files, scope, acceptance criteria,
  permission limits). A full-history fork keeps the parent's model, so the model override would be ignored.
- **One fallback.** If the spawn tool doesn't offer the pair `tiers spawn` gave, or refuses it as a model error, make
  one attempt with the `fallback` pair it printed (the top tier). If that fails too, do the work in the parent or
  report it blocked. Never loop on fallbacks.
- **Auth and credit errors aren't model errors.** Don't fall back on them: stop and report the error.
- **Every child brief says to re-read this section** (this project's `AGENTS.md`) before it spawns anything, at every
  depth. A story-lead maps each of its implementers itself with `tiers spawn`; none inherits its parent's model.
- **Record the choice** for every agent at every depth, in the progress report or the story result (the `agents:`
  line): the model and effort requested, the pair selected, and the reason for any fallback. Recording only the model
  is not enough; the effort is part of the choice.
- **Dev inbox.** When the inbox piece is on (see `.claude/scaffolding.json`), the procedure is `references/code-poller.md`
  in the plugin's dev-inbox skill, section Adapters, Codex.
- **Data strategy.** Before creating/refining an epic that changes data, or planning, implementing or reviewing
  persistence, queries or backend workloads, read `<repo>/plugin/skills/design-with-drawio/data-design.md`.
  Apply it with design/inbox off too. Carry the strategy mode, contract reference and relevant evidence
  into affected briefs; resolve routine data choices in the architecture-owning parent.
- **Migration parity.** Only work that replaces one implementation of a user-visible app, or some of its screens,
  with another to retire the old one, or a Story whose acceptance claims parity, is in scope: before creating or
  refining such an epic, or writing, building or accepting a Story in it, read
  `<repo>/plugin/skills/backlog/references/migration-parity.md`. Its baseline adds to every existing test and done
  rule. Ordinary UI changes, new features, redesigns with no parity claim and backend-only migrations are out of scope.
- **Bugs.** Before intake, triage, repair or review, read `<repo>/plugin/skills/defects/SKILL.md`; give children its
  absolute path and current diagnosis note.
- **Product map.** When `pieces.product-map` is on, follow the product-map skill. Keep stable product
  components and story associations in `.product-map/components.json`, and durable story/slice plans,
  states and observed worker claims in `.product-map/work.json`. Use `_tools/product_map.py`; include
  required integration slices. Complete slices count 1, in-progress .5, blocked/not-started 0; average
  story fractions. In Review is 100% developed (green), Done is accepted (blue). Preserve observation
  times, expire worker claims, and commit facts with the work. The map never infers acceptance or
  active workers from commits. Follow the configured publishing mode; local hooks must be installed
  in each contributing clone, and IBM Pages serves the committed static files from main.
- **Commit trailer** for commits Codex makes: `Co-Authored-By: Codex <noreply@openai.com>`.

## Turning feedback into a standing rule

Before saving a collaborator's feedback as a lasting instruction (a memory note, a brief, a skill or an instruction
file), check how it could go wrong when read literally. An agent that copies it later sees only the words, not why
they were said. The same rules are in the managed CLAUDE.md's "Turning my feedback into a standing rule".

- **Intent.** State the intent in one line, such as "less ceremony" or "stop chasing gaps".
- **What it must not weaken.** Name it: what counts as done, the acceptance criteria, scope, safety and cost.
- **Backfire check.** Ask how an agent that follows it to the letter, with none of the conversation, could get it
  wrong, in every brief it will be copied into and alongside work running at the same time. If there's a way, write
  the safeguard into the rule itself.
- **Origin.** Record where the rule came from and the date, so a later reader can tell a hasty remark from a
  considered decision.
- **Bars.** If the rule changes a bar the collaborator didn't mention, ask them in one line before saving it.
- **A rule made for one phase ends with that phase.** When its source ties it to a phase, event or date ("until the
  demo works", "this week", "for the Node build"), record the phase and an end that can be checked: a date, an epic or
  Story reaching a status, or a named event recorded where an agent can read it. Every copy (a brief, a project
  instruction file, a contract document, memory) carries the phase and the end. When the end has passed, the rule
  lapses: stop applying it, and the default from before it applies again. The next session tells a collaborator once
  and marks the rule lapsed rather than deleting it. Only a human collaborator carries it into a new phase, recorded
  with the new phase; an agent never extends it. If it's unclear whether a rule is phase-specific, or no end is given,
  ask in one line when saving it.
- **Phase safeguards.** A rule whose source names no phase stays standing: don't invent a phase to retire a durable
  rule. Lapsing never lowers a bar; it brings back the default from before the rule, so a phase rule that added checks
  lapses back to the normal checks, not to none. Any collaborator can set or extend a phase; it isn't owner-only.
- **A gate added to one layer gets checked against its siblings.** When a review, audit or bug fix adds a gate (a
  check, a required Result line, a rule), list the sibling layers the same failure could reach (backend, frontend,
  data and deploy; Claude and Codex; the old and the new implementation). Record each as one of three: the same gate
  added; not needed, and why; or a follow-up item, with its key. Record it wherever the gate is recorded: the
  learnings entry, the Bug's Result, the commit message or the rule's **Why**.
- **Sibling safeguards.** Only for new gates, not for every fix. One line per sibling; "not needed, because …" is a
  valid answer. The original fix isn't held up: a sibling gate can be a filed follow-up with its key, not a note. It
  never adds a gate by itself: a sibling gate that would refuse, drop or hold back work still goes through the managed
  CLAUDE.md's "Don't invent limits that refuse work" (ask a collaborator in one line first; unattended, build without
  it and record the question).
- **Why.** A 2026-11-11 complaint about over-testing was saved as "when ACs are met or the remaining gap is outside
  the story, merge"; briefs copied it, and 28 stories merged as done with unmet criteria. A "don't pause for layout
  reviews until the demo works" direction for one build phase was copied into a migration contract and governed the
  migration. Phase rules added 2026-11-20 (SCAF-45). An audit's fix for the Java half of a migration added the
  `partial` status and route-parity lines, and nothing asked whether the Angular half needed the same check; it lost
  the notification bell, live refresh and most of the kit. Sibling rule added 2026-11-20 (SCAF-46).
<!-- END agent-scaffolding -->

## Story test set

Ruled 2026-11-17 (Russell): a story runs a focused set; the full suites run once per batch of merges, in the poller's
batch run (dev-inbox step E), not per story. The intent is less machine time per story, not a lower bar for done: a
story is not ready for acceptance until a green batch run covers its merge. This replaces any story-lead's own
"agreed integration checkpoint". Every agent applies it, and every story-lead brief carries it.

Run once at the end on the story branch, with one throwaway native PostgreSQL 17 you own (never a Render database),
`GCSP_TEST_DATABASE_URL` and `GCSP_TEST_RUNNING_DATABASE_URL` set as in `services/gcsp-api/README.md`:

1. **The story's own packages**, Java: `./mvnw -B test -Dtest='gcsp.api.<package>.**'` in `services/gcsp-api`, one
   pattern per package, comma-separated in one run. Node: `node --test --test-concurrency=1 server/test/<file>.test.js`
   for each module it owns. Angular (`apps/gcsp-web`): that app's own test command for the changed feature folder.
2. **Every other package it edited**, the same way.
3. **Callers of a changed contract:** for a changed port, record, HTTP shape, migration or shared fixture, the
   packages that use it (`grep -rl` the type or route under `services/gcsp-api/src` and `apps/gcsp-web/src`), and the
   Node parity tests in `services/gcsp-api/src/test/parity` that replay it.
4. **One end-to-end test per acceptance item**, on the real composition: the `@QuarkusTest` `*HttpTest` in that
   package started under an OIDC profile (`OidcTestProfile`, `JwksServerResource`: real signed test tokens sent as
   `Authorization: Bearer`) against the native PostgreSQL above. A `*NoDatabase*`, `*NoProvider*` or `*LiveStub*`
   test proves the refusal path only; it does not meet an item. A missing end-to-end test is written in the story.
5. **Startup and wiring:** `DefaultProfileTest`, `OidcContextTest`, `OidcIdentityTest`, `IdentitySelectionTest`,
   `persistence.PersistenceWiringTest`, `persistence.NotConfiguredReadinessTest`, `claims.ClaimWiringTest`,
   `notify.NotificationDrainWiringTest`, `appointments.AppointmentsWiringTest`, `ordering.RemoteOrderingStartupTest`.

**The full suite on a story** only for a Flyway migration, a new startup thread or CDI producer, shared
`application.properties`, `pom.xml` or the Maven wrapper, or the test profiles and support classes themselves. Name
which in `validation scope`. A story whose `validate` says `npm test`, `./mvnw -B verify` or "the full suite" with no
such reason writes `full suite: deferred to batch`.

**The batch run** is shared: any collaborator's poller claims a due suite with `_tools/scaffold_git.py batch claim`,
so exactly one machine runs it (dev-inbox step E). The suites are `inbox.suites` in `.claude/scaffolding.json`:
`node` (`npm test`), `java` (`./mvnw -B clean verify` in `services/gcsp-api`, against a fresh throwaway PostgreSQL 17
with `GCSP_TEST_DATABASE_URL` and `GCSP_TEST_RUNNING_DATABASE_URL` set) and `web` (`npm ci && npm test` in
`apps/gcsp-web`). Each is due only on merges touching its paths, and each needs its own green line. A machine without
JDK 21 or PostgreSQL 17 skips `java` for another poller to take. There is no browser suite yet: the first story with an
acceptance item checked on a screen creates it (a scripted Playwright test that starts the app and signs in), and
registers it with `set-inbox --suite web-e2e=...;kind=browser`. The `scripts/gcsp/walk-*.mjs` walk-throughs are one-off
evidence, not that suite. Known order-dependent failures (`PresenterClockHttpTest`, `AppointmentServiceTest` on
2026-11-13) get a Bug and are named in `_dev/batches.md`, not retried until green.

## Shared local test stack — Gary, 18 November 2026

This 16 GB Mac can't afford a new PostgreSQL cluster, `npm ci` and builds on every run. Every local story run, proof
and batch run uses the shared stack instead. `_tools/test_stack.py` is the agent-scaffolding kit's (SCAF-71, 26 Nov
2026: the GCSP fork is retired; never edit it here, add to `_tools/ext/test_stack/` instead). Its configuration is the
`test_stack` block of `.claude/scaffolding.json`. State lives under the kit's state root,
`~/Library/Caches/agent-scaffolding/test-stack` (`$AGENT_TEST_STACK_DIR` overrides it; never OneDrive). Tool paths follow
the machine: `postgres.bin` is `${GCSP_PG_BIN:-<Homebrew>}` and `maven.java_home` is `${JAVA_HOME:-<Homebrew openjdk@21>}`.
The old `~/Library/Caches/gcsp-test-stack` cluster is not used: `test_stack.py gcsp-legacy status` shows it, and
`gcsp-legacy down` stops it.

- **PostgreSQL:** `python3 -B _tools/test_stack.py pg up` starts or reuses one cluster. Then
  `eval "$(python3 -B _tools/test_stack.py pg db create --run <id> [--running] [--owner-pid <pid>])"` sets
  `GCSP_TEST_DATABASE_URL` (and `GCSP_TEST_RUNNING_DATABASE_URL`) for a fresh database per run, and
  `pg db drop --run <id>` removes it. A database belongs to the calling shell unless `--owner-pid` names a longer-lived
  one; `pg gc` drops orphans. Leave the cluster running between runs; `pg down --if-idle` stops it when nothing is held.
- **Focused Java tests:** `python3 -B _tools/test_stack.py java-test --worktree <wt> --run <id> [--running] --
  -Dtest='gcsp.api.<package>.**'` takes the heavy slot, then creates and drops `gcsp_test_dev` (and
  `gcsp_test_running`), fixed names kept for older runs (the profiles now take the name from the URL), and caps Maven at 512m
  and the test JVM at 1g (`--heap` to raise it). Don't cap metaspace: 384m and 1g caps fail.
- **Node:** `python3 -B _tools/test_stack.py node link --app <wt>/apps/gcsp-web` links one install per lockfile in
  place of `npm ci`; `node unlink` before removing the worktree.
- **Builds:** `test_stack.py build api --worktree <wt>` and `build web --worktree <wt>` print `PROOF_API_JAR=` and
  `PROOF_WEB_BROWSER=` for the connected proofs, built once per committed tree and reused (a dirty tree builds in place,
  uncached). Run `build gc` only between runs.
- **One heavy run at a time:** wrap anything that starts Java, a proof, Chrome or a full suite in
  `python3 -B _tools/test_stack.py heavy --label <id> [--ram-gib N] -- <command>`. It waits for the machine-wide slot
  (exit 75 after `--wait-min`, default 30) and reserves RAM in the shared host budget. The child sees
  `AGENT_HEAVY_SLOT`, and a nested `heavy` inside it reuses the slot. The number of slots is the machine's
  (`test_stack.heavy_slots` in `~/.config/agent-scaffolding/machine.json`), not the repo's: there is no `--slots`.
- **Proof JVMs:** the connected proofs take their API heap from `scripts/gcsp/proof-jvm.mjs` (`PROOF_API_HEAP` raises
  it for one run). Don't add per-script `-Xmx` flags.
- **Connected browser checks run once per story**, at the end on the final commit, not on every attempt. Earlier
  iterations use the focused unit and HTTP tests. Runs that need more than about 3 GiB (FUCQ-452's full-size job) go
  overnight or to CI, not into a daytime queue. `heavy` enforces this: outside the machine's night window (00:00–07:30
  here) a request above `daytime_max_gib` (3) exits 75 with "run overnight or in CI". That includes the web e2e runner
  and `browser-ci-batch.py`, which ask for 3.5 GiB. Exit 75 is "not now", never a test result. CI (`CI=true`) is exempt.
  Don't pass `--allow-daytime` to get round it (SCAF-78, decided 26 Nov 2026).

## Concepts and mockups

Gary's direction, 10 November 2026. When asked for a concept, mockup or design option, deliver
visual screens he can quickly refine or approve: static HTML (or images) showing the key states,
side by side where there are alternatives. Keep it fast and rough:

- No working behaviour, animation logic, real data wiring or browser test passes beyond a quick look.
- At most a short note of assumptions and open questions alongside the screens; no full written spec.
- The spec, slicing and Stories follow only after Gary approves a direction.

## Dev branch by default — Gary, 1 December 2026

`gcsp-poc-dev` is this repository's dev branch. All work requested here (code, docs, tooling, kit refreshes) starts from
`origin/gcsp-poc-dev` and lands on it unless the request names another branch. Story and worktree branches still merge into
`gcsp-poc-dev`, and PRs target it. `gcsp-poc` and `main` change only on an explicit instruction from a collaborator.
- Before landing work, read `base_branch` from `origin/gcsp-poc-dev`'s `.claude/scaffolding.json`, not a worktree's stale
  copy. If it names another branch, ask a collaborator before following it.
- Tool targets configured in `scaffolding.json` are not changed by this rule (the product map's `data_branch` and
  publish branch, for example), and `gcsp-poc` is kept. Worktree, test, review and Jira rules still apply.

## Commit and push during sessions

- Commit and push each coherent, validated chunk of work during the session, including documentation changes.
  Break longer tasks into reviewable checkpoints and push each checkpoint as soon as it is ready.
- This is standing authorization to commit and push without waiting for the session to end or for another
  user instruction or confirmation. Push promptly after each commit to the branch's configured remote.
- Stage only changes belonging to the current task, run the relevant checks, and respect branch protection.
  If a check or push fails, preserve the work and report the blocker. Force pushes need explicit authorization.

## GCSP discovery and Jira

For GCSP discovery, story authoring, design, implementation or review, first read `docs/gcsp/README.md`
and the binding purpose and adapter boundaries in `docs/gcsp/demo-brief.md`. The index distinguishes
authorised backlog items from proposals. Capture further discussion in `docs/gcsp/` and agree additional
backlog scope with the collaborator directing the work before discussion-driven Jira changes. This takes precedence
over automatic backlog capture. FUCQ-2 remains discovery context. All scaffolding remains on.

Use bounded feature capabilities for backlog items, including changes that span views and services.
Keep the broad demo hills in the brief; Jira's Epic issue type does not determine item size.

Every GCSP role also reads `docs/gcsp/build-rules.md` for full-build scope and the single shared source
for plausible, revisable assumptions. Apply it to stories, implementation and review, and pass it to every child agent.

## GCSP experience quality

Every GCSP role reads `docs/gcsp/experience-quality.md`. Apply its acceptance and visual-review gates to
every change affecting a screen or user-visible behaviour, including code/backend stories. Follow the
agreed visual reference and `COMPONENTS.md`; extend shared components and tokens to preserve consistency.

Before every GCSP spawn, include the experience-contract path, applicable visual reference and relevant
acceptance criteria in the self-contained brief. Require each child to read them and propagate the same
obligations to its descendants. Story authors use the existing `decided`, `acceptance` and `validate`
sections, including Jira-authored stories; reviewers require the corresponding evidence in the result.

## Technical readiness for pickup

Gary's direction, 5 November 2026: assess story pickup from actual technical blockers in the current code and
contracts. Jira `depends_on` links are context, not automatic admission gates; they may describe functional journey
order. A story may proceed independently against an existing agreed interface while its broader journey is unfinished.
Record the concrete interface/code evidence, independent scope, and any integration validation still outstanding.
Completion still requires the story's acceptance evidence; fixtures do not prove an unavailable live integration.
Keep explicit pauses and date holds, source/access limits, claim ownership, conflicting file ownership, and actual
technical blockers. Retain Jira links unless a collaborator separately requests their amendment. See
`docs/gcsp/technical-readiness-2026-11-05.md` and pass this rule to every story lead and descendant.
