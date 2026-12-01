# Shared GCSP contracts

> **Migration design overlay — 13 November 2026.** The [current architecture decisions](../design/migration-decisions-2026-11-13.md) and [replacement contracts](migration-replacement-contracts-2026-11-13.md) govern the Angular 21 / Java 21 / Quarkus 3.x target. This is the native Node semantic/evidence catalogue, not a requirement to reuse its runtime or storage shapes. Java owns application state, calculations, inference/jobs and explicit scoped PostgreSQL transactions. Angular owns GCSP views. The replacement contract governs v1 routes, HTTP errors, startup-selected providers and real bearer-JWT OIDC. No principal switching or link-only offer authority; employees/Greg use their own login and presenter has controls/inspection only. Greg alone starts/reruns comparisons. Preserve canonical policy/exact identity/pinned quotes/exclusivity/receipts/reconciliation and normal new-app persistence. Legacy operational state may reset at the final switch. Retain native performance acceptance separately; Java evidence cannot close Node Stories. The material below retains its original source, implementation and acceptance evidence; this overlay does not amend a claimed Story's acceptance or prove replacement delivery.

**Contract version: 1.0.0 · 4 November 2026 · FUCQ-80.** This is the implementation baseline for the [foundation stories](fucq-79-stories.md), not evidence that their services exist. It records the agreed [HLD invariants](../design/gcsp-high-level-design.md#transaction-and-event-invariants), [review decisions Q2–Q19](../design/hld-review-gc.md) and [build rules](build-rules.md). BMW operational APIs, policy and live access remain separate gates.

The current FUCQ-81 and FUCQ-82 acceptance descriptions were checked on 4 November 2026. The repository tables and seed categories below cover their lists. `confirmed` describes an approved employee input; `verified` describes the provenance of a rule or fact. Neither means a synthetic record belongs to a real employee or order.

## Common envelope and compatibility

Additive FUCQ-104 storage extension, 6 November 2026: [Greg order requests and production acknowledgements](greg-orders-contract.md) records `future_order_requests` and immutable `confirmed_supply`, introduced by migration `0004_greg_supply.sql`. Existing `stock` plus confirmed F92 release receipts remains the released fact. The two new tables enter the native foundation snapshot automatically and require 0004 at startup; native PostgreSQL evidence remains with Gary. No original table, port or state meaning changes.

Identifiers are opaque strings; row versions are monotonically increasing positive integers. Times are UTC ISO-8601 instants from `DemoClock`, and durations have named units. Every command receives server-owned `Context = { environmentId, runId, principalId, roles, employeeId?, schemeId?, companyId?, gradeId?, entitlementSlotId? }`, a caller-stable `commandId` and the expected row versions it changes. Employee/role/run fields supplied by the browser cannot replace this context.

All four ports return a discriminated result using `status` as the outcome field (for example `{ status: 'ok', value, contractVersion: '1.0.0' }`). Methods below are asynchronous unless stated otherwise; no adapter turns a failure into an empty result or a success.

| Outcome | Required content and meaning |
|---|---|
| `ok` | `value`, `contractVersion`; reads/writes include relevant `version`, policy reads include `policyVersion`. Successful command replay returns its original value and versions. |
| `unavailable` | `reason`, `retryable`; the source could not answer. It proves neither absence nor success. |
| `conflict` | `reason`, safe current-state summary; a car/slot is occupied or an incompatible transition already occurred. |
| `stale-version` | `expectedVersion`, `currentVersion`, affected resource; refresh/review before a new command. |
| `pending` | `operationId`, `operationType`, `lastKnownState`, `reconcileAfter?`; an external effect may have happened. Keep ownership blocked until authoritative reconciliation. |
| `invalid` | typed `code`, field/reason list; includes unknown policy key/scheme/grade, malformed input and unsupported operation. No fallback default. |
| `not-found` | resource type; a successful authorised lookup found no record. |
| `forbidden` / `stale-run` | refusal reason; no resource details from another employee/run. A reset never redirects an old command to the new run. |

Identity additionally distinguishes `missing-session`, `unknown-session`, `expired-session` and `unknown-principal`. `pending`, `conflict` and `stale-version` apply only where a method can encounter them; pure file-policy reads do not manufacture pending operations. Transport/HTTP mappings belong to the route stories and retain these semantic codes.

The method names, envelope spelling and storage names are explicit design assumptions `contract.portVocabulary.v1` and `contract.storageVocabulary.v1`: the HLD specifies responsibilities, not JavaScript names or SQL names. Keep them stable across providers. Extend this document additively in the implementing story, record its key and owner in the change log, and retain existing readers and methods. Removing/renaming a field or changing its meaning requires a new major contract and an agreed migration, outside an incidental story edit.

## Brief schema v1

`Brief.schemaVersion = 1`. The persisted approved brief is immutable per `(runId, employeeId, briefVersion)`; `version` is the conditional-write revision of its owning record. Drafts and inferred suggestions never silently replace an approved brief.

| Field | Shape | Authority / use |
|---|---|---|
| `runId`, `employeeId`, `entitlementSlotId`, `renewalId` | IDs | Server-owned context and supplied contract/renewal, not editable identity. |
| `briefVersion`, `schemaVersion`, `previousBriefVersion?` | integers | Approved history; retain the version used by each evaluation/offer. |
| `status` | `draft` or `confirmed` | Only a confirmed brief with current permission can drive a new buddy hold. |
| `preferences` | map of registered preference key → `{ value, importance, valueState, importanceState, source, confirmedAt? }` | Slider position and separate importance weight. `valueState` and `importanceState` are each `draft`, `inferred` or `confirmed`; `source` names employee input or an explained suggestion. |
| `essentials` | map of registered requirement key → `{ operator, value, unit, state, source, confirmedAt? }` | `state` is `draft`, `inferred`, `confirmed` or `needs-confirmation`. Unknown or unresolved decision-critical requirements fail the gate; preference scores cannot override them. |
| `currentCarFeedback` | `{ preserve: [key], change: [key], state, source }` | Separate from must-haves and after-use satisfaction; broad comfort/space wishes do not invent numeric essentials. |
| `buddy` | `{ enabled, paused, permissionVersion, confirmedBy?, confirmedAt?, pausedAt? }` | Explicit search/hold consent is confirmed by the employee. Off and paused both prevent new searches/holds. Existing offers keep their real state; toggling permission does not silently release or accept them. |
| `policyVersion`, `confirmedBy`, `confirmedAt` | version and provenance | Policy used to validate this version and employee confirmation. Synthetic supplied facts retain their source/date. |
| `postDeclineChange?` | `{ decisionId, offerId, fromBriefVersion, path, before, after, confirmedBy, confirmedAt }` | Audit of exactly one confirmed preference/essential change after a decline (Q16). |

Preference keys are extensible registered dimensions such as comfort and sportiness; coexistence is allowed. Numeric slider values and importance are each integers 0–100; zero importance means indifference, not an essential failure. This scale is assumption `brief.slider.scale`, served by the policy keys below, not a BMW fact. A categorical preference such as body style uses its registered enum plus a separate numeric importance. Registry entries declare their type, range/enum and unit; consumers reject unknown keys instead of guessing their meaning. The exact first dimension set is owned by FUCQ-91/94 and the existing employee-control contracts, not added by this document.

FUCQ-91's single-change operation takes `{ decisionId, expectedBriefVersion, change: { path, value }, commandId }`. It permits one registered preference value or one essential, validates the choice, preserves all other essentials and importance weights, creates a new confirmed brief version and records the change above. `path` cannot target identity, permission or multiple fields. An inferred follow-up stays draft until confirmed. Repeating the command returns the same version; a changed payload under the same ID is `conflict`. A decline reason, a preference change and satisfaction are separate records. Do not reoffer the unchanged declined car; a relevant confirmed change makes it eligible for re-evaluation, not automatically suitable or allocated.

### Shared local feedback action v1 · FUCQ-30

`blocks/vehicle-matcher/feedback-actions.js` is the canonical JSON action/reducer contract. An action contains `schemaVersion: 1`, unique local `id`, `type`, typed `target`, human-readable `reason`, `{ kind, id }` scope and `expectedVersion`. The scope kind is `browse` or `employee-draft`. Types are exact `exclude-candidate`, current `exclude-group`, retail `filter`, employee `confirm-change`, local `undo` and `reset`. The [complete target/operator contract](feedback-actions.md) distinguishes purchase price, odometer and annual use. No action stores a JavaScript predicate.

`reduceFeedback` returns a new state and explicit `nextVersion`, or rejects a stale version/scope without partial state. `applyConfirmedFeedbackChange` requires `{ actor: employee, confirmed: true, at }`, targets one existing preference value/importance or complete confirmed essential, preserves every other field, and rejects semantic no-ops. `BriefService.changeAfterDecline` consumes this helper inside its existing transaction and keeps its public command, audit, consent and idempotency contract. The server supplies the employee confirmation/time; this binding does not make an inferred proposal authoritative.

`server/scenarios/employee/feedback.js` exports `createEmployeeFeedbackDraft` and pure `reduceEmployeeDraft`. It recomputes from FUCQ-29's complete authorised `decisions`, original brief version and PolicyService-owned configuration, retaining authoritative provider gates. A capped recommendation list cannot stand in for the complete input. Unknown requirements, no-match and unavailable data remain separate results. Local undo recomputes remaining intent against the immutable base; it never changes a durable offer, hold, decision or account record. FUCQ-107 adds its future persistence and second-offer flow through this action rather than copying its change semantics.

### Implemented BriefService binding · FUCQ-91, 5 November 2026

`server/gcsp/brief/index.js` exports `BriefService` and `createBriefService({ repository, policy, clock, identity })`.
`readCurrent(context)`, `readDraft(context)` and `readHistory(context)` require a trusted employee context;
history returns `{ versions }`, current returns `{ brief, activity }`, and absent approved/draft state is `not-found`.
`saveDraft(context, { commandId, expectedBriefVersion, expectedDraftVersion, brief })` saves an append-only
snapshot in `event_receipts` under `consumerId = brief:draft:<employeeId>`, with integer draft version as event ID.
It never inserts or changes an approved `briefs` row. Draft `baseBriefVersion` must still match on confirmation.
This uses the existing transactional repository contract; no SQL migration or parallel draft store is needed.

`confirm(context, { commandId, expectedBriefVersion, expectedDraftVersion, consent?: { search, hold } })`
appends an immutable approved version. Both consent choices are booleans when supplied; omission records both false.
`buddy.searchConsent` enables new searches; `buddy.holdConsent` additionally permits new holds;
`buddy.enabled` projects search consent, and `buddy.paused` prevents both. Resume preserves the saved consent choices.
Inferred values must first be reviewed in a separate draft. Employee confirmation stamps draft values with the
server principal and DemoClock time; unresolved essentials keep `value: null, state: needs-confirmation`.
`knownFacts` is prefilled in the saved draft and is an additive approved brief field populated exclusively from the scoped repository employee record,
with source, sourceVersion, observedAt and `supplied-demo-fact` label. Browser input cannot supply it.

`pause`/`resume` take `{ commandId, expectedBriefVersion }` and append a version. Responses include
`activity = { canSearch, canHold, existingOffersUnaffected: true, existingOffers: [{ offerId, state, briefVersion }] }`.
Only the employee's scoped offers are read; no hold, offer or stock state is changed.
`changeAfterDecline` implements the single-change command above, with a registered path
`preferences.<key>.value` or `essentials.<key>`; an essential value is its complete confirmed requirement object.
The stored decline must belong to this employee and reference an approved historical brief in `versions.brief`.
Unchanged business values are rejected without consuming the decline's change: source/timestamps are excluded from comparison, and `includes` equipment lists compare as sets while stored audit values retain their supplied order.
Each decline can be answered once; a pause/resume does not consume that change. The expected version is the current
brief being changed; all other preferences, weights, essentials and permission remain unchanged.

Confirm/change/pause/resume atomically append a durable `event_receipts` row with `consumerId = brief:changes`,
`eventId = brief:<employeeId>:<briefVersion>`, `eventType = brief-changed`, input brief/policy versions and
an outcome carrying the event's operation, identity, versions and DemoClock instant. Allocation reads these receipts;
this service implements no allocation or hold engine. Commands are namespaced per employee and replay their original
outcome. Changed input under a command ID conflicts; mismatched expected versions return `stale-version` with
`action: refresh` and safe current/expected versions.

The central assumed `brief.lifecycle.v1` registry defines charging readiness (`home`, `work`, `either`, `not-ready`)
and Q16's one-change invariant. `essentials.charging` uses `equals`, null unit and an explicit unresolved null.
`evaluateCandidate(context, { candidate, employeeFacts })` reads current approved permission and delegates
driver, eligibility, points, availability and essential gates to FUCQ-29's employee recommendation service, using
the approved charging input. The existing `eligibility.homeCharging.requiredForPlugIn` remains the labelled
demo assumption controlling the plug-in gate. No contribution question is introduced. The shared validator now
accepts a null essential only in `needs-confirmation`, preserving its fail-closed gate result.

Backend presentation fixtures are `server/test/fixtures/gcsp-brief-outcomes.json`. Future brief/activity screens
must show unknown requirements, explicit independent consent, refresh conflicts, provenance and assumption labels;
they follow the supplied GCSP shell/palette and Used Cars body direction in the experience contract and COMPONENTS.md.
Draft/current/confirmation/state-change responses include `validation = { policyVersion, unknownEssentials, assumptions }`,
with the actual PolicyService provenance and assumed/verified labels for charging, lifecycle and slider keys.

`buildServer({ gcspIdentity, gcspClock, gcspBrief })` registers `createBriefRoutes(gcspBrief)` behind the existing
identity/origin/shared-access gate. `gcspBrief` is the injected service instance; missing configuration returns 503.
`GET /api/gcsp/brief`, `/brief/draft` and `/brief/history` read employee-scoped state. `POST /brief/draft`,
`/brief/confirm`, `/brief/pause`, `/brief/resume` and `/brief/change-after-decline` use the commands above.
Only these routes opt into discarding top-level browser identity/run claims before handling the command;
all context still comes from the authenticated server session. Protected claims nested in brief content are invalid.
Other GCSP routes retain their existing strict rejection. A different employee sees only their own brief/history;
forged service contexts are refused and sessions from a reset run return `stale-run`. Stale version conflicts map to HTTP 409.

### Activity HTTP binding · FUCQ-95, 5 November 2026

`createActivityRoutes(service)` in `server/gcsp/brief/activity-http.js` registers employee-only `GET /api/gcsp/activity`.
`buildServer({ gcspIdentity, gcspActivity, gcspAllowedOrigins })` injects the existing activity service instance; the route calls
`gcspActivity.readActivity(context)` with the shared boundary's trusted current employee/run context. It accepts no query selectors
and retains strict rejection of browser identity/run claims. Shared access, exact-origin, session/role/current-run and `no-store`
guards and outcome/status mapping remain unchanged. Missing/nonfunctional service composition returns unavailable/503, with no
fallback provider. Pause/resume remain the existing BriefService POST endpoints; subsequent GETs read their persisted state.
The reader projects confirmed brief permission, valid existing change receipts and whitelisted stored offers with safe offer references.
No activity command, check producer, storage schema or screen is introduced by this HTTP binding.

Search and source evidence (FUCQ-95, 7 November 2026): the reader also projects completed `buddy-allocation` receipts, the latest `tick_runs`
row and the newest offer. `lastSuccessfulCheck` is null or `{ checkedAt, clockVersion?, carsChecked, suitableCars, exclusions, outcome }` (`offer-held`
or `no-match`) from the latest receipt, not after the demo clock, whose evaluations include the employee; it carries no scores or other
employee data. `exclusions` (FUCQ-219) is `[]` unless `suitableCars` is 0, then the top two `[{ essential, requirement: { operator?, value?, unit? }, cars }]`
counted from this employee's own `essential-unmet` blockers (most cars first, then field name). `searchEvidence` is `{ status: 'recorded', checks }` or `{ status: 'not-recorded', reason: 'no-search-check-yet' }`.
`sourceStatus` is `not-checked`, `ok`, `delayed` (a pending or running tick), `unavailable` (an interrupted tick or a failed
`release-pull`/`buddy-allocation` outcome) or `evidence-unavailable` (the tick cannot be read). `currentOffer` is null or the offer with
the latest `createdAt`, plus `href` `/gcsp/offer?offerId=<id>&runId=<id>`; offers also carry `createdAt`. `state` is `no-brief`, `paused`,
`offer`, `offer-closed` (accepted, rejected, declined or expired), `searching` or `never-searched`.

### Brief editor context and unsaved preview · FUCQ-94

`createBriefEditorService({ brief, account, provider, policy, clock, identity })` composes the existing BriefService,
`ManualContextService.readAccount`, recommendation provider, PolicyService, DemoClock and identity guard. It exposes
`readEditor(context)` and `previewDraft(context, input)` without a repository write, allocation, hold or mail port.
`buildServer({ gcspBrief, gcspBriefEditor, gcspIdentity, gcspClock, gcspAllowedOrigins })` passes the editor instance
as the optional second `createBriefRoutes` argument. Missing editor composition is unavailable; no provider fallback exists.

`GET /api/gcsp/brief/editor` returns `ok.value = { context, initial, versions, provenance }`.
`context` supplies the canonical control `preferences`, typed `essentials`, `slider`, sourced `knownFacts`, explicit
read-only fact `permissions`, `practicalQuestions`, unconfirmed label and assumption provenance. It contains no scoring
tuning. `initial = { brief, briefVersion, draftVersion, consent: { search, hold } }` is directly consumable by the
DOM-free controller. Matching persisted drafts take precedence; otherwise a current approved brief is projected to
editable fields, or a new employee receives the labelled unconfirmed policy defaults. A retained draft consumed by
confirmation can project the semantically equal approved content while retaining its actual draft version. A different
stale draft requires refresh/review. Missing approved/draft versions are zero, while provenance uses null for an absent
approved base. Known account/current-contract/driver/provider facts retain their source/version and cannot be written
through the brief. Consent is read independently from the approved brief and never inferred from opening or previewing.

The single canonical `brief.editor.v1` assumption owns preference labels, initial positions/importance, the unconfirmed
label and practical question mappings. Existing recommendation definitions, slider bounds and lifecycle charging enum
remain authoritative. Its initial control values are draft inputs, not approved instructions. Explicit no uses the
registered zero numeric minimum, empty equipment `includes` list, or charging `not-ready`; unknown remains null with
`needs-confirmation`. Empty `includes` means no requested equipment and adds no employee equipment gate, while separate
provider requirements remain in force. Charging yes exposes the canonical supported home/work/either choice.

`POST /api/gcsp/brief/preview` accepts only `{ kind: 'unsaved-draft', baseBriefVersion, draftVersion, brief }`, with the
FUCQ-91 editable brief fields and current saved versions. It rejects browser facts, identity/context, money and other
authority. These new routes use strict authority rejection, unlike the explicitly ignoring FUCQ-91 routes above.
Both use the existing employee/current-run/Origin/shared-access/no-store boundary. Stale saved versions return the
typed refresh outcome and never overwrite edits. The service checks role and saved versions again after evaluation.

The trusted in-process `EmployeeRecommendationService.previewUnsaved(context, { brief, baseBriefVersion, baseDraftVersion })`
shares the real complete-candidate evaluator. It does not enter the public approved recommendation route or invent a
positive approved brief version. Successful top-level and candidate `preview = { kind: 'unsaved-draft', approved: false,
baseBriefVersion, baseDraftVersion }` labels accompany actual base/null brief provenance. Employee draft intent is
evaluated transiently; untouched policy-source preference entries remain unconfirmed and original input states are retained as evidence.
The existing shared preference source can provisionally carry a displayed default axis after the other axis is edited;
this calculation does not assert independent-axis review or durable confirmation.
Only the employee charging answer overlays its corresponding source fact with explicit preview provenance. Provider
essential, driver, eligibility, allowance, required-by, availability and complete-stock gates retain their authority.
Outcome states, exact candidate decisions, reasons/trade-offs and all source/policy/clock versions follow FUCQ-29.
The approved public recommendation route still requires a positive version and excludes browser charging essentials.

### Account preferences · FUCQ-368

The single assumed policy key `brief.accountPreferences.v1` (`schemaVersion: 1`) owns the six compact Account categories
in `order` (Body, Fuel, Sportiness, Comfort, Economy, Size), each category's label, question and options or three stops
(`value`, `label`), the `openDefault` stop (A bit of both, 50), `minimumCategories` (3) and the importance levels
`{ medium: 50, high: 100, highFrom: 75 }` on the shared 0-100 scale. `readEditor` and `savePreferences` validate it against the
recommendation registry (options are registered enum values in registry order; stops lie inside the slider bounds and include
`openDefault`; medium is above the minimum and below `highFrom`) and return `unavailable` when it is missing or malformed.
Clients carry no category, stop or weight constants of their own.

Body and Fuel are `multiple: true` in `employee.recommendation.v1`. Brief validation accepts a registered scalar (legacy) or a
non-empty list of unique registered values in registry order; other enums stay scalar. Compatible read: a scalar `x` reads as `[x]`,
and brief intent comparisons treat `x` and `[x]` as one choice. New Account saves write lists. Scoring passes every chosen value
to the retail engine; Greg demand counts a brief once under each chosen value.

A category is considered when the brief has an entry, its importance is above the slider minimum and its `source` is `employee`
or its `valueState` is `confirmed`. Policy-sourced unconfirmed defaults are never considered, and an absent entry is unset and
unimportant (no invisible midpoint).

**Subset correction, 11 November 2026:** an untouched practical placeholder is exactly
`{ value: null, state: 'needs-confirmation', source: 'policy:brief.editor.v1', ... }`.
Brief-owned placeholders are optional and add no suitability gate; this applies to retained briefs as well as new saves.
An untouched charging placeholder retains the adapter's charging fact, including unavailable/unknown outcomes; it never
asserts readiness. Explicit employee answers, explicit employee unknowns, genuinely absent charging answers and independent
provider requirements retain their existing gates. Preview, allocation, hold, acceptance and demand/planning consumers use
the same distinction. Stored history and existing quote snapshots are not rewritten.

Untouched policy preference defaults remain draft during engagement and contribute no score or unknown-preference evidence.
A selected slider at 50 remains a real preference with the canonical medium importance (50); an unset category contributes
no preference weight. No additional control or explanatory product copy is introduced.

`GET /api/gcsp/brief/editor` adds `context.preferences[key].multiple`, `context.accountPreferences` (`policyVersion`, `order`,
`minimumCategories`, `importance: { medium, high }`, `categories`) and `initial.accountPreferences = { considered, categories }`. Each
category is `{ state: 'unset' }` or `{ state: 'considered', value, importance: 'medium' | 'high', exact }`. A multi value is always a
list; a stored slider value that is not a stop reads as the nearest stop (ties to the middle) with `exact: false`. Importance is
`high` from `highFrom`. A new employee still receives the old editor fallback in `initial.brief`, with all six categories unset here.

`POST /api/gcsp/brief/preferences` (strict editor route) takes exactly `{ commandId, expectedBriefVersion, expectedDraftVersion,
changes }`. Each change is `null` (remove value and importance) or `{ value?, importance? }` with `importance` `'medium'` or
`'high'`. Numeric weights, unknown categories or options, invalid stops, empty lists, identity or authority fields and an
importance with no existing entry are `invalid`. A value-only patch to a new category gets medium. The base is the matching draft,
else the approved brief, else a new employee base with unconfirmed essentials and no preferences; other preferences, essentials and
`currentCarFeedback` are kept exactly. It persists through `BriefService.saveDraft`, whose transaction owns versions and `commandId`
idempotency, so `stale-version`, `conflict`, `forbidden`, `stale-run` and `unavailable` pass through; an accepted offer returns
`conflict` with `reason: 'brief-read-only'`. Success is `{ briefVersion, draftVersion, accountPreferences }`. Autosave writes drafts
only: it never confirms, changes consent or `buddy`, or creates a search, hold or offer. Engagement remains the separate
confirm and consent operation (FUCQ-370).

Client semantics (`blocks/gcsp/brief/account-preferences-controller.js`, DOM-free): each intent updates the view at once and queues a sparse patch. One request is in flight; later intents merge into one pending patch (last write per category wins, `null` overrides, a value after a removal restarts at medium) and go out with the versions the previous success returned. A success adopts the server's categories only for categories with no newer pending edit. `saved` is shown only when everything sent is confirmed. A network or `unavailable` failure keeps the edits and `retry()` resends the same `commandId` while the merged changes are unchanged, else a new one. `stale-version` and `conflict` keep the edits until the explicit `reload()`; `access-required`, a restarted run and `brief-read-only` disable editing; `invalid` restores the last confirmed state. The controller never calls draft-confirm, consent or Buddy routes.

### Current-car rating · FUCQ-367

The rating rides the FUCQ-368 autosave (`POST /api/gcsp/brief/preferences`), so one versioned draft stream owns both writes. The
request adds an optional `currentCarRating: { contractId, value }`, exactly those two keys, `value` an integer 1-5 or `null` to clear.
`changes` may then be `{}`; without a rating it still needs one category. Extra keys (`source`, `ratedAt`, identity or authority
fields), wrong types and out-of-range values are `invalid` (`invalid-preferences`, field `currentCarRating`).

The binding is the server's own `account.currentContract.contractId`. No current car gives `conflict` `no-current-car`; a different
`contractId` gives `conflict` `current-car-changed` with `current: { contractId }`. Nothing is written in either case. A write stores
the optional brief field `currentCarRating: { value, contractId, source: 'employee', ratedAt }` (a sibling of `currentCarFeedback`,
never preserve/change), with `ratedAt` from the run clock. A request without a rating keeps the base's rating exactly, and a rating
write changes no preference, essential, feedback, consent, `buddy`, pause or offer. A legacy brief with no field stays valid, and
the editor's semantic digest gains `rating: { value, contractId }` only when the field exists, so legacy digests are unchanged.

Success adds `currentCarRating` to `{ briefVersion, draftVersion, accountPreferences }`, and `GET /editor` adds
`initial.currentCarRating`: `{ value, contractId }` when the saved draft (else approved brief) names the current car,
`{ value: null, contractId: <current> }` when the stored rating names another contract or none exists, and `null` with no current
car. A replacement car therefore never inherits a rating; the earlier value stays in history only. Confirming keeps the field in
the approved brief. Scoring, previews and the learning-record export ignore it (AP-06 owns any recommendation effect).

### Same again and Buddy understanding · FUCQ-369

Same again is explicit next-car intent, persisted as the optional brief field `sameAgain: { on, contractId, source: 'employee', setAt }`
(exact keys, a sibling of `currentCarRating`). It rides the same autosave: the request adds an optional `sameAgain: { contractId, on }`
(boolean `on`; extra keys or wrong types are `invalid`, field `sameAgain`), and `changes` may be `{}` when it is present. No current
car gives `conflict` `no-current-car`, a current contract without a model gives `current-car-unidentified`, and a different contract
gives `current-car-changed`; nothing is written. While it is on, a category change without `on: false` in the same patch is `invalid`
(field `changes`, "Turn off Same again to change your categories."). Turning it on or off never touches `preferences`, consent,
`buddy`, pause or the rating. It is intent only: scoring, previews and ranking ignore it (FUCQ-371 owns its meaning), and it never
engages Buddy or grants search or hold authority (FUCQ-370).

Readback adds a top-level `sameAgain` view beside `currentCarRating`: `{ available: true, on, contractId }`, or
`{ available: false, on: false, contractId: null, reason }` with `no-current-car` or `current-car-unidentified`. A record for another
contract reads as off, so a replacement car starts off. `accountPreferences` gains `sameAgain: boolean` and
`understanding: { kind: 'input-completeness', value, maximum, basis: 'same-again' | 'categories', considered, policyKey, policyVersion }`.

Understanding is input completeness, not confidence or probability: how much the employee has told Buddy. Its mapping lives once in
the policy entry `brief.accountPreferences.v1` (`understanding: { kind, maximum: 11, byConsidered: [1, 3, 4, 6, 7, 9, 10], sameAgain: 11 }`,
status `assumed`, illustrative). `value` is `sameAgain` while Same again is on for the current car, else `byConsidered[considered]`.
Importance, ratings and policy-default or unopened categories never change it. `GET /editor` carries the mapping in
`context.accountPreferences.understanding` with `policyKey`, and every readback carries `policyKey` and `policyVersion` as provenance.

### Buddy engagement · FUCQ-370

Engaged means, on the latest confirmed brief, `buddy.searchConsent === true && buddy.holdConsent === true && buddy.paused === false`;
everything else (including no confirmed brief) is disengaged. Neither action places an order, creates a hold or offer, or touches an
existing offer (activity keeps `existingOffersUnaffected`). Grants and the minimum-loss rule come from the assumed policy entry
`brief.engagement.v1` (`{ schemaVersion: 1, grants: { search: true, hold: true }, onMinimumLoss: 'disengage' }`); a missing or malformed
entry makes engage and engaged autosave `unavailable`. The minimum and the counting stay in `brief.accountPreferences.v1`
(`accountState().considered`, `sameAgainView().on`), so there is one counter.

`initial.buddy` on `GET /editor`, and `buddy` on every engagement response: `{ state: 'engaged' | 'disengaged', reason: null | 'paused' | 'minimum-lost',
permissionVersion: integer | null, minimumCategories, considered, remaining, sameAgain, canEngage }`. `remaining` is 0 while Same again is on,
else `max(0, minimum - considered)`; `canEngage` is `state === 'disengaged' && remaining === 0`. `reason` is `minimum-lost` only while the
latest version records `buddy.disengagedReason: 'minimum-lost'`.

`POST /api/gcsp/brief/engage` and `/disengage` (employee, strict editor routes) take exactly `{ commandId, expectedBriefVersion, expectedDraftVersion }`
and return `ok({ briefVersion, draftVersion, buddy })` built from a re-read after the write. Under the minimum with Same again off, engage is
`invalid` `code: 'engagement-minimum'` with `remaining`, `considered`, `minimumCategories` and one `categories` reason; nothing is written.
`conflict` reasons: `already-engaged`, `already-disengaged` (both with `buddy`), `brief-read-only` (an accepted offer), and
`idempotency-input-changed` for a reused commandId with another body; the same commandId and body replays the first outcome. `stale-version`,
`stale-run`, `forbidden`, `access-required` and `unavailable` pass through. `BriefService.engage/disengage/saveDraft` take an internal
options argument carrying the editor's gate; it never comes from HTTP, and `engage` without it is `invalid`.

One repository transaction per transition, each recording a `brief:changes` event: engage (operation `engaged`) confirms a pending draft's
content (else copies the current brief) and sets `buddy { enabled, searchConsent, holdConsent, paused: false, permissionVersion: version + 1,
engagedBy, engagedAt, confirmedBy, confirmedAt }`; disengage (`disengaged`) keeps the content and sets both consents false with
`permissionVersion: version + 1`. While consent is held (paused or not), `POST /preferences` also inserts a confirmed version in the same
transaction as the draft receipt: operation `preferences-updated` with `buddy` and `permissionVersion` unchanged, or, when the edit drops
below the minimum, `disengaged` with `disengagedReason: 'minimum-lost'` and `buddyTransition: 'minimum-lost'` in the response (`null`
otherwise; `briefVersion` is then the new confirmed version). Autosave without held consent stays draft-only and never grants consent or resumes
a pause. Pause on a brief without search consent is `conflict` `not-engaged`. Activity projects `engaged`, `disengaged` and `preferences-updated`
as state changes; buddy-hold, remote and allocation keep reading `searchConsent`, `holdConsent`, `paused` and `permissionVersion`.
The legacy `POST /confirm` with consent is unchanged.

## LearningRecord schema v1 · FUCQ-113 bounded observed slice

`server/gcsp/predict/records/index.js` exports `validateLearningRecord(record)` and
`createObservedLearningRecordService({ repository, identity, clock })`. The validator returns the common
`ok` envelope with a detached validated record, or `invalid` with `code: invalid-learning-record` and typed
field reasons. It rejects undeclared fields recursively, including source blobs, free-text reason fields and
fit-score/satisfaction substitutions. This is an additive in-process contract; no route, table, runtime
dependency or training loader is introduced. It is **not** a completed synthetic-generation or manifest contract.

Every `LearningRecord` has exactly these fields:

| Field | Shape and authority |
|---|---|
| `schemaVersion`, `recordId`, `runId` | `1`, opaque deterministic record reference and current run. Record references distinguish offers, unoffered quotes and unmatched current briefs. |
| `subject` | `{ employeeRef, entitlementSlotRef, renewalRef }`; references are run-scoped digests, absent slot/renewal references are null. No name, principal, contact or raw source record. |
| `target` | `{ offerRef, holdRef, quoteRef, orderRef, configurationId }`; absent references are null; immutable configuration identity is known only from the saved quote, otherwise explicitly unknown. This target is not the historical full choice set. |
| `renewal` | `{ cohort, period }`; cohort is a known identifier or unknown, period is known `{ from, until }` UTC instants or unknown. Current calendar time and an opaque renewal reference do not establish a cohort or period. |
| `entitlement` | `{ schemeId, gradeId, allowanceBand }`, each known typed category or unknown. Historical scheme/grade require the dated saved quote's allowance context. Present employee context is never promoted into historical evidence; no recorded band means unknown. |
| `brief` | `{ briefVersion, policyVersion, confirmedAt, preferences, essentials }`, from the immutable confirmed saved version associated with this offer/quote/decision, never a current substitute. Preferences retain only `{ value, importance, valueState, importanceState }`; essentials retain only `{ value, operator, unit, state }`. |
| `choiceSet` | Known array of `{ configurationId, eligible, available, exposure, terms }`, optionally with opaque `orderRef` for an exact car, or unknown. Multiple alternatives may share a configuration; their exact-car references distinguish supply/exposure. Both old and extended shapes remain closed. Eligibility/availability are boolean or null; exposure is known `{ from, until, seconds }` with matching elapsed duration, or unknown. Empty known set means explicitly captured no alternatives, never missing capture. The observed port currently emits unknown because no authoritative historical full-set/exposure capture is bound. |
| `terms` | Known `{ quoteRef, configurationId, monthlyPoints, allowance, unit: points/month, quotedAt, validUntil, policyVersion }`, or unknown. Both numeric points quantities and actual dated quote evidence are required; no recalculation from current policy or current stock. Terms on each alternative use the same shape. |
| `outcomes` | Independent `offered`, `selection`, `acceptance`, `decline`, `expiry`, `wait`, `satisfaction` fields described below. Fit scores and current-car feedback never supply an outcome or satisfaction. |
| `timestamps` | `{ projectedAt, clockVersion }` from `DemoClock.now(context)`; confirmed brief time and quoted time retain their captured DemoClock instants. Missing event times stay null; repository storage `createdAt`/`updatedAt` are not assumed to be business clock events. |
| `provenance` | Exactly `{ kind: observed }` or `{ kind: synthetic, generatorVersion, seed }`. Observed means a projection of saved run rows, including explicitly fictional demonstration runs; it does not assert real BMW employee history. Generator version/seed are permitted only for synthetic records. |

Unknown evidence is exactly `{ status: unknown, reason }`, with a typed reason `not-captured`, `missing-quote`,
`missing-context` or `not-applicable`. Known evidence is exactly `{ status: known, value }`. Required unknown
fields are retained rather than omitted. Current schema v1 preserves the existing brief-contract slider scale
and initial preference keys (`body`, `fuel`, `sportiness`, `comfort`, `economy`, `size`), plus the registered
`seats`, `boot`, `equipment`, `body`, `fuel`, `frontIsofix`, `rearIsofix`, `modelLine`, `charging` essentials.
Unknown keys and source/confirmation actor metadata are excluded from the observed projection; no arbitrary
preference object or nested free text is copied. A malformed value in a retained field makes the read unavailable.

Each outcome carries `{ state, at }`; `at` is a captured UTC instant or null. Allowed states are `offered`/`unknown`,
`selected`/`pending`/`unknown`, `accepted`/`pending`/`unknown`, `expired`/`unknown`, and
`satisfied`/`dissatisfied`/`unknown` respectively. Decline adds `reasonType`, with `declined`/`unknown` state;
observed declines record the reviewed `offer.declineReasons.v1` code at the run's policy version, any other code
becomes `unclassified`, and a missing or invalid registry makes the observed read unavailable; synthetic declines use
`just-not-this-one`. Reason prose never survives.
Wait adds `reasonType`, with `waited`/`unknown` state and `no-acceptable-choice` only for an actual recorded wait.
Unknown decline/wait reason and event time are null. Accepted and selected are independent: selecting does not
imply acceptance, accepting does not imply completed allocation, and a pending accept is neither. Decline,
confirmed acceptance/selection and explicit offer expiry cannot contradict one another. Passing `expiresAt`
is not a recorded expiry or decline. Satisfaction remains unknown in this observed binding because no dedicated
later observation is bound. Absence of offers does not establish waiting or no acceptable choice.
A recorded `waited` result cannot coexist with offered, selected, accepted, declined or expired evidence in the
same outcome observation. The canonical offer state `rejected` projects to `declined`; the historical compatibility
alias `declined` remains accepted. A rejected offer without a typed decision reason becomes `unclassified`.

The observed reader retains only the following explicit business-clock event fields when present on its public
read inputs. Missing/null fields stay null; it never substitutes `createdAt`/`updatedAt` or a quote's creation time.
These optional read bindings do not assert that the current repository schema or producers persist them yet;
regressions use labelled public-port overlays until actual producer capture is integrated.

| Learning outcome | Explicit source timestamp binding |
|---|---|
| `offered.at` | `offers.offeredAt`. |
| `acceptance.at` | `offers.acceptedAt` and `decisions.decidedAt` for a corresponding completed `accept` decision. |
| `selection.at` | `offers.selectedAt`, `holds.selectedAt`, and `decisions.decidedAt` for a corresponding completed `select`/`selected` decision. |
| `decline.at` | `offers.rejectedAt`/`offers.declinedAt`, and `decisions.decidedAt` for a corresponding completed `decline` decision. |
| `expiry.at` | `offers.expiredAt` with an explicit expired state. An expiry deadline remains different evidence. |
| Pending acceptance/selection | `offers.pendingAt`/`holds.pendingAt` while currently pending, or `decisions.decidedAt` for a corresponding pending accept. Canonical `decision-pending` and compatibility `selection-pending` offer states remain uncertainty. A past pending start retained on a completed source does not replace its completed event time. |

Completed decisions have no failure/pending envelope; pending decision timestamps cannot label confirmed success.
Explicit source fields must be valid UTC instants at or before the projection clock. Conflicting supplied times for
the same outcome, timestamps without their corresponding outcome and business events before a supplied offer time
fail safely as unavailable. The validator also rejects future outcome times, confirmed brief times and quoted times
(including alternative quotes). Quote validity may extend beyond the projection time. No ordering between acceptance
and selection is inferred or imposed.

`readRecords(context)` requires server-owned `identity.requireRole(context, greg)`, repository public `query`
and `clock.now`. It returns `ok.value = { runId, asOf, projectionVersion, records }`. It reads all saved briefs,
employees, entitlement slots, offers, holds, decisions, quotes and stock in the current run, then fences a second
complete read, DemoClock read and role check before publishing. Stock is consulted only to corroborate an allocated
hold; it never reconstructs earlier eligible/available alternatives, terms or exposure. Concurrent changes return
`conflict` with refresh guidance. Source failures, malformed/mixed-run inputs, missing confirmed versions and
inconsistent owner/order/brief references fail safely as unavailable (or propagate the source's typed refusal).
Missing dependencies are unavailable; role/reset refusals retain `forbidden`/`stale-run` semantics.

There is one record per saved offer; independent saved quotes with a positive confirmed `briefVersion` are retained
without inventing an offer. Draft-only quotes have no confirmed-intent learning record. Offer, quote and decision
brief references must agree and resolve the actual saved historical version. Missing quote data leaves terms and
configuration unknown if the offer still supplies a valid confirmed brief version. Unmatched current confirmed
briefs remain separate records with unknown outcome; superseded unreferenced brief versions are not extra choices.
Rows and results remain transient; no projection state or DTO store exists.

Backend presentation evidence is the validator-checked `server/test/fixtures/gcsp-learning-record.json` and
`docs/gcsp/evidence/fucq113/README.md`. These are labelled contract/repository fixtures, not outcome-producer
integration, historical-extract or real-corpus acceptance. The additive synthetic module below supplies generation
and manifest-gated input; observed outcome-producer integration remains outstanding. The module uses no
new local business-policy defaults. No screen changes; the shared Density theme, supplied shell references and
body reference revision `a7fc178` remain applicable to future consuming screens.

## Synthetic learning datasets · FUCQ-113

`loadLearningPolicy({ policyService, policyRead, corpus })` performs the I/O preparation. `policyRead` supplies
an explicit run, `asOf` instant and pinned policy version. It reads the existing comparison snapshot and all
seven `learning.*` rows through PolicyService, then snapshots `getEligibility` and `getPointsCost` for every
configured grade/configuration pair. Mixed envelope or nested row versions, missing keys, unavailable ports,
malformed features and unsupported inputs fail with `LearningInputError` (`code`, `field`); there is no consumer
default or policy publication. The returned complete snapshot is deeply frozen and content addressed.

The candidate `server/gcsp/predict/records/policy-definitions.json` has schema 1, definition-set ID
`fucq113-learning-v1` and revision `learning-definitions.v1`. Its `definitions` array and canonical `digest`
match FUCQ-103's reviewed additive bundle schema. Each assumption carries key, value, unit, assumed
status, basis, source and source date. It deliberately has no active policy version/effective date: reviewed
FUCQ-103 adoption into an additive successor supplies those. Seed-v1 and stored historical versions stay
immutable. Candidate values are finite demonstration assumptions, not measured BMW behaviour:

| Policy key | Candidate value |
|---|---|
| `learning.cohortSize` | 12 employees |
| `learning.cycles` | 3 cycles |
| `learning.cycleSpacingDays` | 180 days |
| `learning.maximumGeneratedRecords` | 240 records |
| `learning.maximumChoiceEntries` | 4096 alternative entries |
| `learning.noChoiceRate` | 0.12 |
| `learning.response.v1` | `{ declineRate: 0.12, expiryRate: 0.08, selectionAfterAcceptRate: 0.95, utilityNoise: 0.15 }` |

`generateLearningRecords(seed, snapshot)` is pure, version `learning-records.sha256.v1`, and returns immutable
`{ records, cycles }`. The bound `cohortSize * cycles` and worst-case alternative bound
`cohortSize * cycles * round(cohortSize * carsPerEmployee)` are checked before comparison inputs/choice sets
are materialised; invalid time horizons also refuse. Existing comparison distributions provide fictional
employees, latent preferences, confirmed noisy stated briefs, allowances, renewal timing, access/response
latency, exact synthetic stock and release cadence. Employee/slot identity and underlying preference draws
remain stable over cycles; record, renewal, exact-car, offer and quote references include their cycle.
Each cycle explicitly overlays `comparison.cohortSize` and `comparison.startsAt`; its metadata retains those
actual values and hashes, input hash, counts and release schedule.

The simulation visits employees by choice instant (renewal minus hold duration, no earlier than cycle start,
then access latency), with stable tie-breaking. It records only already released, uncommitted cars permitted
by the pinned eligibility, confirmed essential-fact and affordable-points gates. A current offer occupies an
exact car until acceptance, decline or expiry. Acceptance commits the car for that cycle; decline/expiry makes
it available from the explicit event instant, so exposure records the continuous available period before
that employee's choice. This is supply-availability exposure and may include time before the employee's
personal renewal/access window; it does not claim personal impressions, viewing or consideration duration.
Cars sharing one configuration remain distinct by `orderRef`. Missing essential
facts remain unknown and exclude the alternative. Supported configuration values are explicitly allowlisted
and typed; no absent seats, space, equipment, charging readiness or driver eligibility facts are invented.
This bounded synthetic simulation does not execute live allocation/offer lifecycle services.

Preference utility uses the shared scorer against generated latent preferences plus an addressed seeded
utility perturbation. Independent policy-keyed draws govern waiting and expiry/decline/acceptance; recorded
selection can follow acceptance independently. Expiry also occurs when response latency reaches the earlier
of hold expiry and saved quote validity. Offered, acceptance, selection, typed decline, expiry and wait remain
separate fields; satisfaction is always unknown. Utility/fit is never stored as an outcome. The explicit start,
cycle offsets and event offsets form a fictional simulation clock; no wall clock or global random source is read.
Changing `learning.noChoiceRate` changes outcomes through the central source without a code edit.

`createLearningDataset(seed, snapshot)` returns `{ manifest, records }`. The manifest has schema 1 and
`datasetKind: synthetic`, seed, generator version, policy version, full snapshot and snapshot/policy/configuration/
data hashes, counts by outcome and provenance, and complete cycle metadata. Configuration identity includes
the exact source kind/dataset/version/manifest digest (for corpus), immutable configuration IDs/versions and
allowlisted feature snapshots. Hashes establish consistency and reproducibility, not authenticity or real-data
calibration. `validateLearningDataset(dataset)` and `readLearningDataset(jsonOrObject)` return the common
`ok`/`invalid` envelope. Training must use this boundary: missing manifest, incomplete identities/counts,
duplicate IDs, any observed/mixed/incorrect synthetic provenance, altered data or inconsistent snapshot/manifest
are refused. Validation regenerates the bounded dataset and compares the complete manifest and records.
This version accepts wholly synthetic datasets only; it does not silently merge observed records.

`server/test/fixtures/gcsp-learning-dataset.json` is a six-record/two-cycle structural sample with an explicit
fixture successor policy (cohort 3), labelled reviewed configurations and enriched synthetic feature inputs.
It proves reproduction and the manifest reader, not actual FUCQ-77 adapter execution or employee behaviour.
The corpus binding supports the exact existing `getConfiguration(id)` read contract, refuses mismatched
active dataset/version/digest or configuration version and never substitutes reviewed fixtures. Known corpus
facts carry the demo-confirmed `synthetic-scenario` assurance that generated stock uses; unknown ones stay unknown and
fail the essential gates. FUCQ-103 registered the exact bundle at `8284915` and the default CLI now adopts it in memory
(tests `gcsp-learning-records*.test.js`). PostgreSQL adoption and observed outcome-producer acceptance remain separate
outstanding work.

### Learning dataset CLI

`scripts/gcsp/generate-learning-records.mjs --seed SEED` starts from unchanged seed-v1 in an in-memory
PolicyService run, adopts `fucq113-learning-v1` as Greg at the demo clock's start (`clock.scenario.v1`, never the
wall clock) and reads the adopted successor. It generates over the real `demo-fleet.v1` builds through the registry
adapter, with `demo-enrichment.v1` supplying seats, boot and 0-100 km/h only where observed. Body, fuel, economy and
other unobserved facts stay unknown, so the essential gates exclude those cars. The corpus set and model-line mix are
derived from the published store (model line from `stock.eligibilityModelKeys.v1`); the manifest's
`configurationSource` records the dataset, version, manifest digest and the sidecar digests. It writes
`records.json`, then the required `manifest.json`, reports counts/provenance and paths as JSON and refuses existing
paths. No database is opened. `--policy-file`, `--policy-version`, `--as-of`, `--run-id` and `--corpus-store`
select explicit immutable inputs instead; `--policy-version`, `--as-of` and `--run-id` need `--policy-file`.
Without an as-of override, the validated selected source header's `effectiveFrom` is used.

`--snapshot FILE` is a replay path for a complete prepared snapshot, mutually exclusive with policy/corpus
selection. `--allow-fixtures` explicitly permits labelled structural configurations on an explicit policy file;
otherwise a corpus source is required. Readers combine the two output files into `{ manifest, records }` and must call
`readLearningDataset`. An explicit seed-v1 `--policy-file` still refuses at `learning.cohortSize`.
CLI failures emit bounded typed JSON and exit 2 without source details. The evidence README documents the
explicit structural-sample trial and its limits.

## Exact stock, holds and offers

`orderUuid` is the exact-stock UUID v4 and the foreign key for claims, holds, offers and allocations. `orderNumber` is a unique **7-digit string per run**, retaining leading zeros; `wholesalerOrderId` is an 8-digit integer. `configurationId` identifies immutable configuration facts and is never an exclusive-car key. Two cars can share it. VIN is attached only to delivered/current cars, never required for stock browsing, matching or holding (Q13).

The target-format `configurationId` is standard padded Base64 of `vgModelCode + ':' + sortedUpperCaseCodes.join(',')`, including paint, upholstery and every factory equipment code, excluding dealer accessories. Retain both `agModelCode` and `vgModelCode`; the retail configurator's use of AG instead of the knowledge base's VG remains unconfirmed. Record corpus provenance and URL-encode IDs. The [HLD identifier formats](../design/gcsp-high-level-design.md#vehicle-evidence-and-adapter-contracts) contain the worked example; the runtime choices are keyed below. Identifiers remain stable within a run; reset creates new stock identifiers without replacing the immutable corpus.

### One authority and two state machines

Both routes use one exact-stock authority and share car/employee/entitlement constraints. Manual cart claims are first come first served (Q15); the explicit versioned buddy allocation/tie-break rule applies to competing buddy candidates, not manual browsing. Browsing does not reserve. `Hold = { holdId, runId, orderUuid, employeeId, entitlementSlotId, renewalId, type, state, phase?, expiresAt, version, policyVersion, quoteId, operationId? }`, where `type` is `cart` or `buddy-offer`. The pinned quote contains exact facts/terms, their provenance, `briefVersion`/draft version and `policyVersion`. New policy versions govern new work; they do not silently reprice the hold. Revalidate permission, eligibility, essentials, versions and quote validity before claims and selection.

Hold states are `claim-pending`, `active`, `release-pending`, `selection-pending`, `released`, `expired`, `allocated` and `claim-failed`. The first four occupy the car/slot. Pending is an uncertainty state, not success. Terminal states cannot be revived. Stock remains unavailable during a pending release or selection. A local transaction rollback creates no hold; `claim-failed` records only a previously persisted remote attempt whose failure is now authoritative.

| Manual cart transition | Trigger and owner | Presenter tick permitted? |
|---|---|---|
| no hold → `active`, phase `preview` | Explicit employee Review/select; FUCQ-66 conditionally claims released stock in SQL after checks. Default preview is about 2 minutes. | No; a tick cannot choose for the employee. |
| no hold → `claim-pending` → `active` or `claim-failed` | Only a future remote-shaped provider can have uncertain claim acknowledgement. FUCQ-66 persists the operation first; confirmed success starts the hold, definitive failure removes the exclusion. Target cart holds are local and send nothing upstream. | Reconciliation may resolve the recorded operation; it cannot create an unrequested claim. |
| `active/preview` → `active/order-review` | Explicit employee progression after required review fields validate. FUCQ-66 records the phase and server deadline once. | No. |
| `active` → `released` or `release-pending` | Employee cancel/change, explicit leave that cancels review, or an authorised service release. Confirm locally in SQL; remote uncertainty stays pending. Back/reload alone never renews or duplicates the claim. | Only recorded release reconciliation. |
| `active` → `expired` or `release-pending` | FUCQ-66 sees `now >= expiresAt` on a read/command, startup recovery or its expiry handler. A confirmed local expiry frees the car; uncertain remote release does not. | Yes, expiry handler. |
| `active` → `allocated` or `selection-pending` | Explicit employee final Submit through FUCQ-71/72, using the same stock order and a stable operation ID. Saving converts the hold to allocation atomically when confirmed; an uncertain order update stays blocked pending. | Only reconciliation of an already submitted selection. |
| `release-pending` → `released` / `expired`, or back to `active` | Authoritative release result; retain release reason. A definitive refusal restores the last authoritative hold state and must not reset its deadline. | Yes, reconciliation; overdue active state re-enters expiry processing. |
| `selection-pending` → `allocated`, or back to `active` | Authoritative accepted/refused update; refusal retains original deadline, rechecks expiry, and supplies a reviewable reason. | Yes, reconciliation; never infer acceptance from time passing. |

Two manual timing phases are separately configurable (FUCQ-66, SAN-017). Assumptions `hold.cart.orderReview.durationSeconds = 600` and `hold.cart.orderReview.transition = 'once-from-preview'` provide a plausible ten-minute form-review phase after the short preview. Progression must occur before preview expiry; `reviewStartedAt` can be set only once and `expiresAt = reviewStartedAt + duration`. Returning to preview, changing views or retrying cannot restart either phase. Whether the target has this separate phase is unverified and needs trial review. It is not the buddy hold.

`Offer = { offerId, holdId, runId, employeeId, orderUuid, state, version, briefVersion, policyVersion, quoteId, expiresAt, tokenHash? }`. Buddy offer states are `active`, `decision-pending`, `release-pending`, `accepted`, `rejected` and `expired`; their pending operation retains `intendedDecision` and `lastKnownState`. A candidate evaluation or pending claim is not an active offer. A read returns both hold and offer state, any pending operation and the server clock time.

| Buddy transition | Trigger and owner | Presenter tick permitted? |
|---|---|---|
| no hold/offer → `active` hold + `active` offer + pending outbox job | FUCQ-96 allocates from full released stock using confirmed briefs/current consent; FUCQ-100 conditionally claims and commits hold, offer and notification outbox together. Default is about 2 hours. | Yes, after a release/brief/rule trigger runs allocation; it does not accept the offer. |
| no hold/offer → `claim-pending` → active triple or `claim-failed` | Remote-shaped authority only: persist uncertainty, create the active offer/outbox only after confirmed exclusivity. A failed acknowledgement produces no active offer or mail. | Reconciliation can complete/fail this prior operation. |
| `active` offer/hold → `accepted` offer + `allocated` hold | Employee Accept, FUCQ-106 then FUCQ-108's shared ordering adapter, confirmed in one transaction. Stop new holds for the renewal/slot. | No new decision; only prior-operation reconciliation. |
| `active` → `decision-pending` offer + `selection-pending` hold | Employee Accept where ordering authority is uncertain. Confirmation produces `accepted`/`allocated`; definitive refusal restores authoritative active state with the original expiry and reason. | Yes, reconciliation only. |
| `active` → `rejected` offer + `released` hold, or both `release-pending` | Employee Decline through FUCQ-106. Record the typed reason separately. Do not free a remotely held car before confirmed release. | Only reconciliation of the prior release. |
| `active` → `expired` offer/hold, or both `release-pending` | FUCQ-100's expiry handler, or the same deadline check on reads/commands/startup; `now >= expiresAt` refuses a new acceptance. | Yes. |
| `release-pending` → `rejected`/`released` or `expired`/`expired` | Confirmed release, preserving the original decline/expiry intent. A definitive release refusal preserves exclusion and visible pending/error status for reconciliation; it is never treated as an available car. | Yes, reconciliation. |
| terminal offer → same terminal offer | Reopen old link, refresh, duplicate decision/event. Return stored current state/original command outcome. A contradictory later decision is `conflict`. | No revival or replacement decision. |

Pausing/off stops new buddy work while the existing offer is still readable and can be explicitly decided. Mail success, failure or retry does not change hold duration, allocation priority or decision state. Expiry/missed mail is not dislike and gives no recovery priority. A replacement claim first confirms release of the old car and then re-evaluates; it cannot briefly hold two cars. At the exact deadline the server refuses new selection. A selection submitted while valid but left uncertain is reconciled before expiry/reallocation; it cannot be freed merely because its deadline passed. These boundary choices are assumptions `hold.deadline.inclusive`, `hold.pending.blocksReallocation` and `hold.replacement.releaseFirst`.

Post-selection lifecycle is referenced by the target names, **employee selection → HR approval (configurable) → sales-manager approval → sent to ordering**, then appointment **requested → scheduled → completed or no-show**, with separate document/readiness states. See [HLD lifecycle](../design/gcsp-high-level-design.md#gregs-supply-loop-and-the-commitment-boundary) and [FUCQ-110's lifecycle stories](fucq-110-stories.md). This contract does not redefine those stages or treat allocation as approval/collection; only confirmed handover changes the current car.

### Tick ownership and idempotency

FUCQ-85 owns `DemoClock` and its deterministic registry, not the business handlers. Assumption `clock.handler.order.v1` fixes stages as: **release pull → manual expiry → buddy expiry → pending-operation reconciliation → buddy evaluation/allocation → outbox dispatch**. Within a stage use stable handler IDs; register before serving ticks. Release stock can be seen before expiry but cannot be allocated until the later allocation stage. Reconciled releases are likewise visible before allocation. FUCQ-92 owns release pulls; FUCQ-66 manual expiry; FUCQ-100 buddy expiry/reconciliation; FUCQ-71/108 ordering reconciliation; FUCQ-96 allocation; FUCQ-93 outbox dispatch. Each handler is registered by its implementing story; missing later handlers are reported, not simulated as successful work.

Ticks use `(runId, eventId, handlerId)` receipts, retaining event type, payload digest, input versions and outcome. Replaying a completed tick returns its stored outcome; an interrupted tick resumes only incomplete handlers using their stable operation/command IDs. Startup runs pending reconciliation once and the same expiry guard where applicable, without advancing time or manufacturing a release. Read/command guards and presenter ticks are functioning services; there is no unattended scheduling promise (Q3). Browser countdowns never mutate authority.

### Pull-based stock release · FUCQ-92

`server/gcsp/stock/index.js` exports `createStockReleaseService({ repository, policy, clock, identity, provider })` and two replaceable `pull(request)` providers. `register()` installs `stock-release` in `release-pull` before the clock registry seals. A presenter tick pulls the source list; startup or advance alone creates no stock. The [version 1.0.0 stock-release contract](stock-release-contract.md) specifies the exact pull/tranche/confirmed-supply shapes and failure states. Its small source fixtures are explicitly TEST FIXTURES, with FUCQ-77/78 corpus/provider, actual supply producer and shared runtime/consumer integration still required.

One existing repository transaction inserts/promotes only previously unreleased exact cars and records `event_receipts` with `consumerId: 'stock-release'`, `eventType: 'stock-released'`, `eventId: trancheId`, `state: 'completed'`. The successful `outcome.value` contains `{ kind: 'stock-released', runId, trancheId, windowId, supplyId, tickId, releasedAt, orderUuids, visibleOrderUuids, policyVersion, source }`. `orderUuids` contains only newly inserted/promoted cars; `visibleOrderUuids` is the exact source tranche. Allocation consumes this persisted receipt with its own replay identity. Manual/buddy paths share the existing run-scoped `stock` pool. Known held/allocated/released cars are not freed or overwritten.

F92 writes operational `stock.state: 'released'`, with `status: 'available'` and nested `release.availability.state: 'available'`. This aligns existing manual/Greg readers and the F100 hold guard; it does not change the repository's internal conditional-claim protocol. Previously persisted F92 operational `available` rows require an audited reset or separately reviewed data migration before reuse; pull replay never overwrites them. Actual native/deployed exposure remains unverified.

The canonical keys remain `supply.release.size` and `supply.leadTimeDays`; source windows are dated provider inputs. A queued provider confirmation creates only a `stock-supply-queue` receipt, never released stock. Source-supplied `availability.availableUntil` is retained under `stock.release.availability`; absent expiry stays unknown. No table, migration, second policy source, live connection or existing method meaning changes.

## Policy catalogue and provenance

FUCQ-82 implements the single reviewed seed at **`server/gcsp/policy/seed-v1.json`** and read-only file provider; FUCQ-83 seeds dated PostgreSQL tables idempotently and makes them runtime authority through the same `PolicyService`. FUCQ-82 records this implemented location and the shared read interface in build-rules.md. There is one active source per deployment, no separately maintained browser/test defaults. Historical versions and pinned quotes are retained.

Every seed entry has `{ key, value, unit, status: 'assumed'|'verified', basis, source, sourceDate }`; dated rows also carry `policyVersion`, `effectiveFrom` and optional `effectiveTo` (exclusive). Sources name a repo record or a documented synthetic fixture, never a private credential. `verified` below means documented supplied evidence, not independent validation of a BMW API. All source dates below are 2026-11-04 unless the October 2024 matrix is named.

The seed shape is `{ schemaVersion: 1, policyVersion, effectiveFrom, source, schemeRuleLinks: [], eligibilityRules: [], pricePlans: [], allowances: [], assumptions: [] }`:

| Collection | Row contract and provenance |
|---|---|
| `schemeRuleLinks` | `linkId`, `schemeId`, `ruleId`, dates, policy version. BMW-only Choices, explicitly distinguish the supplied FS&UK and RR&Production matrices rather than merging their grades/rules. RR&Production is not asserted to be UKNSC; company/scheme identifier mapping is a labelled demo assumption. |
| `eligibilityRules` | `ruleId`, `effect: include|exclude`, `matchField`, typed `operator`/`value` or range bounds, dates/version, source/status. Use the [October 2024 matrices](sources/choices-eligibility-matrices-2024-10.md); match-field selection below bridges their range/model/engine labels to retained stock facts. Explicit exclude wins; no applicable allow or missing decision facts is `needs-confirmation`/ineligible, never implicit eligibility. |
| `pricePlans` | `pricePlanId`, `schemeId`, `configurationId` or declared match field/value, `monthlyPoints`, dates/version, source/status. Matrices contain no points prices: any seeded cost is labelled synthetic/assumed, not transcribed BMW pricing. |
| `allowances` | `allowanceId`, `companyId`, `schemeId`, `gradeId`, `monthlyPoints`, dates/version, source/status. Grade and company determine allowance; unknown context fails explicitly. Seeded numeric allowances require an assumed basis; the policy shape alone is verified. |
| `assumptions` | one row per stable dotted key in the catalogue, dates/version and the common provenance fields. Future stories add keys here before consuming them. |

Key names use lower camel-case dotted namespaces; a suffix states a dimensional unit (`durationSeconds`, `leadTimeDays`, `gbpPerPoint`). Enum and boolean keys state their meaning. These are the complete v1 foundation assumption/configuration keys; prices and eligibility rows remain typed policy tables rather than duplicating them as assumption keys. All values in this table belong in the canonical seed, including choices inferred here. No consumer copies them as a fallback.

| Key | v1 value / unit | Status and basis / source |
|---|---|---|
| `hold.cart.durationSeconds` | `120` seconds | Assumed exact value; target has about 2 minutes (Q15, round-1 findings). |
| `hold.cart.orderReview.durationSeconds` | `600` seconds | Assumed separate form-review phase, FUCQ-66/SAN-017; test in manual trials. |
| `hold.cart.orderReview.transition` | `once-from-preview` enum | Assumed one explicit progression before expiry; never restart on navigation. |
| `hold.buddy.durationSeconds` | `7200` seconds | Assumed new capability; roughly 2-hour proposal in demo brief/Q15. |
| `hold.employee.maxActive` | `1` hold per employee/renewal/slot | Assumed explicit limit from proposed offer-loop policy; all occupying/pending states count, and slot entitlement remains authoritative. |
| `hold.deadline.inclusive` | `true` boolean | Assumed: expiry begins at `now >= expiresAt`; closes deadline races consistently. |
| `hold.pending.blocksReallocation` | `true` boolean | Verified HLD invariant: uncertainty cannot free the car. |
| `hold.replacement.releaseFirst` | `true` boolean | Assumed conservative replace/change sequence; no second active holder/claim. |
| `allocation.tieBreak.rule` | `renewalDueThenFitThenSeededLottery` enum | Assumed demo fairness: earlier renewal due, then higher eligible fit, then seeded tie-break. Not employee iteration/mail speed or verified BMW policy. |
| `allocation.tieBreak.seed` | `gcsp-v1` string seed | Assumed reproducible tie-break; combine run/scenario seed and stable employee/stock IDs and record ordering evidence. |
| `offer.declinedCar.exclusion` | `untilRelevantConfirmedBriefChange` enum | Assumed employee policy per HLD; unchanged declined `orderUuid` excluded, expiry excluded from dislike history. |
| `choices.topUp.gbpPerPoint` | `1` GBP per point | Assumed for target: 2024 Choices guide allows £1/point but target answer conflicts (Q16, round-1). Retain unused. |
| `choices.topUp.enabled` | `false` boolean | Assumed safe demo selection: allowance vs monthly points is the gate; Q16 changes one preference, not a contribution ceiling. |
| `eligibility.homeCharging.requiredForPlugIn` | `true` boolean | Assumed demo practical gate from brief; target has no such BMW rule (round-2). Unknown/not-ready charging prevents a plug-in offer under this assumption. |
| `eligibility.rule.matchField` | `eligibilityModelKey` field name | Assumed bridge of retained series/model/engine labels to matrix rows, since target matching code is undefined (round-3). Exact mapping is versioned/provenanced in the seed; unknown mapping fails. |
| `eligibility.rule.precedence` | `excludeThenInclude` enum | Assumed deterministic include/exclude evaluation; unknowns cannot widen eligibility. |
| `supply.release.size` | `100` cars per synthetic tranche | Demo assumption (Gary, 10 November 2026, presenter revamp), replacing 20; target sizes undocumented (round-2); scenario may explicitly override with provenance. |
| `supply.release.windows` | Object: a named `cue`, then `windows` of `windowId`, `offsetMinutes` and `cars` (structure, see seed) | Assumed demo windows for the synthetic stock provider, in minutes after the named `clock.scenario.v1` time `cue` (`release`), so one cue change moves them all. |
| `stock.eligibilityModelKeys.v1` | Object: corpus `agModelCode` to `eligibilityModelKey` (structure, see seed) | Assumed bridge so generated stock on retained corpus configurations can pass model eligibility. Only AG `72HH` to `G61 i5\|i5 40` is evidenced (fleet-plan.json); unmapped cars release but are not eligible. |
| `supply.leadTimeDays` | `56` calendar days | Assumed eight-week production-to-release planning input; not a BMW delivery promise (round-2). |
| `brief.slider.minimum` | `0` integer slider units | Assumed `brief.slider.scale`; shared position and importance scale. |
| `brief.slider.maximum` | `100` integer slider units | Assumed `brief.slider.scale`; dimensions declare categorical alternatives where required. |
| `brief.editor.v1` | Editor presentation/input configuration | Assumed labelled draft control defaults and practical yes/no/unknown mappings; consumed through PolicyService, with no scoring tuning or permission grant. |
| `brief.accountPreferences.v1` | Account preference categories, stops and importance levels (structure, see seed) | Assumed compact Account categories, three-stop labels and medium/high importance mapping; consumed through PolicyService (FUCQ-368). |
| `stock.configuration.modelCodeField` | `vgModelCode` field name | Assumed use of target knowledge-base format; AG/VG discrepancy remains open (Q13 round-3 and HLD). |
| `stock.configuration.codeSeparator` | `,` character | Assumed target detail, supported by public configurator shape (HLD follow-up). |
| `stock.configuration.includePaintAndUpholstery` | `true` boolean | Assumed target detail, supported by configurator; every factory option included, dealer accessories excluded. |
| `stock.configuration.encoding` | `base64-padded` enum | Assumed target detail (Q13); canonical upper-case sorted list, URL-encode on routes. |
| `stock.identifiers.stableWithinRun` | `true` boolean | Assumed because target amendment stability is unsettled; reset regenerates order identifiers. |
| `orderPlan.horizonDays` | 120 days | Assumed synthetic planning horizon covering the demo renewals (FUCQ-117). |
| `orderPlan.budgetMinor` | 20000000 GBP minor units | Assumed hard synthetic procurement envelope; no BMW budget claim (FUCQ-117). |
| `orderPlan.currency` | GBP | Assumed synthetic currency; catalogue costs must match (FUCQ-117). |
| `orderPlan.modelBounds` | min/max new vehicles per model id | Assumed per-model limits over the catalogue's four models (FUCQ-117, F70 added by FUCQ-265). |
| `orderPlan.derivativeBounds` | min/max new vehicles per derivative id | Assumed per-derivative limits over the catalogue's five derivatives (FUCQ-117, F70 120 added by FUCQ-265). |
| `orderPlan.objectiveWeights` | coverage 100, unallocatedStock 10, costMinor 0 | Assumed objective weights; budget stays hard (FUCQ-117). |
| `orderPlan.catalog.v1` | Versioned derivatives, unit costs and configurations | Assumed synthetic catalogue bound to the reviewed structural configuration ids; not BMW prices (FUCQ-117). |

FUCQ-82 adds `eligibility.context.mapping` (assumed, source/date: the supplied matrix transcription, 4 November 2026). Its value maps `choices-fs-uk` / `demo-bmw-fs-uk` to `G1-6`, `G7`, `G8-10`, `G11-14`, and `choices-rr-production` / `demo-bmw-rr-production` to `PG1`, `G8-10`, `G11-12`. These are demo identifiers and source grade bands, not a verified BMW company-code crosswalk. `eligibilityModelKey` is the exact matrix Model cell, a `|`, and one Engine token; comma/slash alternatives expand without inventing engine prefixes. For example `G20 Saloon|320i` and `G21 Touring|320i` remain separate. Unknown/unmapped values never use a nearest match. This assumption is the source for generators and context fixtures; callers do not recreate a second crosswalk.

Allowance, points, release sizes, lead times and tie-break choices remain inspectable assumptions; none establishes real allocation priority or real stock. A routine correction changes the authoritative entry/version and all consumers obtain it through `PolicyService`. Future lifecycle HR flags, scenario timing, Greg weights/bounds and model references are added by their owning stories, not silently defaulted in a consumer. Approved guide/matrix facts retain their distinct effective dates even when imported on 4 November.

## Repository schema and transactions

FUCQ-81 implements both PostgreSQL (`pg`, backend-only `GCSP_DATABASE_URL`) and a memory double with identical transaction/conditional-write semantics. Every mutable business row carries `runId`; every read/write, unique business key and foreign key includes it. `runs.runId` scopes the run row itself. No method can omit run scope. Record IDs alone are insufficient authority; compare the current context/run before acting. Previous runs remain history after reset and cannot send jobs or accept decisions.

All mutable rows also carry `version`, `createdAt` and `updatedAt`; immutable snapshots carry their creation/version provenance. Policy rows are append-only within the run and retain effective dates. Quoted facts and immutable corpus IDs are references/snapshots, not a copied mutable corpus. The initial tables are concrete contract names under `contract.storageVocabulary.v1`:

| Table | Primary / unique keys (always within `runId` unless stated) | Contents / owning story |
|---|---|---|
| `runs` | PK `runId`; one current run per `environmentId` | scenario/fixture/corpus/policy versions, clock instant, active/historical status; FUCQ-81 storage, FUCQ-85 control. |
| `employees` | PK `(runId, employeeId)` | Fictional principals, company/grade/scheme and supplied contract context; FUCQ-81/84. |
| `entitlement_slots` | PK `(runId, entitlementSlotId)`; FK employee | Renewal and old-contract/slot identity, configured capacity; FUCQ-81/65. |
| `briefs` | PK `(runId, employeeId, briefVersion)` | Schema v1, approved and separately labelled draft/inferred inputs, consent/provenance; FUCQ-81/91. |
| `stock` | PK `(runId, orderUuid)`; unique `(runId, orderNumber)` | `configurationId`, `orderNumber`, `wholesalerOrderId`, revision, release/account/visibility, available/held/allocated projection; FUCQ-81/92. |
| `holds` | PK `(runId, holdId)`; FK stock/employee/slot | Type, state/phase, expiry, pinned policy/quote and pending-operation link; FUCQ-81 storage, FUCQ-66/100 rules. |
| `claims` | PK `(runId, claimId)`; FK hold/stock/slot | Active ownership record. Unique `(runId, orderUuid)` for occupying states, plus conditional slot/employee capacity; FUCQ-81. |
| `quotes` | PK `(runId, quoteId)` | Immutable exact-car facts, eligibility/terms, brief/draft and policy versions, quoted time/validity; FUCQ-81 storage, FUCQ-66/100 creation. |
| `offers` | PK `(runId, offerId)`; unique `(runId, holdId)` | Buddy state, quote/brief references, expiry, optional hash and environment/run-bound token metadata; FUCQ-81/100/102. |
| `decisions` | PK `(runId, decisionId)`; unique `(runId, commandId)` | Accept/decline, typed reason, actor and versions, original response; FUCQ-81/106. |
| `pending_operations` | PK `(runId, operationId)`; unique `(runId, operationType, idempotencyKey)` | Claim/release/selection intent, payload digest, provider reference, last state, attempts and reconciled outcome; FUCQ-81 and owning action story. |
| `event_receipts` | PK `(runId, consumerId, eventId)` | Input digest, event type, handler, input versions, processing/completed/pending state and original outcome; command receipts use `consumerId = command:<action>` and `eventId = commandId`; FUCQ-81. |
| `notification_outbox` | PK `(runId, jobId)`; unique `(runId, idempotencyKey)` | Offer/message/recipient reference, captured/real transport, pending/sending/sent/retry outcome; no raw access token in logs; FUCQ-81/93. |
| `forecast_snapshots` | PK `(runId, forecastId)` | Versioned input/policy/model identity, as-of time, output and provenance; FUCQ-81 storage, FUCQ-74 consumers. |
| `plan_snapshots` | PK `(runId, planId)` | Forecast/input/constraint/policy versions and proposed plan output; FUCQ-81 storage, FUCQ-74 consumers. |
| `policy_versions` | PK `(runId, policyVersion)`; seed digest unique per run | Source version, effective date, publisher/time; FUCQ-83. |
| `scheme_rule_links` | PK `(runId, policyVersion, linkId)` | Dated scheme-to-rule links; FUCQ-83. |
| `eligibility_rules` | PK `(runId, policyVersion, ruleId)` | Typed include/exclude/match fields/ranges; FUCQ-83. |
| `price_plans` | PK `(runId, policyVersion, pricePlanId, priceEntryId)` | Scheme/configuration or match-key monthly points; FUCQ-83. |
| `grade_allowances` | PK `(runId, policyVersion, companyId, schemeId, gradeId)` | Monthly allowance and provenance; FUCQ-83. |
| `policy_assumptions` | PK `(runId, policyVersion, key)` | Typed values/units/status/basis/source/date; FUCQ-83. |
| `identity_sessions` | PK `(runId, sessionIdHash)` | Server-issued acting principal/session expiry; FUCQ-84, no raw session credential. |
| `tick_runs` | PK `(runId, tickId)` | Event/command ID, target clock, ordered handler IDs, outcomes; FUCQ-85. |
| `renewal_cases` | PK `(runId, caseId)`; FK employee; one active `(runId, employeeId, renewalId)` | Owned renewal-risk case, reason/trigger, next action, due time, remedy and dated actor history; FUCQ-112, additive `0003_renewal_cases.sql`. |

`priceEntryId` is a stable seed-row ID under `contract.storageVocabulary.v1`; parent price-plan headers and entries may be normalised further without changing `PolicyService`. Greg/presenter principals are configured roles in the per-run identity data, not privileges obtained by editing an employee ID. Supply requests/acknowledgements, lifecycle and learning tables are later additive extensions owned by their stories; the initial snapshot tables do not implement those behaviours.

At database level enforce the active car constraint across `active`, `claim-pending`, `release-pending` and `selection-pending`, not just UI-active holds. Terminal claims release that uniqueness only after confirmed release/failure, or become an allocated stock exclusion. Hold + offer + outbox commits as one SQL transaction. A conversion to allocation and confirmed selection/decision likewise commits once; failure rolls back all local rows. An external request is not inside that SQL guarantee: persist pending intent/idempotency first and reconcile its result before finalisation. The memory double must reproduce rollback, uniqueness, stale version, idempotency and run isolation rather than serial test-only happy paths.

Idempotency keys are explicit strings stored with a canonical input digest. Outbox offer notification uses `offer:<offerId>:notification:<messageKind>:<messageVersion>` (run is a separate uniqueness column); retrying transport reuses that job/key. Event receipts use `(runId, consumerId, eventId)`, with `consumerId` the stable handler ID, so one source event may reach several consumers once. Caller commands use their `commandId`; pending external operations reuse `operationId` as provider idempotency key. Same key and same input returns the original outcome; same key with changed input is `conflict`. Attempt number, current time and mail speed cannot mint a new logical key. These encodings are assumption `transaction.idempotency.keys.v1`.

Migrations live in `server/gcsp/migrations/` as `0001_transaction_foundation.sql`, `0002_policy_tables.sql`, then increasing zero-padded numbered descriptive `.sql` files. FUCQ-81's runner records version, filename, checksum and applied timestamp in an append-only `schema_migrations` ledger; the ledger is deployment metadata, not run-scoped employee state (assumption `repository.migrationLedger.scope`). Apply each migration transactionally and once, reject a changed applied checksum, and report whether startup is current or unavailable. Applied files never change. Add tables/nullable columns/indexes and backfill compatibly; no drop, rename, destructive type change or enum narrowing until recovery and all outstanding old-state readers are explicitly migrated. New SQL comes with a contract/change-log entry. No browser provisioning or connection-string exposure is authorised here.

## Port interfaces

### TransactionRepository · FUCQ-81

`RowRef = { table, key }`, where `table` is an allowlisted table above and composite business keys exclude no required scope. Providers may offer typed wrappers, but these semantics remain shared.

| Method | Input | Outcome/value |
|---|---|---|
| `open(options)` | Backend provider config; no secret in returned/logged diagnostics | `ok` repository handle and migration status, or `unavailable`/`invalid`. |
| `currentRun(environmentId)` | Trusted backend environment | FUCQ-85: the one persisted current active run, `not-found`, conflict or unavailable; no process-local current-run store. |
| `resetRun(context, command, seed)` | Expected current run/version (null current for initial bootstrap), replacement run and employee/slot/stock fixture rows | FUCQ-85: atomically retire the prior run, insert the complete replacement and retain the original reset receipt; any failure rolls back all rows. Only this backend operation crosses run scopes. |
| `migrationStatus()` | none; deployment metadata only | `ok { current, appliedVersions, pendingVersions }` or `unavailable`; no fake current state. |
| `transaction(context, command, work)` | `{ commandId, inputDigest }`; callback with run-bound `tx` | Atomically commit callback result + original command outcome, or rollback. Replay returns original; failures use common outcomes. No arbitrary network effect inside `work`. |
| `tx.get(ref)` / `tx.list(table, filter)` | Run-bound allowlisted ref/filter | Authorised row/list, `not-found`, `unavailable` or scope refusal; no cross-run default. |
| `tx.insert(table, row)` | Row includes context `runId` and expected unique keys | `ok` created row; duplicate identical idempotent operation returns original, different row is `conflict`. |
| `tx.compareAndSwap(ref, expectedVersion, patch)` | Typed allowed changes | `ok` updated row/version, `stale-version`, `not-found` or `conflict`; no lost update. |
| `tx.conditionalClaim(input)` | `orderUuid`, `holdId`, `claimId`, employee/slot, hold type, expiry, quote/policy, expected stock/slot versions | `ok` claim/hold and new versions, `conflict` occupied car/capacity, `stale-version`, `invalid` or `unavailable`. Revalidation/business ranking is performed by the caller; exclusivity is enforced here. |
| `tx.getReceipt(consumerId, eventId)` / `tx.recordReceipt(receipt)` | Stable ID, input digest and outcome | Original outcome on replay or newly recorded receipt; changed input is `conflict`. |
| `tx.enqueueNotification(job)` | Stable outbox idempotency key, offer/message references and input digest | New or original job; changed input `conflict`. Used in the same hold/offer transaction. |
| `close()` | none | `ok` after resources close, or `unavailable` with reason. |

Outside a transaction, `read(context, ref)` and `query(context, table, filter)` provide consistent scoped reads with the same outcomes as `get`/`list`. `pending` is a persisted domain-operation result returned by a transaction/read; a database connection timeout alone is `unavailable`, and uncertain commit status is reconciled by the original command ID before retry. No receipt/outbox duplicate or memory success may mask a failed database. Repository contract tests run the same scenarios on memory and PostgreSQL, reporting an unset-database skip explicitly.

### PolicyService · FUCQ-82 read, FUCQ-83 dated publish

`PolicyRead = { runId, asOf, policyVersion? }`: `asOf` is supplied by `DemoClock`; omitting `policyVersion` selects the version effective then. A pin selects its exact retained version. Every result, including typed rule failures when a version is resolved, carries `policyVersion`; if resolution fails it is explicitly `null`. Never silently switch a missing pin to active policy.

| Method | Input | Outcome/value |
|---|---|---|
| `getActiveVersion(read)` | Run/as-of | `ok { policyVersion, effectiveFrom, source }`; unknown/unavailable explicit. |
| `getEligibility(context, car, read)` | Company/grade/scheme, decision facts, exact stock/configuration and keyed match facts | `ok { eligible, state: eligible|ineligible|needs-confirmation, ruleIds, reasons }`, with version; unknown scheme/grade `invalid`. |
| `getAllowance(context, read)` | Company/grade/scheme | `ok { monthlyPoints, unit: points/month }`, version/source; unknown context explicit `invalid`. |
| `getPointsCost(context, car, read)` | Scheme and declared configuration/match facts | `ok { monthlyPoints, unit: points/month, pricePlanId }`, version/source; unknown/missing price explicit. |
| `getAssumption(key, read)` | Exact registered key | `ok { key, value, unit, status, basis, source, sourceDate }`, version; unknown key `invalid`. |
| `publishPolicyVersion(context, changeSet)` | Greg role, `commandId`, expected active version, effective date, validated changes and provenance | FUCQ-83: `ok { accepted: true, policyVersion, effectiveFrom }`; invalid set `invalid { accepted: false, reasons }`, stale version/refusal/unavailable as above. No partial writes. |

The file-backed FUCQ-82 provider is read-only: publish is explicitly unsupported until FUCQ-83 implements it. Unsupported publishing returns `invalid` with `code: 'unsupported-operation'` and `accepted: false`; it never reports an accepted write. All policy outcomes carry `contractVersion: '1.0.0'` and `policyVersion` (explicitly `null` when no version could be resolved). PostgreSQL selects dated rows through the same reads; future-effective versions wait for the demo clock. Old versions stay immutable and active quotes stay pinned. UI, manual/buddy flows, ranking, Greg, generators, simulations and tests use these reads and the server-owned client projection; tests can supply an explicit alternative seed/provider to prove a one-entry change.

#### File provider binding and presentation evidence · FUCQ-82

`server/gcsp/policy/index.js` exports `PolicyService`, `FilePolicyProvider` and `createPolicyService`. Default construction is `createPolicyService()`; explicit input replacement uses `createPolicyService({ filePath, retainedFilePaths })`, or inject `provider` with asynchronous `loadVersions(read)` returning complete seed snapshots. No consumer reads the JSON file or introduces a second fallback. The default source is `seed-v1.json`; optional retained files are immutable history/explicit what-if inputs, not another active default table. Normal source activation creates a service/provider over the selected reviewed files.

Unpinned reads choose the latest version effective at supplied `read.asOf`; they evaluate row dates then. An exact retained pin bypasses the version's elapsed top-level effective window and evaluates its dated rows at the pinned version's `effectiveFrom`, preserving the terms from activation. Missing pins do not select active policy. Future-effective versions stay inactive until the supplied clock reaches their date. The file provider does not own mutable run/identity state; a supplied context run must match `read.runId`.

`getEligibility` applies the matrix model/grade decision only. FUCQ-29 combines this read with allowance/points, home-charging and other employee practical/essential gates; this read does not rank, reserve or silently implement those downstream capabilities. The assumed monthly price and allowance rows are demonstration inputs, not BMW amounts. A recorded service-result projection in `server/test/fixtures/gcsp-policy-projection.json` demonstrates the client-facing shape without adding a screen or browser defaults. No UI/components change, so new screenshots are unnecessary under the experience contract.

#### Dated policy provider and trusted publishing · FUCQ-83

The additive [dated-policy implementation contract](policy-versions.md) preserves every existing typed read and activation-time pin. `createPolicyService()` selects `PostgresPolicyProvider` when `GCSP_DATABASE_URL` is configured; a source failure stays unavailable. Explicit `provider` or file/retained-file inputs remain deliberate test/what-if sources. `close()` releases only a provider-owned pool. `MemoryPolicyProvider` is explicitly selected for memory demo/test runs, not a database fallback.

The existing migration runner discovers additive `0002_policy_tables.sql` alongside unchanged 0001/0003. Six run/version-scoped tables retain dated complete typed seed rows, stable row order, publisher/clock time, command/input digest and seed digest. Version 1 is seeded idempotently from the reviewed repo file. Native constraints and append-only triggers protect historical versions; policy rows can precede run bootstrap and do not mutate offers, quotes or the generic transaction repository.

Inject existing `{ identity, clock }` into the writable PolicyService. `publishPolicyVersion(context, { commandId, expectedActiveVersion, policyVersion, effectiveFrom, changes: [{ table, key, patch }] })` requires the adapter-owned Greg context and current DemoClock run/time. Patches name existing seed collections/entries, preserve identifiers, include basis/source/sourceDate/status provenance and pass full seed validation before writing. Effective dates append after every retained version and cannot precede the current injected instant. Each successor copies the latest retained snapshot, preserving changes already scheduled before its new effective date; its audit sourceVersion names that predecessor. Same actor/command/input replays its original result; changed input conflicts; stale expected active version asks for refresh. Accepted values additionally retain publisher and publishedAt. Previous rows and pinned offer terms remain unchanged. No publish route/screen is introduced.

Response fixtures for later C6 are `server/test/fixtures/gcsp-policy-version-outcomes.json`. This is backend-only, with no component/screenshot requirement. Configured managed PostgreSQL proof now passes policy 21/21, explicit-schema factory 1/1 and repository 61/61 with no skips; isolated schema inventory was restored exactly. The combined authored offline full passes1,235/1,230/5 native skips with matching strict stamp `07aea3ec1a62`. [Current evidence](evidence/fucq83/README.md) separates actual native proof from credential-unset consumer/full validation. The existing diagram topology already includes this source; status recolouring/rendering remains unverified while the background bridge is unavailable.

#### Greg's bounded editable projection · FUCQ-103

The preview/publish panel owns this additive catalogue. Its implementation and acceptance evidence are recorded in
`greg-publish.md` and DEV-2026-11-04-066; this contract entry alone does not establish completion.

| Editable field ID | Canonical entry and field | Unit and validation |
|---|---|---|
| `price:<key>` | An existing `pricePlans` row's `monthlyPoints`, with its matching `value` updated together | Nonnegative safe integer points/month; preserve scheme, match and identity fields. |
| `weight:<preferenceKey>` | `employee.recommendation.v1.value.preferenceWeights.<preferenceKey>`, for the registered body, fuel, sportiness, comfort, economy and size preferences | Nonnegative safe integer relative weight; canonical neutral value is 1 for every registered preference. |

The price keys come from the resolved PolicyService snapshot, rather than a browser-maintained list. No control or
command can edit eligibility, essentials, allowances, employee importance, hard filters or another calibration path.
Independent preference scores still use their dimension-specific calculation. The aggregate uses employee importance
multiplied by the configured preference weight. Retained calibration without `preferenceWeights` keeps its original
employee-importance calculation. The server projects an explicitly labelled neutral adoption proposal, one multiplier
of 1 for every existing preference; the browser owns no fallback values. An intentional weight publication adds the
complete map only in a new dated successor, leaving all other legacy calibration fields identical. A supplied map must
cover exactly the registered preference keys; missing/extra keys fail explicitly. Legacy `tuning.weights` remain dimension machinery,
not a second editable policy map. Zero weight contributes no aggregate importance. No contributing importance produces an
unknown fit score, never an invented perfect fit. Gate decisions precede weighting and cannot be overridden by it.

Optional reviewed `greg.publish.editor.v1` supplies assumed per-kind slider presentation ranges, adopted through
server-only `greg-publish-editor-v1`. `readPolicy` projects each range with its assumption key and provenance.
These ranges never narrow the legal safe-integer validation above. Missing/invalid ranges keep exact numeric
editing available; exact values outside a range remain unchanged and explicitly explained. The shared single
slider is callback-owned, and the browser supplies no policy ranges/defaults. See `greg-publish.md`.

Assumed `policy.displayLabels.v1` (unit `display-labels`) is the one source of the plain names Greg sees: `models` maps
the model part of a price row's `matchValue` to a template (`{engine}` is the text after `|`), `weights`, `units` and
`versions` name the other keys. `readPolicy` projects `label`, `unitLabel`, `schemeLabel` (from `scheme.displayNames.v1`),
`activeVersionLabel` and `versionNames`; the panel shows no raw key outside its "Sources and assumptions" disclosure.

The server-only snapshot read supports a disposable what-if PolicyService over the same validated source. A preview
returns active and draft aggregates, their differences and explicit preview status without writing a policy, run,
brief, offer or quote. Publication sends the permitted patches and provenance through `publishPolicyVersion` and
retains the publisher, effective time and original command identity. This panel publishes at the current DemoClock
instant; stable `effectiveFrom` input permits an identical command replay, while an unseen past/future command is
rejected. General scheduled publication remains the existing PolicyService boundary.

New work must resolve the effective policy at the run's demo instant and refresh both `runs.policyVersion` and
`runs.versions.policy` coherently. Publication alone is insufficient evidence of activation. Held quote/offer pins and
historical explanation versions remain unchanged. Ordinary employee reload/preview and Greg reload after a publish
are required integration evidence, separately from isolated service tests.

`activateRunPolicy({ repository, policy }, context)` resolves at persisted `run.clockInstant` and CAS-updates
both references, preserving all other versions and pinned rows. Ordinary authenticated session/context
resolution invokes it before minting new contexts; repeated role guards remain read-only. Session expiry
uses wall time. Accepted publication reports `activation.status: active` or truthful `pending` with
`activationRequired`; retry uses the unchanged original command to reconcile. Registered Greg policy
routes and ordinary employee HTTP reload are verified with explicit composition and the delivered
`createGcspRuntime.dependencies` through buildServer. Screen/browser and full/native acceptance remain open.

#### Reviewed missing-assumption adoption · FUCQ-103, 5 November 2026

`PolicyService.adoptReviewedAssumptions(context, { commandId, expectedActiveVersion,
policyVersion, effectiveFrom, definitionSetId })` is an intentional server-only operation.
It uses the actual Greg identity guard and the same provider publication lock/transaction,
dated successor validation and immutable command receipts as `publishPolicyVersion`.
It has no HTTP route and accepts no arbitrary keys, rows, values, provenance or browser defaults.
`definitionSetId` selects a checked-in immutable reviewed bundle: schema version, stable ID,
revision, complete canonical definitions and a SHA-256 digest over the canonical bundle data.
The digest excludes only its own field; bundles retain key/value/unit/basis/source/sourceDate/status.

The first registered bundle, `presenter-controls-v1`, is
`server/gcsp/policy/reviewed/presenter-controls-v1.json`. Its `clock.presenter.stepSeconds`
definition exactly preserves FUCQ-126's canonical definition. A successor adds only absent
keys, without replacing existing keyed values, provenance or tuning. It reuses full
`snapshotVersions` validation and the current provider storage schema. Audit/accepted receipts
include `adoption = { definitionSetId, revision, digest, addedKeys }`, Greg's publisher identity,
and publication/effective instants. Provider audit also retains the source policy version.
Old snapshots are never changed.
A new no-op command is invalid; identical original-command replay returns the original
acceptance even after time advances; changed input conflicts; stale active versions fail.
The ordinary public publisher continues to reject arbitrary unknown-key patches. The separate
recommendation preference-map migration remains bounded to its existing exact assumption.

`withPublicationPorts({ identity, clock, repository? })` returns a fresh PolicyService view
over the same private provider. It does not mutate authorization on the original read service
or make another source/store. The optional repository supplies trusted postadoption activation.
Successful adoption uses the existing `activateRunPolicy` helper, CAS-updating both run policy
references at persisted DemoClock time and preserving historical quotes/holds/offers.
Acceptance remains `ok` with `activationRequired: true` and a retryable `activation.status:
'pending'` if activation cannot complete. Original-command retry reconciles activation without
another append. Ordinary session/context resolution returns the successor through the same
cookie; guards and what-if preview remain pure. No second context resolver is introduced.

`createGcspRuntime` bootstraps identity/clock from its read policy, binds the writable view to
those ports, and composes Greg demand/publish over that same provider. Its returned dependencies
include `gcspRepository`, `gcspPolicy`, `gcspGreg` and `gcspGregPublish` for `buildServer`, while
retaining account, brief/editor, activity, recommendation and presenter controls behavior.
Explicit memory mode defaults to MemoryPolicyProvider; default PostgreSQL mode uses
PostgresPolicyProvider without a file/memory fallback on failure. An explicitly supplied file
policy remains read-only. Runtime closes its owned default policy once, including failure paths,
and preserves caller-owned policy lifetime. Existing injected-repository close behavior is
retained. No seed, launcher or storage schema changes are required.

FUCQ-113 learning bundles are not registered by this presenter checkpoint; they require the
exact reviewed canonical artifact through this registry. No proposed learning values become
active defaults or policy definitions merely by appearing in discussion. Core clock/reopen
works with retained policies missing the presenter step; controls remain unavailable until
intentional adoption. Scoped memory/HTTP evidence is recorded in
`docs/gcsp/evidence/fucq103/README.md`; full/native/browser acceptance remains separate.

### EmployeeRecommendationService · FUCQ-29

`createEmployeeRecommendationService({ provider, policy, time }).recommend(context, brief)` is a stateless read. `context` is the server-resolved employee/run/environment/company/scheme/grade and retained `policyVersion`; browser data cannot replace it. The injected `provider.resolve(context)` returns an `ok` source with matching `runId`, `environmentId`, `employeeId`, `factsVersion`, `stockVersion`, `employeeFacts` and `stock`. It declares known essentials explicitly, including an empty essentials map where none are known, and provenance-bearing driver qualification, charging and required-by facts. Exact stock records contain `orderUuid`, `configurationId`, an immutable FUCQ-26 snapshot whose stock key equals the order UUID, and versioned availability. No stock VIN is permitted. Provider failure remains unavailable; a successful empty array is no stock.

`time.now(context)` uses the DemoClock outcome `{ status: 'ok', value: { now, runId, clockVersion } }`; no wall-clock fallback exists. The brief is `{ schemaVersion: 1, briefVersion, preferences, essentials, requiredBy? }`, using the shared preference/essential field meanings above. It adds requirements to the provider's known essentials, and can only narrow its required-by date. Unknown keys, retail flags, caller context and supplied financial/stock authority are invalid.

The canonical `employee.recommendation.v1` assumed calibration registers body, fuel, sportiness, comfort, economy and size preferences; supported essential operators; exact-evidence assurances; driver gate selection; fuel/charging/availability vocabularies; meaningful existing curve parameters; display limit; and term validity seconds. It has units, basis, source/date and policy version in the same seed. Existing `brief.slider.minimum`, `brief.slider.maximum` and `eligibility.homeCharging.requiredForPlugIn` are read through PolicyService. Brief schema v1 supports the published 0–100 scale and explicitly refuses inconsistent calibration. Top-up keys remain unused. Matrix, allowance and monthly cost reads retain their full source rows and versions.

All exact candidates receive `eligible`, `ineligible` or `needs-confirmation` decisions before preferences and display caps. Unknown essential evidence never asserts `suitable`. Decisions preserve `orderUuid`, `configurationId`, brief/facts/policy/stock/snapshot/terms/clock/availability versions, typed monthly points evidence, blockers, unknowns, reasons and trade-offs. Top-level evaluation versions survive empty stock. Outcomes distinguish `recommendations`, `no-stock` and `no-viable-stock` within `ok`, with typed invalid/forbidden/stale-run/unavailable failures. The service saves nothing and has no allocation, claim, hold, offer or notification port. `POST /api/gcsp/recommendations` binds this consumer through the existing identity/current-run, employee-role, exact-Origin, shared-key and no-store boundary. Trusted `buildServer({ gcspRecommendations: { provider, policy, time } })` composition is required; no configured provider returns unavailable. Query selectors and browser authority/downgrade fields are invalid. The [endpoint contract and computed evidence](employee-recommendation.md) record the tested presentation states.

### DemoIdentityAdapter · FUCQ-84

| Method | Input | Outcome/value |
|---|---|---|
| `resolveSession(requestContext)` | Access-gate result plus server-issued session cookie/equivalent, current environment | `ok Context` for a configured fictional employee, Greg or presenter; `missing-session`, `unknown-session`, `expired-session`, `unknown-principal`, `stale-run`, `forbidden` or `unavailable`. Shared password alone is insufficient. |
| `switchPrincipal(presenterContext, principalId, commandId)` | Authorised presenter session, configured principal | `ok` new server-owned acting session/context; role and run checks or unknown-principal refusal. Keep presenter authority distinct from the selected acting employee. |
| `requireRole(context, role)` | Resolved context and named operation role | `ok` or `forbidden`/`stale-run`; browser roles are ignored/rejected. |
| `authorizeResource(context, resourceRef, action)` | Run/employee/offer-scoped resource and action | `ok` allowed scope, or `forbidden`/`stale-run`/`not-found`; no cross-employee read leak. |

Sessions use HttpOnly cookies or an equivalent backend-owned mechanism and never appear in URLs/logs. FUCQ-84 records any session lifetime/clock choice as an additional policy assumption before implementation; fixture lifetime is not an undocumented fallback. Offer links are a separate FUCQ-102 adapter: hash the opaque token, bind environment/run/offer, then produce an access context limited to that exact offer and its decisions. It cannot read the employee fleet/brief or gain Greg/presenter roles. This context uses the same resource authorisation boundary. Replacing demo identity with sanctioned BMW identity/roles does not change route consumers.

FUCQ-84 implements this port in `server/gcsp/identity/index.js`. Inject the opened FUCQ-81 repository, `PolicyService`, trusted `currentRun()` returning `{ environmentId, runId }`, and `sessionNow()` returning a server UTC instant. The current run must already exist, be current and carry its policy version. FUCQ-85 owns creating/resetting that run; identity never invents a fallback run or memory provider. `seedPrincipals()` idempotently inserts the configured fictional people into `employees` and employee slots into `entitlement_slots` within that run. Slot/employee occupying capacity initially uses the existing `hold.employee.maxActive` assumption. FUCQ-65 may enrich supplied employee/contract context through its own authorised boundary.

The additional canonical assumptions in `server/gcsp/policy/seed-v1.json`, obtained only through `PolicyService`, are:

| Key | Value and provenance |
|---|---|
| `identity.demo.principals` | Explicit fictional Paula, Alex and Sam employees with company/scheme/grade/slot; Greg; presenter. Assumed demo mapping, 5 November 2026. First names are labelled scenario roles, without real surnames, contact details or licence data. Employee grades are validated against `eligibility.context.mapping`, preserving the separate FS&UK and RR&Production schemes. |
| `identity.session.durationSeconds` | 14,400 seconds, assumed four-hour setup/demonstration lifetime, 5 November 2026. New sessions read this policy value; persisted expiries remain fixed. |
| `identity.session.clock` | `server-wall-clock`, assumed 5 November 2026. Injected server security time is independent of the accelerated/resettable domain clock; expiry is inclusive. |
| `identity.session.sameSite` | `None`, assumed 5 November 2026 for the separate HLD frontend/backend origins. Requires Secure and exact configured-origin credentialed CORS. |

Trusted backend setup calls `createPresenterSession(commandId)` and delivers its `value.setCookie` array through the HTTP response. This is a server composition operation, with no public password-to-presenter bootstrap route. Deployment/presenter setup must arrange that initial trusted cookie; neither the shared password nor a browser principal ID creates it. Bootstrap issues separate `gcsp_presenter` control and `gcsp_session` acting cookies. Both are HttpOnly, Secure by default, policy-selected `SameSite=None`, scoped to `/api/gcsp` and fixed server expiry. This supports the HLD's separate Render static-site and backend origins. `SameSite=None` refuses issuance if Secure is disabled; a local HTTP composition needs an explicit alternate policy selection (`Strict` or `Lax`), never a browser flag. Browser restrictions on third-party cookies still apply and deployment must smoke-test its actual origins. Sessions store a SHA-256 hash, never the credential; command receipts likewise contain no cookie. A repeated issuance command refuses with `conflict` because the backend cannot recover a lost raw cookie; issue with a fresh command ID.

The acting cookie has only the selected person's identity. `Context.roles` always contains only that person's roles: acting as Paula cannot publish policy, request Greg's order or invoke presenter reset/ticks. Switching additionally resolves the separate `gcsp_presenter` cookie with `purpose: 'presenter-control'`; an employee acting cookie alone cannot switch or acquire Greg's powers by changing a principal ID. Presenter control remains available while an employee is selected, without adding presenter permissions to their acting context. Frozen contexts are adapter-owned, and copying browser JSON cannot forge an accepted context. All guards recheck the current run and server expiry.

`buildServer({ gcspIdentity, gcspRoutes })` mounts the shared context boundary for context-bound GCSP routes after the existing `DEMO_ACCESS_KEY` / `isAuthorized` gate. Missing adapter configuration returns `unavailable`; there is no implicit principal even when local shared-key gating is disabled. `GET /api/gcsp/context` reads the safe context, plus an envelope boolean `presenterControl` saying only whether a `gcsp_presenter` cookie came with the request (FUCQ-261: the presenter strip skips its controls read when it is `false`, so a plain employee session logs no 403; presenter routes still check authority); `POST /api/gcsp/session/switch` accepts only `{ principalId, commandId }`, requires a presenter-controlled session and returns the new context with its credential only in `Set-Cookie`. These responses are `Cache-Control: no-store`. Browser context fields in query/body are rejected, identity headers are ignored, and URL session/token inputs are rejected. GCSP credentialed CORS accepts only exact frontend origins in trusted `gcspAllowedOrigins` or comma-separated backend `GCSP_ALLOWED_ORIGINS`; no wildcard or URL path is accepted. Unsafe GCSP methods additionally require a present, exactly allowed Origin before any command runs, including when the local shared-key gate is disabled; disallowed, `null` and missing command origins fail closed. Originless reads remain available to trusted server/native clients. This is server-side CSRF protection, not just a browser response-read restriction. Configure the actual frontend origin and send browser requests with `credentials: 'include'` plus the existing access-key header when enabled. GCSP OPTIONS performs only the origin/preflight check; other GCSP requests still pass the shared gate before session resolution. Existing retail routes, health and retail OPTIONS retain their contracts.

Registered consumers use `{ method, path, role?, resource?, action?, handle }`; `handle({ context, body, searchParams, identity })` receives the same server-resolved context after any declared role/resource guard. `resource` returns a run-bound repository reference; the adapter reads persisted ownership, permits only that employee's brief/hold/offer and refuses another employee or run without returning its details. Resource command references retain explicit run identity so an old object cannot silently target a new run. Operation stories register Greg (`role: 'greg'`) or reset/tick (`role: 'presenter'`) guards when implementing those operations; FUCQ-84 tests these boundaries with inert probe handlers and implements none of their operations.

The HTTP identity mapping is `missing-session` / `unknown-session` / `expired-session` → 401, `forbidden` → 403, `unknown-principal` / `not-found` → 404, `stale-run` / `conflict` → 409, `invalid` → 400 and `unavailable` → 503. Presentation evidence is `server/test/fixtures/gcsp-identity-outcomes.json`, asserted by `server/test/gcsp-identity.test.js`. No screen/component changes or screenshots are required. A later sanctioned BMW adapter implements the same four consumer methods and returns the same server-owned context without changing the registered routes; trusted demo bootstrap is not part of the consumer port. Offer-link access remains separate.

### DemoClock · FUCQ-85

| Method | Input | Outcome/value |
|---|---|---|
| `now(context)` | Resolved run | `ok { now, runId, clockVersion }`, or stale-run/unavailable. Services inject this instead of calling `Date.now()` for domain time. |
| `advance(presenterContext, command)` | `commandId`, expected clock version, exactly one of positive `bySeconds` or future `to` | `ok` new time/version; stale-version/invalid/forbidden/unavailable. No backward move; reset is separate. |
| `registerHandler(descriptor)` | Trusted startup registration `{ handlerId, stage, handle }` | `ok` registry entry, or `invalid` duplicate/unknown stage. Fixed recorded ordering as above. Not a public employee operation. |
| `tick(presenterContext, command)` | `eventId`, input digest and expected clock version | `ok { tickId, now, handlerOrder, outcomes }`, original result on replay; pending handler outcome is visible, unavailable never presented as complete. Tick uses current time; `advance` followed by `tick` is explicit. |
| `reconcileStartup(environmentId)` | Trusted backend startup/current run | Run registered reconciliation once, same stable operation IDs; report resolved/pending/unavailable work, no new release or time advance. |
| `reset(presenterContext, command)` | `commandId`, `scenarioVersion`, `fixtureVersion`, `expectedRunId`, integer `expectedRunVersion` | `ok { previousRunId, runId, now, versions }`; new run, regenerated stock IDs and employee state, unchanged immutable corpus. Old command replay returns its original outcome without reactivating the old run. |
| `readState(presenterContext)` | Resolved presenter | `ok { runId, now, clockVersion, runVersion, versions, lastTick }`; role/run refusal or unavailable. |

`advance` and `tick` being separate, handler stage names, and monotonically forward time are assumptions `clock.commands.v1` and `clock.handler.order.v1`; later presenter UI can compose them while preserving idempotency. Reset is synthetic-environment-only and cannot reset an operational provider. Old offers/outbox jobs return stale/refused or recorded no-op and cannot act on the new run.

### DemoClock implementation and presenter binding · FUCQ-85

`server/gcsp/clock/index.js` exports `DemoClock`, `createDemoClock(options)` and trusted `createDemoRuntime(options)`. Supply an **opened** repository, PolicyService, explicit `environmentId`, `environmentKind: 'synthetic'`, `policyAsOf`, bootstrap `commandId` and injected security `sessionNow()`. The runtime returns `ok { clock, identity }`; a retained current run is reopened only with a valid persisted clock and matching scenario/fixture/inventory metadata, otherwise it returns unavailable without altering that run. If no current run exists, one initial run is seeded. DemoIdentity's existing `currentRun()` dependency reads `repository.currentRun(environmentId)`, so identity and clock use one persisted authority. No memory provider, environment or initial clock is inferred from missing deployment configuration. An operational environment is refused before seeding/reset. Live PostgreSQL execution remains an explicit unset-`GCSP_DATABASE_URL` skip in local evidence.

The fixture builder `server/gcsp/fixtures/scenario-v1.js` reads `clock.scenario.v1`, `clock.commands.v1` and `clock.handler.order.v1` **only through PolicyService**. Those entries carry units, assumed status, basis, source/date and policy version in the canonical seed. `clock.scenario.v1` currently supplies the small `gcsp-clock-scenario-v1` / `gcsp-clock-fixtures-v1` fixture: 5 November 2026 at 09:00 UTC, named `release` and `expiry` cues, explicit allocation bounds and two labelled fictional configuration references. This proves the mechanics; FUCQ-77/78 owns real constructible corpus/stock publication. It does not claim these reference records are real BMW configurations. Identity people and slot capacity reuse `identity.demo.principals`, `eligibility.context.mapping` and `hold.employee.maxActive`. There is no second employee fixture/default table.

Reset reuses FUCQ-53's whole-inventory allocator and exact UUID-v4/seven-digit order-number formats, with no VIN on stock. The persisted `runs.versions.syntheticIdentityInventory` retains its revision/digest plus an additive immutable `snapshot` of the allocator inventory needed to allocate across historical runs. Public projections omit that snapshot. A bounded retry using the existing allocator attempt policy prevents the same fixture car retaining its previous display number; exhaustion returns unavailable before the repository transition. Corpus/configuration references and images are never written. Existing run identifiers/rows remain stable; reset changes only the prior run's current/status/version metadata and adds a replacement. Fixture failure, stale run/version or concurrent reset cannot partly seed a run. A changed/missing inventory revision is unavailable rather than an invented empty inventory.

Register each `{ handlerId, stage, handle }` before creating the server/starting ticks. IDs are stable lower-case letters/digits/hyphens; duplicate IDs, unknown stages and late registration are invalid. Stage order comes from `clock.handler.order.v1`, then ordinal handler-ID order within each stage. Each stored tick records its actual order and `missingStages`; no later release, expiry, allocation or mail business capability is simulated. `tick` accepts `{ eventId, expectedClockVersion, inputDigest }`; its clock instant/version is fixed at event creation. Reusing an ID with changed input is conflict. The public outcome includes `runId`, `tickId`, `eventId`, `now`, `clockVersion`, `kind`, `handlerOrder`, `missingStages`, `outcomes` and `state: completed|pending`. An interrupted event returns unavailable and remains inspectable/retryable with the same input; completed handler receipts and original transaction outcomes survive reopening.

A handler receives `{ context, eventId, tickId, now, clockVersion, operationId, transaction(work) }`. It runs **outside** a clock-owned transaction, so it can call its service/repository without nesting/deadlocking. The scoped helper commits local work under one stable repository command ID; after a crash between committed work and the handler receipt, retry reuses that original command outcome. The registry stores each handler receipt and tick progress atomically. A handler must return `ok { value }` or a complete persisted `pending { operationId, operationType, lastKnownState }`. Handler services own their external-operation protocol: persist intent first, use the pending operation/job's stable ID for provider retries, and reconcile definitive acknowledgement in their own transaction. Never put arbitrary network effects inside `transaction(work)`. The registry itself contacts no operational provider and sends no email. Read/command consumers recheck current run before acting, including old job/offer references.

`buildServer({ gcspClock: clock, gcspIdentity: identity, gcspRecommendations?, gcspAllowedOrigins })` registers the presenter endpoints below and immediately starts one `reconcileStartup()` promise without a browser. `server.gcspStartup` reports that outcome; GCSP requests await it. Startup runs only the policy's existing expiry/reconciliation stages, never advances time or manufactures a release. Each backend instance starts at most once; a later backend startup gets a new event while handler services retain pending-operation IDs. Missing handlers and pending/unavailable results remain visible. There is no unattended runner. When employee recommendations are supplied, server composition injects this same `clock` as their `time` port. Absent trusted composition continues to return unavailable.

| Endpoint | Command/result |
|---|---|
| `GET /api/gcsp/presenter/clock` | Current run/time/versions and last tick, no query selectors. |
| `POST /api/gcsp/presenter/clock/advance` | `commandId`, string `expectedClockVersion`, exactly one of positive integer `bySeconds` or `to` (configured name/UTC ISO instant); original result on replay. |
| `POST /api/gcsp/presenter/clock/tick` | `eventId`, string `expectedClockVersion`, SHA-256 `inputDigest`; advance and tick remain separate. |
| `POST /api/gcsp/presenter/clock/reset` | Exact current run/version and scenario/fixture versions from read-back, plus `commandId`; original reset result on replay. |

Every endpoint uses the shared access gate, exact-Origin/CSRF checks, no-store responses and FUCQ-84's **presenter control cookie**, independently of the acting employee. Browser principal/role/run authority remains forbidden. Reset issues fresh HttpOnly/Secure presenter/acting cookies for its new current run; raw credentials never enter JSON or receipts. If cookie issuance fails after a committed reset, the successful result explicitly reports `presenterSession.status: unavailable` and asks for trusted backend session bootstrap, without pretending the reset rolled back. The reset route alone can authenticate the **hashed, unexpired** historical presenter cookie for an already-stored reset receipt; changing its command/input or using it for another operation is refused. Replaying an earlier reset cannot issue a credential into a subsequent run. Backend history remains readable through trusted repository contexts; offer access/decisions/outbox commands remain current-run guarded.

Domain time is only `clockInstant`/`clockVersion` from this port. Identity session expiry uses its existing injected wall-clock security authority (`identity.session.clock`), which a presenter cannot extend by slowing/resetting domain time. Repository `createdAt`/`updatedAt` and deployment migration timestamps remain storage/transport metadata, not expiry, policy-effective or employee-evaluation time. Timestamp construction from supplied instants is not a second time source. The backend fixture `server/test/fixtures/gcsp-clock-outcomes.json` and `gcsp-clock-reset.test.js` record actual read/advance/tick/reset/stale shapes, durable retry, concurrent/reset rollback and old offer/decision/job refusals. No screen or component changes; the supplied shell/Used Cars visual references remain binding for FUCQ-75's later controls.

### VehicleEvidenceLookup · FUCQ-55

Source checkpoint, 5 November 2026: this additive contract and server composition are authored. The exact tiny FUCQ-54 candidate is packaged as a selected local store under a separately admitted offline-publisher chunk; its [receipt](evidence/fucq55/packaged-reference.json) pins the two configurations/one current-car VIN, selection and provenance. Route tests, installs and integrated validation remain held. See [the lookup contract](vehicle-evidence-lookup.md) for detailed fields, recovery and planned checks. No passing-route or complete-story claim is made at this checkpoint.

`createVehicleEvidenceLookup({ registry, repository }).resolve({ kind, id, expected? }, { context? })` is a read-only same-process port. The existing FUCQ-54 immutable registry resolves `configuration` and delivered/current-car `vin`; the existing TransactionRepository resolves exact `stock` by UUIDv4 `orderUuid` in trusted current-run context, then the registry supplies its immutable configuration facts. `orderNumber` is display-only. The row's current run, UUID, configuration, snapshot and digest must agree; stock returns no invented VIN. Reset never regenerates the immutable corpus or delivered/current VIN associations.

The HTTP wrapper is `GET /api/gcsp/vehicle-evidence/{configurations|stock|vins}/:id`. Configuration IDs are canonical standard padded Base64 of `vgModelCode:UPPERCASE,SORTED,CODES`; the raw route is split before one segment is URL-decoded. Lower-case, unsorted, duplicate or unpadded forms are invalid, not aliases. Stock UUIDs are canonical lower-case v4 strings. Only VIN inputs receive outer trim and ASCII uppercase; exactly 17 permitted characters are required. Unknown VINs acquire no inferred US profile/checksum/year rule. Trusted in-process `expected` constraints can pin configuration, market, body, profile or snapshot; the browser cannot set them.

Envelope `contractVersion: 1.0.0`, `schemaVersion: 1`, provider `local-vehicle-evidence`: `complete`/`partial` map to HTTP 200; `invalid-input`, `not-found`, `source-unavailable`, `unsupported` and `identity-mismatch` map to 400, 404, 503, 422 and 409. Requested/resolved identity and dataset/origin/version provenance remain separate from source requested/resolved catalogue context. Description and technical evidence retain per-field unknowns, definition/units, observed/catalogue versus physical dates, selected/available/verified-fitted distinctions and synthetic/representative-image labels. A catalogue cannot establish physical fitting; absent images stay unknown. Errors carry safe actionable messages without reflecting arbitrary identifiers or provider exceptions.

`buildServer({ gcspVehicleEvidence: { lookup, resolveContext }, gcspIdentity })` wraps the same port behind the existing `X-Access-Key` shared gate. Configuration/VIN evidence reads require no invented acting principal; stock additionally resolves the existing server-owned session or injected trusted current-run context. Explicit configured-origin/no-store boundaries apply. The default local read wrapper accepts an operator-configured root and repository; requests expose no source selector, writer, generator or live-provider fallback. `npm run server:gcsp-offline` uses the same backend entry, suppressing unrelated live stock/dealer/geocode/colour startup warmers. Ordinary entry behavior remains compatible. No new policy key, inventory, database, dependency or service is introduced.

FUCQ-57 adds `lookup.classifyRequest(request, { context })` and independent registry `classifyConfiguration(configurationId)` without changing the lookup envelope. Configured FUCQ-56 consumers require this server-owned classification before every allowed offline-provider attempt and recheck successful immutable configuration/vehicle bindings afterward. VIN/configuration history is read from the persisted publication inventory; stock uses the whole validated FUCQ-53 inventory snapshot, revision/digest and exact current-run stock UUID. Missing/corrupt authority fails unavailable, stale/non-stock identity fails mismatch, and a closed available-corpus miss never becomes real-VIN permission. Only server-selected `lookup`/`alternate-offline` providers exist; alternate construction supplies `identityLookup` explicitly. FUCQ-43's existing independent real-lookup guard remains required before any future key/content/decoder boundary. The [offline proof and run instructions](synthetic-vin-service.md#fucq-57-offline-routing-and-five-wmi-proof) document the bounded five-WMI evidence, separate actual HTTP parity and reset/history protections; this adds no screen, live integration or policy key.

## Captured notifications · FUCQ-93

FUCQ-93 adds the [captured outbox contract](captured-outbox.md): `NotificationDispatcher` consumes committed jobs through the default `CapturedTransport`, storing the fictional rendered message under the existing `notification_outbox.outcome.message`. Trusted `buildServer` composition starts `gcspNotify` before clock startup; its `captured-outbox` handler uses the existing `outbox-dispatch` tick stage. Repository `afterCommit(observer)` runs outside the committed provider transaction, isolates observer failures and excludes notification bookkeeping from recursive drains. Reset atomically marks prior-run unsent jobs `stale`; sent captured history remains readable. The single policy key `notify.delivery.v1` controls attempt budget and exponential demo-clock backoff. No stock, hold, offer or allocation/priority state is changed by delivery, and no real mail, token producer or presenter viewer is supplied here.

FUCQ-97 adds the presenter-only route `GET /api/gcsp/presenter/outbox` (`createOutboxRoutes`, composed as `gcspOutbox: { repository }`) and the `<gcsp-outbox>` viewer; see [presenter-outbox-contract.md](presenter-outbox-contract.md).

## Offer read: ordering handoff and selection · FUCQ-108

The safe offer DTO (`OfferAccessService.read`, [offer-access-contract.md](offer-access-contract.md)) gains two additive, backend-only presentation fields, both `null` outside their state:

- `handoff`, only while `accept` would be offered: `{ termsVersion, termsDigest, wording, fictional: true, mode: 'new'|'replacement', declarations: [{ id, label }], contact: { phone, email } | null, returnCar: { model, contractEndDate, currentOdometer: { value, unit } | null } | null, blocker }`. Terms come from `SchemeOrderTerms` at the run's policy version and clock; `declarations` are those whose `appliesTo` is `all` or the mode; `termsDigest` and the declaration ids are what accept must echo. `blocker` is `null`, `contact-required`, `driver-review-required`, `return-data-required` or `ordering-terms-unavailable` (terms, digest, wording null and declarations empty); a blocker removes `accept` from `availableActions`.
- `selection`, only on an accepted offer with a stored `selection-order` operation: `{ schemaVersion: 1, selectionState: 'acknowledged'|'handoff-pending'|'handoff-failed', approved: false, current, stages: [{ name, state }], orderNumber }`. It is `selectionProgress` of the operation row, so stage names are the pinned target names (`selection received`, then `ordering.approvalStages.v1`, HR only when configured); `state` is `complete`, `waiting`, `not-started`, `pending` or `failed`. `approved` is always false.

Both reads join the read's freshness re-check. The block (`blocks/gcsp/offer/`) fails closed on malformed values and sends `termsDigest` and `declarations` with accept. No table, migration or policy key changes.

## Atomic buddy hold producer · FUCQ-100 checkpoint

The immutable quote additively pins `eligibility.currentCarComparison` from the unique current contract
already linked to the authenticated employee/slot/scheme. It contains INTERNAL contract/source/revision
binding and a separately allowlisted display model, dated provenance and explicit unknown comparisons.
No current VIN/configuration/specification or points are inferred from the model. Public access projects
the display only; `comparisonAvailable:false` preserves the actual source gap and FUCQ-105's unfinished
comparison acceptance. Both local and remote producers reuse this quote. [Shape and proof](buddy-current-car-comparison.md):
19projector/security +193fresh affected boundaries, no skips;35clean resource manifests.

Remote mode requires `execute(operation)` and `reconcile(operation)`. A genuinely authenticated
allocation first persists the quote, shared claim-pending hold/claim and a `buddy-claim` operation;
its original command result stays `pending`. Only a matching confirmed claim with freshly valid
authority, consent, brief, visibility, facts, policy, terms and original deadline creates the active
offer and one outbox job. Unknown outcomes retain exclusion. Later drives reconcile before retry;
only a matching authoritative not-found permits another execute. Invalid/expired confirmation and
active remote expiry create a bound `buddy-release`; exclusion stays until matching confirmed release.
`BuddyHoldService.start()` registers private expiry and `buddy-pending-operations` at the canonical
`pending-reconciliation` stage. Startup reads original durable intent without creating an employee
session. `readOperation(context, { operationId })` is a same-employee/entitlement/run authenticated
read with safe operation/hold/offer/server-time projections and snapshot checks. The paused allocator
still needs to adopt that read; original command replay never changes from pending to offered.
Owned module proof:49remote protocol +142affected boundaries, no skips; central composition remains
separate. [Implementation and evidence](buddy-remote-plan.md) retain the source boundaries and gates.

Offer links add the public `runId` query coordinate beside `offerId`, so FUCQ-102 can look up one
run-scoped hash and distinguish authentic historical links after verifying the full environment/run/offer
binding. The opaque token remains only in the URL fragment. Query coordinates grant no authority;
the server supplies the trusted environment. Links remain relative to the separately configured landing
origin. No hash scheme or token lifetime changes. Dedicated coordinate/custody/binding checks:4/4.

The additive [buddy producer contract](buddy-holds.md) records the exact allocation-candidate revisions,
transaction-bound BriefService revalidation, shared conditional claim, pinned quote/offer/outbox shape and
hashed environment/run/offer token binding. The current independent slice accepts a real trusted employee
context and explicit local-synthetic authority. `tryClaim` accepts FUCQ-96's published candidate and seven
revision pins, then re-evaluates its quote against stored authority. Renewal derives from brief, slot,
then employee and remains on both hold and claim. Automatic outbox insert receipts omit only the link;
same-digest replay reconstructs the exact original result from original insert input, including after CAS.
Generic receipts retain their contract. Downstream notification attempt/failure receipts now retain only
safe descriptors/state. Dispatch re-reads the durable job and checks its exact attempt and snapshot
before transport and acknowledgement/failure bookkeeping; obsolete work preserves newer state.
Captured token-bearing rendering remains in the outbox row. Exact published FUCQ-96 source invocation
now passes isolated real-service allocation/replay and genuine stale-stock fallback checks. Backend
worker/startup composition, remote reconciliation and completed FUCQ-66 service integration
remain outstanding. No migration, central server
registration or screen is added.

`BuddyHoldService.start()` independently registers private `buddy-expiry` work for real ticks and
backend startup. At the policy's inclusive deadline, aligned active local buddy hold/claim/offer rows
expire together with restored released-stock flags and a durable per-hold expiry receipt. Pending,
selected, remote-shaped, manual and inconsistent authority stays excluded. Original allocation and
expiry replay outcomes remain historical; expiry creates no decline or priority. Central registration
and remote release/reconciliation are not supplied by this local checkpoint.

FUCQ-100's separately granted internal calculation seam exports
`createStoredSubjectRecommendationEvaluator({ provider, policy, time })` from the recommendation module.
Its `evaluate(subject, confirmedBrief)` accepts exactly the seven server-owned run/environment/employee/
company/scheme/grade/policy fields, with no roles/session/write authority. It shares the public consumer's
calculation kernel, freezes the subject passed to provider/time and preserves source/run/policy binding.
The public recommendation/preview service object and employee guards are unchanged. Only a private
previously authorised-intent worker may supply fresh repository-derived inputs; this read-only factory
does not replace current authority, consent, pause, visibility, brief or source validation before writes.

### Configured mail delivery · FUCQ-98

`createMailTransport({ repository, env, fetchImpl?, wallNow?, timeoutMs? })` is a trusted backend factory. Absent/empty `GCSP_MAIL_TRANSPORT` retains `CapturedTransport`; explicit `brevo` selects the sole HTTP provider. Invalid configured settings fail safely with capture and no network. `NotificationDispatcher` accepts trusted `mail` options, and `createGcspRuntime` composes it plus the existing presenter outbox. Shutdown awaits the active bounded drain before repository closure. No repository interface, SQL schema or policy key changes.

The additive private `notification_outbox.outcome.provider` shape is `{ name: 'brevo', idempotencyKey, firstAttemptAt, recipientEmail, state: 'pending'|'unconfirmed'|'confirmed', messageId?, acknowledgedAt? }`. A UUID, pinned recipient and the captured message are committed before the first network request. Confirmed IDs are committed through CAS and recovered without another send, including after offer expiry, while retaining the current-run guard. Provider timestamps use wall time; attempt scheduling retains DemoClock and `notify.delivery.v1`. Without a confirmed ID, replay stops at the 30-minute provider window with `provider-window-expired`. `duplicate_parameter` alone is not confirmation.

Provider state, idempotency UUID, API key and configured sender stay backend-only. Existing presenter projection retains fictional recipient identity and captured message fields without returning `outcome.provider`; diagnostics use fixed safe codes. Existing offer-link access/run binding remains owned by the offer producer and FUCQ-102. See [email-transport.md](email-transport.md) for configuration, failures and the separate deliberate live-send gate. The captured demonstration does not depend on Brevo.

**Employee delivery setting, Gary, 11 November 2026:** the employee JSON record adds optional
`deliveryEmail` and `deliveryEmailVersion`, separately from generated sign-in `email`. Authenticated
employee GET/POST `/api/gcsp/manual/notification-email` projects only `{deliveryEmail, version}` for
the session's employee. POST accepts exactly `{commandId, expectedVersion, deliveryEmail}`; null
clears, a valid address sets, command replay is idempotent, and stale versions refuse. No browser
employee/recipient selectors are allowed. UI: Your Cars → Your details → Notification email.
General identity projections omit both fields. Atomic reset copies them only to a matching
employeeId/principalId in the same environment's next run. Missing/invalid email refuses configured
delivery before network. `GCSP_MAIL_RECIPIENTS` is ignored. Retries retain their pinned address;
legacy unconfirmed provider attempts lacking one refuse `provider-unconfirmed`.

## Owned renewal-risk cases · FUCQ-112

`createRenewalCaseService({ repository, policy, clock, identity })` supplies `readHelp(context)`, `readOwn(context, { caseId? })`, `requestHelp(context, { commandId, reason })`, `list(context)`, `update(context, command)` and `start()`. Help and case reads are side-effect free. Employee methods require the trusted employee context; Greg/presenter may list and update the current run as the scheme-team owner. A request opens one active case for the actual employee renewal; another request appends its reason/history to that case. Command replay returns its original outcome. Missing renewal identity returns actionable `renewal-context-required`; an unknown actual contract end remains `renewalDeadline: null, renewalDeadlineState: needs-confirmation` and cannot invent a deadline trigger or an extension date.

The additive `renewal_cases` row contains `{ caseId, runId, employeeId, renewalId, owner: { role, name }, status, reason, trigger, nextAction, dueAt, openedAt, lastUpdatedAt, renewalDeadline, renewalDeadlineState, policyVersion, history, remedy, fictional }` plus repository metadata. History records the DemoClock instant, actor ID/role, status, reason, trigger where applicable, next action, due time and remedy. SQL migration `0003_renewal_cases.sql` and the memory contract enforce scoped uniqueness for active `open`, `in-progress` and `remedy-proposed` cases. `0002` remains reserved for policy tables. Owner updates require `{ commandId, caseId, expectedVersion, status, reason, nextAction, dueAt, remedy? }`; dueAt is a future UTC DemoClock instant. A move to `resolved` or `closed` omits `nextAction` and `dueAt` (supplying either is refused) and stores both as null on the case and its history entry, so the case shows neither (FUCQ-266, ruled 30 Nov 2026). Valid moves are open → in-progress/closed; in-progress → remedy-proposed/resolved/closed; remedy-proposed → in-progress/resolved/closed; resolved → closed. Closed cases cannot be revived.

All nine canonical keys below are dated **5 November 2026** (`renewalCase.lifecycle.exceptionCopy` **9 November 2026**), retain `status: assumed`, unit, basis and source through PolicyService, and are revisable demo assumptions rather than verified BMW policy. Missing or malformed policy returns unavailable without local defaults.

| Key | Initial value and unit |
|---|---|
| `renewalCase.deadline.enabled` | true; boolean |
| `renewalCase.deadline.withinDays` | 14; calendar days |
| `renewalCase.lifecycle.enabled` | true; boolean |
| `renewalCase.lifecycle.eventTypes` | approval-declined, appointment-no-show, return-missed; event type keys |
| `renewalCase.lifecycle.exceptionCopy` | `return-missed` ("Missed return of current car"), `appointment-no-show` ("Missed handover appointment") and `approval-declined` ("Order approval declined"), each with its reason (FUCQ-262); trigger label and reason by event type key |
| `renewalCase.selection.eventTypes` | selection-acknowledged; event type keys |
| `renewalCase.owner.role` | scheme-team; role |
| `renewalCase.response.dueHours` | 24; hours, a review target rather than a service-level agreement |
| `renewalCase.extension.permitted` | false; boolean |

FUCQ-259: a lifecycle trigger whose event type has an `exceptionCopy` entry stores that `label` on the trigger and uses its `reason`; any other type keeps the general reason and no label. FUCQ-262 adds entries for handover no-show and approval-declined, so only an unlisted type keeps the general reason. Label and reason are snapshots taken when the case opens, like the reason in its history; cases and receipts stored earlier are not relabelled. The views show `trigger.label` when supplied.

`start()` registers `renewal-risk-cases` in the existing `pending-reconciliation` clock stage. A presenter tick evaluates the keyed deadline/no-acknowledged-selection rule and keyed lifecycle exceptions. Existing `event_receipts` are eligible only when completed with `outcome.status = ok` and `outcome.value = { employeeId, renewalId, orderUuid, occurredAt }` matching the renewal, with a nonfuture UTC instant. Selection acknowledgement suppresses only the deadline rule. Durable `renewal-case-trigger` receipts deduplicate each source; no approval/appointment producer or unattended scheduler is introduced. A selected, valid lifecycle exception for another renewal owned by the same employee (matching slot where `entitlementSlotId` is supplied) opens or updates no case. The tick records one keyed `renewal-case-trigger` receipt, event type `renewal-case-unsupported-renewal`, `outcome.status` invalid, code `renewal-not-supported`, and reports `unsupported` in its result. Unowned, null, foreign-employee, unselected and invalid renewals are still ignored. Receipts persisted before this rule are handled on the next tick.

Remedy types are `alternative-car` with exact `orderUuid` and a server-derived optional `carName` (from the checked snapshot display name, never client input), `preference-relaxation` with decline ID/prior brief version/one preference path/value, `later-release` with future `releaseAt` and source, `manual-decision` with decision text, and policy-permitted `contract-extension` with `until` after the known actual contract end. Alternative cars must be currently available and unoccupied, with persisted exact candidate facts, a confirmed brief and the existing FUCQ-29 eligibility, points, essential and timing gates. Unknown charging remains unknown. A preference proposal changes no brief. Resolution verifies the actual persisted FUCQ-91 `postDeclineChange`, matching decline, prior version, path/value and employee confirmation, while preserving all essentials; browser or scheme-team confirmation fields cannot approve it. A case never changes allocation inputs, tie-breaks, holds, eligibility or allowance, and gives no recovery priority.

Every opening, repeat request and owner update writes its `renewal-case-update` version-1 outbox job in the same repository transaction; outbox failure rolls back the case/history. The stable key `case:<caseId>:update:<caseVersion>` and committed `payload.caseUpdate` snapshot feed an isolated escaped captured renderer. Existing transport retry, acknowledgement and reset-stale semantics remain authoritative. Notification delivery grants no case or allocation authority.

`buildServer({ gcspIdentity, gcspClock, gcspCases, gcspNotify, gcspAllowedOrigins })` composes `GET /api/gcsp/help`, `GET/POST /api/gcsp/cases`, `GET /api/gcsp/scheme-team/cases` and `POST /api/gcsp/scheme-team/cases/update`. Only the own-case GET accepts `caseId`; other query selectors are invalid. These routes discard top-level browser identity/run overrides and retain shared gate, Origin/CSRF, no-store, trusted context and current-run guards. Startup registers the case handler before notification/clock reconciliation. Missing composition is unavailable.

The asserted response projection is `server/test/fixtures/gcsp-renewal-case-outcomes.json`: ownership, next action, UTC calendar deadline versus DemoClock instants, explicit unknown dates, fictional facts, all dated assumptions and actionable refusal states. This backend-only story adds no screen or component; screenshots are inapplicable. Future help/case screens remain bound by [experience quality](experience-quality.md), [the agreed visual reference](screens/README.md) and `COMPONENTS.md`. Memory contracts and SQL-driver doubles provide local evidence; native PostgreSQL, live lifecycle producers, real mail and canonical draw.io rendering remain unverified.

### Feasible remedy reads · FUCQ-122

`readOptions(context, { caseId })` and `GET /api/gcsp/scheme-team/cases/options?caseId=...` require the trusted current-run Greg or presenter context. The side-effect-free result is `{ case, nextStatuses, asOf, policyVersion, automaticRecoveryPriority: false, options }`; `nextStatuses` lists the server's permitted next case statuses. Both owner `list` cases and the options case add `employeeName` from the current-run employee record, falling back explicitly to `employeeId` when no name is supplied; an employee-source failure propagates. `asOf` is the exact UTC DemoClock instant. Opening these options creates no command receipt, case update, brief change, notification, hold, claim or allocation. The options are evidence for a scheme-team decision, never a car or priority promise; the existing update command revalidates every remedy.

`options.alternativeCars = { available, items, reason?, needsConfirmation }` contains `{ type: alternative-car, orderUuid, configurationId, snapshot }` for currently available exact cars only. `needsConfirmation` (FUCQ-258) lists the same shape plus `unknowns` (gate codes) for an otherwise unblocked car whose only unknowns are answers the employee gives in their brief, currently `charging-unconfirmed`; these are never remedies and the update command still refuses them. Any other unknown still fails the whole read. The same remedy validator and FUCQ-29 evaluation apply employee eligibility, allowance/points, provider and confirmed-brief essentials, charging and timing; occupied holds/claims and unsuitable cars are excluded. Missing repository, policy or exact candidate facts return explicit failure rather than a false empty result.

`options.preferenceRelaxations = { available, items, reason? }` contains editable single-preference inputs `{ type: preference-relaxation, decisionId, expectedBriefVersion, path, before, valueType, values? , minimum?, maximum?, unit }`. Entries come only from the current confirmed brief and the current PolicyService `employee.recommendation.v1` registry, with slider bounds from `brief.slider.minimum`/`maximum`. They require an actual employee decline linked to confirmed brief history that has not already supplied a post-decline change. Enum choices omit the current value. These are editable choices, not inferred preference changes or a guarantee that a change creates a suitable car. Employee confirmation still uses `BriefService.changeAfterDecline`; essentials, allowance and importance remain unchanged. Employee `readOwn` adds `case.relaxation = { currentBriefVersion, before, applicable, confirmed }` only when a relaxation is proposed, so confirmation can display the present value and refuse an outdated proposal. `confirmed` is read-only proof of the current persisted BriefService post-decline change, using the same principal/time, one-version, unchanged-essentials check as remedy validation; a confirmed change does not resolve the case.

`options.laterRelease = { available, items, reason? }` supplies `{ type: later-release, releaseAt, source }` only from an already persisted case remedy/history with a reviewed source and a still-future UTC instant. With no such evidence it explicitly reports unavailable; it invents no release date or plan registry. `options.manualDecision = { available: true, type: manual-decision, requiresDecision: true }` requires decision text on submission. `options.contractExtension = { available, type: contract-extension, contractEndDate, requiresUntil: true, reason? }` is available only when canonical `renewalCase.extension.permitted` is true and the actual contract end is known. `contractEndDate` retains its UTC calendar-date representation; the decision must supply a future extension date after it.

This backend projection adds no rendered surface or component. Its consumer remains bound by the shell screenshots, reviewed FUCQ-64 body revision `a7fc178`, shared Density tokens, Greg's denser operational treatment and the FUCQ-122 screen acceptance. Scoped real in-process memory repository, PolicyService, DemoClock, identity and BriefService checks cover this boundary; native PostgreSQL and live lifecycle/stock sources remain separate integration evidence.

## ManualContextService · FUCQ-65

`server/gcsp/manual-context/index.js` exposes `readAccount(context)`, `readDraft(context)`, `saveDraft(context, { commandId, expectedDraftVersion, expectedContextVersion, choices })` and `browseStock(context)`. Dependencies are the existing repository, PolicyService, DemoClock, DemoIdentityAdapter and five replaceable `read(context, { runId, asOf, policyVersion })` ports: employee/contract, driver, scheme/terms, collection rules and released stock. Results retain the shared `status` discriminant. Trusted identity supplies employee/company/grade/scheme/slot/run; client inputs grant no authority.

Account/driver envelopes carry scope, coherent `recordSetId`, source mode/reference/version/schema/effective/observed metadata and optional repository version. Local reads agree when both revisions are supplied. The adapter extends existing JSON: employee `contract.manualContext`; entitlement `contractId`/`renewalId`; stock `facts`, `release.availability` and `visibility: { companyIds, schemeIds, employeeIds: null|[] }`. No repository method/table meaning or SQL schema changes. Missing account, absent entitlement/contract, unknown/unsupported scheme, empty history and unavailable data remain distinct. Per-field editability and logical support routes are projected.

Draft choices preserve mode, old contract, trusted scheme/slot, driver, typed contract option, requested collection date/location, brand, contact, expected return mileage and bounded requirements. Current contract dates/odometer remain separate. Outcomes append to `event_receipts`, consumer `manual:draft:<employeeId>`, version event ID, command namespace `manual:<employeeId>:<commandId>`. Expected draft/context versions and local employee/slot CAS reject stale updates; identical replay preserves the original outcome. Dependent choices and changed source/policy/slot context clear exposed selection/quote references without rewriting history.

The additive assumed key `manual.context.v1` owns synthetic driver/contract/location/date/text/insurance rules. Existing points, allowance and unused top-up keys retain their meaning. Browsing consumes all FUCQ-29 decisions with empty preferences and configured licence-at-collection/grade-insurance checks, returning complete eligible exact stock without ranking or reservation. Typed facts, units and terms remain unchanged; critical unknowns request confirmation. Claims/quotes/expiry remain FUCQ-66 and rendered consumers FUCQ-67–72. Detailed payload/state/trial instructions and the diagram gap are in [manual refinement](manual-journey-refinement.md). Its compact presentation fixture is asserted against synthetic and mapped real-shaped employee reads; no live integration or screen is claimed.

`buildServer({ gcspIdentity, gcspClock, gcspManual, gcspAllowedOrigins })` exposes guarded GET account/draft/stock and POST draft under `/api/gcsp/manual`. Existing role/current-run/origin/no-store boundaries apply; query selectors and body authority overrides are invalid. Missing service composition is unavailable.

### Manual claim service binding · FUCQ-66

`ManualClaimsService` consumes that ManualContextService, the same repository, PolicyService, identity and DemoClock, plus an explicitly injected local-synthetic or remote-shaped stock-action adapter. `buildServer({ gcspManualClaims, ... })` wraps account/draft/stock access with reconciliation and exposes GET claim/quote and POST claim/review/release. Browsing supplies exact stock/draft/context/terms preconditions without reserving. Explicit claims revalidate current employee/driver/entitlement and policy gates, then atomically pin the immutable quote, paired hold/claim, stock exclusion and current-claim receipt. Existing JSON and `event_receipts` carry the draft/current/command conventions; no schema, migration, repository or active policy source is added. Draft writes reject an occupying/allocated claim transactionally; a storage-only entitlement revision does not change the semantic draft context.

The service pins the existing preview/order-review keys, progresses review once, releases before replacement and reconciles expiry on reads/commands (including retries), startup and handler `manual-claim-expiry` at `manual-expiry`. Remote intent is committed before effects; unknown acknowledgements remain pending and occupying. Only matching run/order/operation authoritative absence permits resending that operation ID. Shared HTTP maps persisted domain `pending` to 202. Current claim/quote reads retain employee/slot/run ownership and reject a concurrent torn projection. Backend-only `allocate` atomically allocates the same order/entitlement; FUCQ-71/72 still own declarations and public submission/handoff. The [complete payload, adapter and trial contract](manual-claims-contract.md) records compatibility and response fixtures. Memory/driver-double evidence does not satisfy the mandatory configured PostgreSQL persistence/process/rollback/concurrency gate; FUCQ-66 remains blocked until that proof runs. Screens and canonical diagram rendering/status remain unverified.
## Comparison inputs · FUCQ-133

`server/gcsp/comparison/generator.js` separates an explicit asynchronous read from pure generation.
`loadComparisonPolicy({ policyService, policyRead, corpus? })` resolves the active or requested retained version once,
then pins every assumption and exact grade-allowance read to it. The returned snapshot is deeply immutable.
`generateComparisonInputs(seed, snapshot, { overlay? })` performs no provider, repository, network, clock or global
random read. SHA-256 draws are addressed by seed, employee/car index and field; the generator version identifies
that algorithm. An explicit seed may be a nonempty string or safe integer; `comparison.seeds` supplies the default list.
There is no automatic job or route and no write to the live run, policy or corpus.

All entries below are in the canonical `seed-v1.json` assumptions table and read through PolicyService. Each is
`assumed`, with value, unit, basis, source/date (5 November 2026), effective date and policy version. They describe
fictional scenario inputs, not BMW cohort measurements or a verified operating policy.

| Key | Unit / purpose |
|---|---|
| `comparison.cohortSize` | Employees; requested default 1,000. |
| `comparison.seeds` | Declared seed list; default comparison-a/b/c, without selecting a winning run. |
| `comparison.startsAt` | Fixed UTC scenario origin, supplied rather than read from a clock. |
| `comparison.horizonDays` | Days in the synthetic release/renewal window. |
| `comparison.gradeDistribution` | Weighted exact company/scheme/grade contexts. Numeric monthly allowances come from canonical `getAllowance`, without a second copied allowance table. |
| `comparison.pointsAllowanceMultiplier` | Baseline 1; explicit alternative-points multiplier over those canonical allowances. |
| `comparison.renewalDays` | Inclusive uniform minimum/maximum day offsets within the horizon. |
| `comparison.needs.v1` | Weighted underlying essential templates and separate registered preference-value distributions. |
| `comparison.importanceDistribution` | Independent weighted importance distribution on the shared brief scale. |
| `comparison.briefNoise.v1` | Probability of an accurate stated preference/value-importance pair; unsupported alternatives are never invented. Essentials are preserved. |
| `comparison.accessGroups` | Weighted fictional group IDs, each with inclusive uniform access/response bounds in seconds. |
| `comparison.buddyUptake` | Participation probability, applied independently of access group and needs. |
| `comparison.carsPerEmployee` | Whole-cohort stock density, rounded once. Zero stock is permitted. |
| `comparison.modelLineMix` | Weighted mix over explicitly available configuration model lines. |
| `comparison.releaseCadence` | First release day, interval days and batch size; the final release must fit the horizon. |
| `comparison.configurationSet.v1` | Reviewed limited fixtures or pinned corpus references, with dataset/version, basis and review date. |
| `comparison.maximumGeneratedRows` | Bounded employees-plus-stock materialisation limit, checked before generation. |

The reader also retains canonical allowance provenance, `employee.recommendation.v1`, `brief.slider.minimum` /
`maximum`, the four `stock.configuration.*` signature rules and `hold.buddy.durationSeconds`. These are existing
shared contracts, not duplicate comparison defaults. A missing key/allowance, unsupported value, mixed version or
unavailable provider throws a safe `ComparisonInputError` with `code` and `key`; there is no fallback to local values.

A fixture configuration has a target Base64 `configurationId` matching its explicit VG model code, colon and sorted
factory-code list under Q13. The four **structural synthetic fixtures** use clearly fictional CMP/REF codes
and limited source model labels (`G20 Saloon|320i`, `G21 Touring|320i`, `G61 i5|i5 40` and, from FUCQ-199,
`F70 Sports Hatch|120`, the line grade `G1-6` can have). They have no observed factory
options, complete specification or constructibility/full-scheme-coverage claim. This is the permitted temporary
reviewed fixture route, not FUCQ-77 corpus publication or FUCQ-78 live stock. Their source review checks the retained
Q13 rules and the existing allocator's UUID-v4 shape; executable signature/reader evidence remains a required check.

For `kind: corpus`, the key supplies `datasetId`, `version`, `manifestDigest` and exact model-line/configuration /
snapshot references. The reader calls the existing `getConfiguration(id)` port and requires each record and active
manifest identity to match. Missing/changed/unavailable corpus records fail explicitly; they never silently switch
to fixtures. It snapshots immutable configuration/source fields, without publishing or selecting a corpus.

Output is `{ employees, stock, releaseSchedule, manifest }`, deeply immutable. Each employee has an opaque fictional
ID, exact scheme/grade context, monthly points/unit, renewal instant, `underlyingNeeds` (essential values and
preferences with independent importance), `statedBrief`, access group/delays and buddy participation. The stated
brief uses the existing read-only brief schema v1 and labels confirmed values `synthetic-stated-brief`; it does not
claim real employee confirmation or create an identity/session. Access and response delays are seconds relative to
later route events. Each car has a deterministic synthetic UUID-v4 `orderUuid`, `configurationId`, snapshot and
model-line reference (`eligibilityModelKey`), immutable descriptive configuration and explicit synthetic provenance.
It has no VIN. A release has `{ releaseId, at, orderUuids }`; each generated car occurs in exactly one release.

An overlay is an explicit map of supported comparison keys to replacement **values**, plus the existing buddy-hold
duration for a later sweep. Grade-context and configuration-source replacement require preparing a new canonical
snapshot; overlays cannot replace provenance or introduce configuration identities. Values are validated against
the same units/types/ranges before any rows are generated. No publish method is called. The manifest retains the
actual overlay and its canonical SHA-256 `overlayHash`, so object-key ordering does not change its identity. A hold
sweep changes recorded assumptions without changing the shared cohort/stock/releases.

The manifest carries `seed`, default `seeds`, `policyVersion`, `generatorVersion`, baseline `policyHash`,
`configurationHash`/source identity, overlay/hash, origin/horizon, counts and `inputHash`. It retains every consumed
assumption with provenance and the grade allowance rows; overlaid rows carry `baselineValue` and `overlay: true`.
This is enough to inspect/repeat the input choice without inferring winners. It always states that the cohort and
behaviour are fictional and calculated fit is not observed satisfaction. The backend shape fixture is
`server/test/fixtures/gcsp-comparison-input-shapes.json`. The complete representative output and manifest are
`server/test/fixtures/gcsp-comparison-representative.json`: three fictional employees/cars and one release, with
the small cohort/density overlay explicitly retained. Its regression reproduces the complete fixture from the
pinned policy and recorded seed/overlay. Later harness/panel consumers preserve these labels and follow the
experience contract, shell/palette reference and COMPONENTS.md. No screen is introduced by this module.

## Comparison route replay · FUCQ-134

Today's first-come-first-served release route, replayed for one generated seed in an isolated run. It is a stated
model of the dated research, not a reproduction of BMW operations. Calculated fit is not observed satisfaction.

**Isolated run.** `openComparisonRun({ inputs, policy, route, codeRevision, evaluation })` in
`server/gcsp/comparison/harness.js` opens one FUCQ-81 memory repository per (seed, route), with its own FUCQ-85 clock
and FUCQ-93 `CapturedTransport`. It never reads or writes the live demo run and sends no mail. Comparison runs use the
memory repository's opt-in `snapshot: 'shallow'` mode, which copies table arrays rather than every row; core rows are
replaced, never mutated in place, so transaction isolation is unchanged. The live demo keeps the default deep copy.
The run's identity digest, which names its environment and run and so seeds every derived id and the allocation
lottery, covers seed, route, `inputHash`, `policyVersion`, `policyHash` and `generatorVersion` only. `codeRevision` is
provenance: it is recorded in the run metadata, the outcome record and the result manifest, but changes no outcome
(FUCQ-242), so the same inputs give the same measures on any commit.

**Shared evaluation.** `evaluateComparisonSeed({ inputs, policy })` in `evaluation.js` runs FUCQ-29's stored-subject
evaluator once per employee for the stated brief and once for the underlying needs, gates first and then explained
ranking. Cars with the same configuration and facts are evaluated once and projected to each exact car. The frozen
result carries `inputHash`, `policyVersion`, `threshold` and `evaluatorCalls`; a run refuses an evaluation for other
inputs, so both routes for a seed use exactly the same candidates. Availability is static here; release time,
visibility and every claim are rechecked by FUCQ-66 inside the run.

**Today's route.** `replayCurrentRoute(run)` in `routes/current.js` follows `comparison.manualRoute.v1`. After each
release, each employee without a car looks at the real FUCQ-66 listing at their generated access time, until taken or
renewal (inclusive). They claim their best listed car that passes the stated brief's gates with stated fit at or above
`comparison.acceptableFitThreshold`, `listingToClaimSeconds` after looking. A claim conflict refreshes the listing and
claims the next candidate, counted as a retry. After `decisionSeconds`, inside the `hold.cart.durationSeconds` cart
hold, the employee takes the car only if it passes their **underlying** essentials and gates with calculated fit at or
above the threshold. Otherwise the hold expires through FUCQ-66's expiry handler, the car returns to the pool and that
employee does not claim it again. Events order by instant, then release, access, claim and decision, then employeeId.
FUCQ-66's own ordering window still applies: once no collection date fits `manual.context.v1`'s minimum lead time
before the contract end, the listing refuses ordering, the employee stops acting and `orderingClosedAt` records when.

| Policy key | Unit / purpose |
|---|---|
| `comparison.acceptableFitThreshold` | Calculated fit 0-100 an acceptable car must reach; a missing fit never passes. |
| `comparison.manualRoute.v1` | Versioned manual behaviour: access, candidate order, timings, conflict, expiry and renewal rules. |
| `comparison.recordAdapter.v1` | Fictional driver, contact and model-line facts so generated people and cars pass the real claim code. |

All three are `assumed`, sourced here, dated 8 November 2026, and read through PolicyService.

**Outcome record.** Deeply immutable. Top level: `schemaVersion`, `route`, `seed`, `policyVersion`, `inputHash`,
`generatorVersion`, `policyHash`, `codeRevision`, `threshold`, `thresholdKey`, consumed `assumptions` with provenance,
`limitations` and `totals`. Each `employees[]` row: `seed`, `policyVersion`, `route`, `employeeId`, `accessGroup`,
`outcome` (`taken` or `none-by-renewal`), `orderUuid`, `takenAt`, `takenDate`, `renewalAt`, `fit` of the taken car,
`orderingClosedAt`, `claims`, `retries`, `expiries`, `sessions`. Each `cars[]` row: `seed`, `policyVersion`, `route`, `orderUuid`,
`releaseId`, `outcome` (`allocated`, `held-not-taken` or `unused`), `allocatedTo`, `allocatedAt`, `holdsNotTaken`,
`heldNotTakenSeconds`, `heldNotTakenDays`. The same seed, policy and code give an identical record. The computed representative record is
`outcomeRecord` in `server/test/fixtures/gcsp-comparison-current-outcomes.json`, for the measures Story.

FUCQ-199 (8 November 2026) closed the earlier input gap where grade `G1-6` was eligible for none of the three
fixture configurations: `F70 Sports Hatch|120` is now in the set, in `comparison.modelLineMix` (weight 40, matching
the `G1-6` grade weight) and in the first `supply.release.windows` window of demo stock, so every generated grade can
reach at least one eligible configuration.

## Comparison buddy route · FUCQ-135

The buddy route, replayed for the same seed's cohort, stock, release schedule, policy version and cached evaluation as
today's route. It is a stated model, not a reproduction of BMW operations. Calculated fit is not observed satisfaction.

**What it composes.** `openComparisonRun({ ..., route: 'buddy' })` adds the services `server/gcsp/runtime.js` composes,
on the run's own repository, clock and policy: FUCQ-100 `createBuddyHoldService` (its `buddy-expiry` clock handler is
started), FUCQ-96 `createAllocationService` with that hold port, the FUCQ-106 offer access and decision services, the
brief service, and a `NotificationDispatcher` on the run's `CapturedTransport` (not started, so no clock handler or commit
observer). `replayBuddyRoute(run)` in `routes/buddy.js` calls them and holds no copy of their rules. Route `current` is
unchanged. Accept stays a local FUCQ-106 decision (the isolated composition without an ordering service); the ordering
handoff is not replayed and the record says so in `limitations`.

**Flow.** Participants (`buddyParticipation`) confirm their stated brief with search and hold consent through the brief
service. Each release applies, then the route calls FUCQ-96 `allocate` at that instant with a `stock-released` event
(the harness release writes no stock-release receipt for the clock stage to read, so it calls the method the stage calls).
Allocation runs before any non-participant acts on that release. Offer emails go to the captured transport only.
Non-participants run `createManualReplay` with `comparison.manualRoute.v1` for the same releases and compete for cars the
buddy has not held. After a decline or an expiry nothing re-runs allocation here: the replay's triggers are stock release and
brief change, so the car rejoins the pool at the next release (and the manual listing meanwhile). Live allocation re-offers
a lapsed car at once (FUCQ-227, `offer.expiredHold.reallocation`) and a declined car on the next tick (FUCQ-233,
`offer.declinedHold.reallocation`); this replay does neither, because at 300 employees the cars then circulate among
non-responders and the run is over 5 times slower. Its record states the expiry case in `limitations`.

**Responses.** An employee answers at offer creation plus their generated `responseSeconds`. A response at or after the
hold deadline never happens: the offer expires through FUCQ-100's clock handler, counted as an offer expiry. They accept
(FUCQ-106 `decide`) only when the car passes their **underlying** gates with fit at or above
`comparison.acceptableFitThreshold`; otherwise they decline with the registered reason whose `attribute` appears in the facts
of the underlying component with the largest `(slider maximum - score) x importance`, else the keyed fallback reason.
FUCQ-96 excludes a declined car for that employee until a relevant confirmed brief change; an expiry excludes nothing and
gives no priority. The pinned quote lapses after `employee.recommendation.v1.termValiditySeconds`; an employee who would
accept but answers after that can only decline, so the offer lapses at its deadline (`termsLapsed`, also an expiry). A
participant is paused through the brief service once FUCQ-66 reports ordering closed (`orderingClosedAt`), as in today's route.

| Policy key | Unit / purpose |
|---|---|
| `comparison.buddyRoute.v1` | Versioned buddy behaviour: the rules above and `declineReasonFallback` (`size`). |

It is `assumed`, sourced here, dated 8 November 2026, and read through PolicyService; any other rule value is refused.
`offer.declineReasons.v1` is a reviewed definition, not a canonical seed row: the run's policy supplies it at the run's
pinned version from the reviewed set and records it in `assumptions`; nothing is published.

**Hold-duration override.** `hold.buddy.durationSeconds` resolves to the manifest overlay value inside the run's policy
only. The record carries `holdDuration: { key, holdDurationSeconds, overlay, baselineValue }`; the canonical policy still
reads 7200 afterwards.

**Outcome record.** The FUCQ-134 shape with `route: 'buddy'`. Additions: top-level `holdDuration`; each `employees[]` row
`participant`, `offers`, `declines`, `offerExpiries`, `termsLapsed`; each `cars[]` row `offers`, `declines`, `offerExpiries`,
`buddyHeldNotTakenSeconds`, `buddyHeldNotTakenHours` (expired plus declined buddy holds); `totals` `participants`,
`offersMade`, `offersAccepted`, `declines`, `declinesByReason` (every registered code), `offerExpiries`, `termsLapsed`,
`notificationsCaptured`, `buddyHeldNotTakenHours` and `heldNotTakenHours` (every hold not taken: cart and buddy expiries
plus buddy declines). Cart-route `claims`, `retries` and `expiries` count non-participants only; a car's
`holdsNotTaken`/`heldNotTakenSeconds` include buddy expiries. The computed small record is `outcomeRecord` in
`server/test/fixtures/gcsp-comparison-buddy-outcomes.json`, for the measures Story.

## Comparison measures · FUCQ-136

The two routes' outcome records summarised across seeds and kept as an immutable, explainable result. Fictional cohort
and assumed behaviour. Calculated fit is not observed satisfaction. Backend only; the panel is FUCQ-138.

**Measures.** `routeMeasures(record)` in `server/gcsp/comparison/measures.js`, per route and seed (all frozen):

| Measure | Definition |
|---|---|
| `acceptableCoverage` | Share 0-1 of employees with `outcome` `taken`, `takenAt` at or before `renewalAt` and underlying `fit` at or above the record's `threshold`. |
| `carsNeverAllocated` | Count of cars whose outcome is not `allocated`. |
| `heldNotTakenCarDays` | Buddy: `totals.heldNotTakenHours / 24`. Today's route: sum of `cars[].heldNotTakenSeconds / 86400`. |
| `declinedOffers`, `expiredOffers` | `totals.declines` and `totals.offerExpiries`; 0 for today's route, which makes no offers. |
| `failedClaims`, `retries` | `totals.expiries` (cart holds claimed then expired untaken) and `totals.retries` (claim conflicts back to the listing). |
| `meanAcceptedFit` | Mean underlying fit of the covered employees, 2 dp; `null` when none. |
| `accessGroupCoverage` | `acceptableCoverage` within each access group, keyed by group, keys sorted. |

Shares and car-days round to 6 dp. `summariseSeeds(values)` returns `{ mean, min, max, observedSeeds }` over the seeds
that observed a measure (nulls skipped).

**Differences and the rule.** `compareRoutes(perSeed, ruleRow)` returns one entry for every measure and every access
group (`accessGroupCoverage:<group>`), never only the ones the buddy wins: `{ measure, betterWhen, current, buddy,
difference: { mean, min, max }, verdict }`. `difference` is buddy minus today's route (mean of the summaries; min and max over
per-seed differences). Verdict: `insufficient-seeds` when fewer than `minimumSeeds` seeds have both values;
`no-clear-difference` when the routes' min-max ranges overlap (inclusive); otherwise `buddy-better` or `current-better`
by `betterWhen`. A rule value, schema version or `betterWhen` it does not understand is refused.

| Policy key | Unit / purpose |
|---|---|
| `comparison.noClearDifferenceRule` | `{ schemaVersion: 1, rule: 'route-seed-ranges-overlap', overlapInclusive, minimumSeeds, betterWhen }`. |

`assumed`, sourced here, dated 8 November 2026, read through PolicyService. It is not a generator input, so the
FUCQ-133 policy hash is unchanged.

**Runner and result.** `runComparison({ experimentId: 'process-only', seeds?, overlay? }, { policy, codeRevision, now,
onRecord? })` in `experiments.js` generates each seed's inputs and evaluation once, replays `current` then `buddy` on the
identical inputs, one run at a time, and keeps measures, totals and a `recordDigest` per route rather than the records.
`recordDigest` is `outcomeRecordDigest(record)`: the digest of the record without its `codeRevision` provenance.
Order-mix, points and hold-sweep experiments are described in [Comparison experiments](#comparison-experiments--fucq-174). The frozen result has
`schemaVersion`, `kind: 'process-comparison'`, `experimentId`, `completedAt`, `manifest` (`experimentId`, `seeds`,
`policyVersion`, `policyHash`, `generatorVersion`, `overlays`, `codeRevision`, `inputHashes`), `perSeed`, `measures` (per
route, per measure and access group), `differences`, `rule`, `assumptions` (every consumed row with `status` and `basis`,
plus the rule), the fixed `caveat` "Calculated fit is not observed satisfaction." and `limitations`. The computed small
record, in its stored read shape, is `storedResult` in `server/test/fixtures/gcsp-comparison-process-result.json`.

**Storage.** Migration `0005_comparison_results.sql` adds the append-only `comparison_results` table (key `runId`,
`resultId`; immutable in the repository, `version = 1`). `results.js` keeps rows in their own environment
(`comparison-results`, run `comparison-results-v1`), created once on the first store. FUCQ-85's `resetRun` retires only
the current run of the environment it is given, so a live demo reset cannot reach them. `resultId` is
`process-comparison-` plus a digest of `completedAt`, manifest and per-seed results: a new run is a new row, storing the same
result again changes nothing and editing is refused (`immutable-row`).

**Read model.** `readLatestComparisonResult(repository, context, policy, { asOf })` returns the latest result by
`completedAt` then `resultId` as `{ result, resultId, storedAt, policyVersion, activePolicyVersion, policyCurrent }`;
`policyCurrent` is false once PolicyService's active version at `asOf` differs from the recorded one. No result is
`not-found`.

## Offline preparation and stored read · FUCQ-137

Presenter-run preparation only. Nothing runs at startup or on a timer, and the browser cannot start a comparison.

**Command.** `node scripts/gcsp-comparison.mjs --experiment process [--seeds a,b,c] [--out <file>]` runs FUCQ-136's shared runner, prints the measures table and stores the immutable result through the configured repository (`GCSP_REPOSITORY_MODE`: memory by default, or `postgres` with `GCSP_DATABASE_URL`). The replay always runs in memory in the command's own process, with policy from the reviewed repository seed, in either mode; only the result goes to the configured repository, so a PostgreSQL run makes no policy queries and gives the same measures and digests as a memory run (FUCQ-241). `--out` writes the verified file after a successful run and before storing, so a storage failure keeps it. `--import <file>` stores an existing file without running anything. Exit codes: 0 stored, 2 refused input or file, 1 execution or storage failure. A failed run stores nothing; memory mode keeps nothing after the command ends.

**What-if experiments.** The command line now runs the what-if experiments too; see "Command line" under Comparison worker jobs · FUCQ-175.

**Result file.** `{ format: 'gcsp-process-comparison-result-v1', digest, result }`. Import refuses a changed digest, another format, or a result this version does not understand (kind, experiment, schema version or caveat), and stores nothing.

**Runtime load.** `GCSP_COMPARISON_RESULT_FILE=<file>` opts in to loading a file when the runtime opens. It stores through the same immutable path, so reopening changes nothing. A missing or refused file logs one warning and startup continues. The hosted config (`render.gcsp.yaml`) and the local launcher (`scripts/gcsp-demo.mjs`) point it at `server/data/gcsp/comparison/process-only.json`.

**Read route.** `GET /api/gcsp/comparison/process/latest` serves Greg and presenter; other roles get 403 `forbidden`, and any query gets 400 `unsupported-query`. Success is `200 { status: 'ok', value: { result, resultId, storedAt, policyVersion, activePolicyVersion, policyCurrent } }`; `policyCurrent` is false once the active policy version at `asOf` differs from the stored one. `404 not-found` means nothing is stored; `503 unavailable` is a read failure. `asOf` comes from the demo clock.

**Read shape for FUCQ-138.** `result.measures.current` and `result.measures.buddy` hold each measure as `{ mean, min, max, observedSeeds }`, with `accessGroupCoverage` keyed by group. `result.differences` has one entry per measure and access group: `{ measure, betterWhen, current, buddy, difference, verdict }`, where verdict is `insufficient-seeds`, `no-clear-difference`, `buddy-better` or `current-better`. Also read `result.assumptions` (each with `status` and `basis`), `result.manifest.seeds`, `policyVersion`, `completedAt`, `caveat` and `limitations`. The buddy route's limitations include: after an offer expires the live service re-offers its car at once (FUCQ-227); the replay leaves it for the next release.

## Comparison experiments · FUCQ-174

What-if experiments that sit beside the process-only comparison: each changes one explicit input, so the source of a difference is clear. Fictional cohort and assumed behaviour. Calculated fit is not observed satisfaction. Backend only; the control and panel are FUCQ-175 and FUCQ-176. Nothing a what-if uses is ever published as live policy.

**Inputs.** `runComparison` and `validateExperiment` in `server/gcsp/comparison/experiments.js` accept `EXPERIMENT_IDS`: `process-only` (unchanged, see FUCQ-136), `order-mix`, `points` and `hold-sweep`. Shapes: `{ experimentId: 'order-mix' | 'points', change: { value, basis }, seeds?, overlay? }` and `{ experimentId: 'hold-sweep', change: { values, basis }, seeds?, overlay? }`. `value` is a model-line mix (`comparison.modelLineMix`) or an allowance multiplier (`comparison.pointsAllowanceMultiplier`); `values` is a list of hold durations in seconds (`hold.buddy.durationSeconds`). Any other field is refused. `overlay` is shared by every arm and may not carry the changed key.

| Policy key | Unit / purpose |
|---|---|
| `comparison.experiments.v1` | `{ schemaVersion: 1, experiments: { 'order-mix' \| 'points' \| 'hold-sweep': { key, unit, minimum?, maximum?, maximumValues? } } }`: the key each experiment may change, its canonical unit and its bounds. |

`assumed`, sourced here, dated 9 November 2026, read through PolicyService. Validation runs before any replay and refuses with `invalid-input` naming the boundary: the changed key's unit must match the canonical unit, the value must be in range (points 0 to 3, hold 900 to 86,400 seconds), a sweep has at most `maximumValues` (5) distinct integer values, no value equals the baseline, `change.basis` is non-empty text, the shared overlay does not carry the changed key, and the mix or overlay must generate inputs.

**Arms.** The baseline arm comes first (`armId: 'baseline'`, the canonical value); then `variant` for order-mix and points, or `hold-<seconds>` per swept value. Every arm replays both routes for every seed, `current` then `buddy`, one run at a time. Hold arms share the generated inputs and the one evaluation per seed, since a hold changes only the buddy route. Points arms see scaled allowances in memory only: the run's `getAllowance` is wrapped by the multiplier so the harness's allowance check and the route services agree. Nothing is written to PolicyService.

**Validation and progress for FUCQ-175.** `validateExperiment(experiment, { policy, now })` returns the frozen plan `{ experimentId, seeds, arms: [{ armId, value, overlay }], steps }`, where `steps` is arms times seeds times 2. `runComparison` options add `onProgress({ experimentId, armId, seed, route, completed, total })` after each route replay and `onRecord(record, { armId })` for each outcome record.

**Result.** Frozen, `kind: 'experiment-comparison'`, with `schemaVersion`, `experimentId`, `completedAt` and:

- `manifest`: `experimentId`, `seeds`, `policyVersion`, `policyHash`, `generatorVersion`, `overlays` (the shared overlay), `codeRevision`, `change` (`key`, `unit`, `status: 'what-if'`, `basis`, `baselineValue`, `baselineBasis`, `baselineStatus`, `definitionKey`, and `value` or `values`) and `arms` (`armId`, `value`, `overlay`, `overlayHash`, `inputHashes` per seed).
- `arms`: per arm `{ armId, value, perSeed, measures, differences }`, where `perSeed`, `measures` and `differences` have the process-comparison shapes (`differences` is buddy against today's route within that arm).
- `effects`: per non-baseline arm `{ armId, value, routes: { current, buddy } }`; each route holds one `compareArms` entry per measure and access group: `{ measure, betterWhen, baseline, variant, difference: { mean, min, max }, verdict }`. `difference` is the arm minus the baseline. Verdict is `insufficient-seeds`, `no-clear-difference`, `variant-better` or `baseline-better`, by the same `comparison.noClearDifferenceRule`; a baseline win is reported as plainly as a variant win.
- `rule`, `assumptions` (every consumed row, plus the rule and `comparison.experiments.v1`), the fixed `caveat` "Calculated fit is not observed satisfaction." and `limitations` (the route limitations plus "What-if experiment: the changed values were never published as live policy.").

**Storage and reads.** No migration: the `comparison_results` table (`0005`) already carries `experiment_id` and keeps the whole result in `data`. `storeComparisonResult` accepts an experiment result and stores it once, immutably, in the same results environment; `resultId` is `<experimentId>-comparison-` plus a digest of `completedAt`, manifest and arms (process results keep `process-comparison-` and their digest). A live demo reset cannot reach them. `readLatestComparisonResult(repository, context, policy, { asOf, experimentId })` defaults to `process-only` and returns the same `{ result, resultId, storedAt, policyVersion, activePolicyVersion, policyCurrent }` for any known id (unknown id is `invalid`, no result is `not-found`). `readLatestComparisonResults(repository, context, policy, { asOf })` returns `{ activePolicyVersion, experiments: [{ experimentId, latest }] }` in `EXPERIMENT_IDS` order, `latest` being that same object or `null`; FUCQ-176's picker reads it. Older runs stay readable by query.

**Fixture.** The small-overlay hold-sweep result, in its stored read shape, is `storedResult` in `server/test/fixtures/gcsp-comparison-experiment-result.json`. The process-only comparison, its route `GET /api/gcsp/comparison/process/latest`, the job and the process fixtures are unchanged.

## Comparison worker jobs · FUCQ-175

Greg or the presenter starts a what-if or process comparison from the browser and watches it run. The comparison runs in a Node `worker_threads` worker, so the backend keeps answering other requests (measured: a hold sweep running for about 2.5 s left `process/latest` and `jobs/latest` answering in 5 ms or less). One job runs at a time. Fictional cohort; calculated fit is not observed satisfaction. FUCQ-176 (the dashboard picker) builds on these routes.

**Code.** `createComparisonJobService({ repository, policy, clock, identity, ... })` (`jobs.js`), `parseExperimentRequest(body)` (`requests.js`, shape checks, shared with the CLI) and `createComparisonJobRoutes(jobService, resultService)` (`http.js`). The runtime composes the service as `dependencies.gcspComparisonJobs` and closes it first. Creating it spawns and schedules nothing. `overlay`, `fixedNow` and `codeRevision` are test seams the browser never supplies.

| Policy key | Unit / purpose |
|---|---|
| `comparison.jobs.v1` | `{ schemaVersion: 1, timeoutSeconds: 10800, workerHeapMb: 512, workerYoungGenerationMb: 16 }`: the wall-clock limit for one job, the worker's old-generation heap allowance and its young-generation cap. FUCQ-309 locally qualified the full 1,000-employee, three-seed, six-step request on Node 26.7.0 in 1,721.492 seconds: sampled worker used heap 422.10 MiB, process RSS 874.11 MiB and supervisor-group RSS 900.11 MiB. The measured repair also includes exact sharing, narrow projections and private repository disposal. This remains an assumed operating allowance; sampled local headroom is not a hosted Node 20 or future-run guarantee. See [the qualification report](evidence/fucq309/canonical512-2026-11-10/report.md). |

`assumed`, read through PolicyService when a job starts (missing or malformed is `unavailable`, naming the key). The worker replays against the reviewed seed held in memory, as the FUCQ-137 command does, and stores the FUCQ-137/174 result shape through `storeComparisonResult`.

### Routes

All are Greg or presenter only (an employee gets 403, checked before the body is described), use the server-owned context, and answer `Cache-Control: no-store`. Every body also carries `contractVersion`, left out of the examples below.

| Method and path | Input | Answers |
|---|---|---|
| `POST /api/gcsp/comparison/jobs` | `{ experimentId, change? }` | 202 `pending` job view; 400 `invalid`; 403; 409 `conflict`; 503 `unavailable` |
| `GET /api/gcsp/comparison/jobs/latest` | optional `?jobId=` | 200 job view (the active job first, else the most recent); 400; 403; 404 when no job exists |
| `GET /api/gcsp/comparison/results/latest` | optional `?experimentId=` | 200 stored result(s); 400; 403; 404 when that experiment has none |

`GET /api/gcsp/comparison/process/latest` (FUCQ-137) is unchanged.

**Start body.** `experimentId` is one of `process-only`, `order-mix`, `points`, `hold-sweep`. `process-only` takes no `change`. `order-mix` and `points` take `change: { value, basis }` (a model-line mix, or an allowance multiplier); `hold-sweep` takes `change: { values: [whole seconds], basis }`. `basis` is a non-empty string of at most 500 characters. Seeds and shared settings cannot be sent: the policy's are used, and `seeds` or `overlay` is refused by name. Nothing is started, and no worker spawned, for a shape failure; the worker then checks range, unit, count and "same as today" against PolicyService, still before a job is stored.

**Job view.** `{ jobId, experimentId, status, progress: { seedsDone, seedsTotal, stepsDone, stepsTotal }, startedAt, finishedAt, resultId, reason, request: { experimentId, change } }`. `status` is `starting` (before the plan; seen only by `jobs/latest`), `running`, `succeeded`, `failed` or `interrupted`. `seedsDone` counts seeds with every arm and both routes finished. `resultId` is set on success and matches `results/latest`. `reason` is short plain text for `failed` and `interrupted`. In these examples `startedAt` is the fixed test clock.

**Polling.** After a 202, poll `GET jobs/latest?jobId=<jobId>` about every 2 seconds while `status` is `starting` or `running`, show `stepsDone` of `stepsTotal`, and stop on `succeeded`, `failed` or `interrupted`. On `succeeded`, read `results/latest?experimentId=<experimentId>` and check its `resultId` equals the job's. A page that was closed can resume with `jobs/latest` (no id), which returns the running job first.

**Examples** (captured from `server/test/gcsp-comparison-job-routes.test.js` runs; ids shortened where marked).

202 on start (`hold-sweep`, `change` as sent):

```json
{ "status": "pending", "value": { "jobId": "comparison-job-db195101-...", "experimentId": "hold-sweep", "status": "running",
  "progress": { "seedsDone": 0, "seedsTotal": 3, "stepsDone": 0, "stepsTotal": 36 },
  "startedAt": "2026-11-08T12:00:00.000Z", "finishedAt": null, "resultId": null, "reason": null,
  "request": { "experimentId": "hold-sweep", "change": { "values": [3600, 10800, 21600, 43200, 86400], "basis": "Does a longer hold help?" } } } }
```

`jobs/latest` before the plan (`status: "starting"`, all progress counts 0), running with progress, then succeeded (only the changing fields shown; the rest as above):

```json
{ "status": "ok", "value": { "status": "running", "progress": { "seedsDone": 0, "seedsTotal": 3, "stepsDone": 4, "stepsTotal": 36 }, "finishedAt": null, "resultId": null, "reason": null } }
{ "status": "ok", "value": { "status": "succeeded", "progress": { "seedsDone": 3, "seedsTotal": 3, "stepsDone": 36, "stepsTotal": 36 },
  "finishedAt": "2026-11-08T12:00:00.000Z", "resultId": "hold-sweep-comparison-999835b7de06fd9aa8abee00d4a1afea", "reason": null } }
```

Failed and interrupted (a process-only job; `request.change` is `null`; no result is stored for either):

```json
{ "status": "ok", "value": { "status": "failed", "resultId": null, "reason": "The comparison could not be completed." } }
{ "status": "ok", "value": { "status": "interrupted", "resultId": null, "reason": "The backend stopped before the comparison finished." } }
```

Other failure reasons: `The comparison was stopped at its limit of 10800 seconds.`, `The comparison used more than its 128 MB memory allowance and was stopped.`, `The comparison worker stopped before it finished.`, and `The backend restarted before the comparison finished.` (a row left running by another backend instance, marked when next read or started).

409 when a job is already active (`jobId` is the running job):

```json
{ "status": "conflict", "code": "job-running", "jobId": "comparison-job-c8e368e2-...", "reason": "A comparison is already running. Wait for it to finish." }
```

400 for the shape, one reason per field and every problem at once (`key` is the policy key the field changes, else `null`):

```json
{ "status": "invalid", "code": "invalid-experiment", "reasons": [
  { "field": "seeds", "key": null, "reason": "The seeds and shared settings are not chosen here. The policy values are used." },
  { "field": "overlay", "key": null, "reason": "The seeds and shared settings are not chosen here. The policy values are used." },
  { "field": "change.extra", "key": null, "reason": "This field is not recognised for this experiment." },
  { "field": "change.value", "key": "comparison.pointsAllowanceMultiplier", "reason": "Give a number." },
  { "field": "change.basis", "key": null, "reason": "Say why this change is worth trying." } ] }
```

400 from the worker's canonical check (a hold of 7200 s is today's value; 100 s is below the minimum). `change.value` is used for `order-mix` and `points`:

```json
{ "status": "invalid", "code": "invalid-experiment", "reasons": [ { "field": "change.values", "key": "hold.buddy.durationSeconds",
  "reason": "Give no more holds than the policy allows, each within the allowed range, different from the others and from the hold used today." } ] }
```

Other 400s: `{ "status": "invalid", "code": "unsupported-query", "reasons": [{ "field": "view", "reason": "Only jobId can be given here." }] }` for a query field a route does not take, and `{ "code": "invalid-experiment", "reasons": [{ "field": "experimentId", "key": null, "reason": "Choose one of the known comparison experiments." }] }` for a bad `?experimentId=`. 403: `{ "status": "forbidden", "reason": "This person cannot perform that action." }`. 404: `{ "status": "not-found", "resourceType": "comparison_jobs" }` (no job) or `"comparison_results"` (nothing stored for that experiment). 503 `unavailable` carries `reason` and `retryable: true`.

`results/latest?experimentId=hold-sweep` (`result` is the stored FUCQ-137/174 result, omitted here):

```json
{ "status": "ok", "value": { "result": { "...": "..." }, "resultId": "hold-sweep-comparison-999835b7de06fd9aa8abee00d4a1afea",
  "storedAt": "2026-11-08T12:00:00.000Z", "policyVersion": "gcsp-policy-v1", "activePolicyVersion": "gcsp-policy-v1", "policyCurrent": true } }
```

`results/latest` with no query lists every experiment in `EXPERIMENT_IDS` order, `latest: null` where none is stored:

```json
{ "status": "ok", "value": { "activePolicyVersion": "gcsp-policy-v1", "experiments": [
  { "experimentId": "process-only", "latest": null }, { "experimentId": "order-mix", "latest": null }, { "experimentId": "points", "latest": null },
  { "experimentId": "hold-sweep", "latest": { "result": { "...": "..." }, "resultId": "hold-sweep-comparison-999835b7de06fd9aa8abee00d4a1afea",
    "storedAt": "2026-11-08T12:00:00.000Z", "policyVersion": "gcsp-policy-v1", "activePolicyVersion": "gcsp-policy-v1", "policyCurrent": true } } ] } }
```

Show `policyCurrent: false` as "from an earlier policy version".

**Outcomes.** Success stores the result and sets `resultId`. A worker error, a heap overrun, a failed message or the timeout marks the job `failed` and stores nothing. `close()` (the runtime's first step on close) marks the active job `interrupted`.

**Storage.** Additive migration `0008_comparison_jobs.sql` adds the mutable `comparison_jobs` table (`runId jobId`; `experimentId status request progress startedAt finishedAt resultId reason requestedBy instanceId`). Rows live in the comparison results run, so a live demo reset does not remove them. Progress writes are serialised per job and coalesced. Backend-only: no screen was built, so no screenshots; the response shapes above are the record.

### Command line

`node scripts/gcsp-comparison.mjs --experiment <process|order-mix|points|hold-sweep> [--change <json>] [--seeds a,b,c] [--out <file>]` runs the same experiments as the browser worker. `--change` is the browser body's `change` as JSON (required for the three what-ifs, refused for `process`, which means `process-only`); it goes through `parseExperimentRequest`, so a bad request prints every problem as `<field> (<policy key>): <reason>` and exits 2 with nothing stored. A value the runner refuses (out of range, repeated, the same as today, too many values) reads the same way, through the shared `refusalFor`. `--seeds` is CLI-only and joins after that check. The replay uses `createReplayPolicy` and `runComparison`, and the result goes through `storeComparisonResult`, so the CLI and the worker store identical results for the same request. Exit codes: 0 stored, 1 failed, 2 refused input or file. The command prints the change (key, unit, value used today, value or values tried, basis) and one table per tried value and route, then the caveat and limitations. `--import <file>` cannot be combined with the run options.

**Result files.** `--out` writes `{ format, digest, result }` with format `gcsp-process-comparison-result-v1` for a process result or `gcsp-experiment-comparison-result-v1` for a what-if result. `--import` and `GCSP_COMPARISON_RESULT_FILE` accept either, check the digest, and refuse a file whose kind, experiment id, schema version or caveat this version does not understand. Importing again changes nothing.

## Named scenario catalogue and preparation · FUCQ-125

`createScenarioService({ repository, policy, clock, identity })` uses the opened application repository and the actual `PolicyService`, `DemoClock` and `DemoIdentityAdapter` instances. `readCatalogue(context)`, `readState(context)` and `reset(context, command)` are presenter-only. No schema, policy seed or runtime dependency is added. The catalogue is `gcsp-scenario-catalogue-v1`; its first six stable IDs are `main-successful-journey`, `no-suitable-match`, `decline-then-change`, `offer-expires`, `data-unavailable`, and `uncertain-handoff`. FUCQ-109 and FUCQ-127–131 own their business replays. A seventh `gcsp-clock-scenario-v1` entry is explicitly fictional clock/reset mechanics support, never evidence of those six journeys or the real corpus.

Catalogue result: `{ catalogueVersion, policyVersion, scenarios: [{ scenarioId, name, ownerStory, kind, scenarioVersion, fixtureVersion, epics, stories, requiredCapabilities, principalIds, principals, clockStart, namedTimes, steps, variants, inputs, inputProvenance, availability: { available, outcome, missingCapabilities } }] }`. `principals` resolve IDs, roles and display names from FUCQ-84's `identity.demo.principals` through PolicyService; there is no duplicate people table. The current run's pinned policy and `clock.scenario.v1` supply start/cue instants and the canonical mechanics fixture. Every entry includes finite versioned briefs/stock-tranche/pending-operation input requests under `server/gcsp/fixtures/scenarios/catalogue-v1.js`. Those values are fictional input choices (including the no-match seating requirement), not runtime policy defaults or winners. Durations, allocation limits, policy rules and all runtime assumptions stay in the canonical PolicyService seed.

`prepareScenarioFixture({ scenarioId, policy, read })` is the trusted finite source preparation port. It resolves the versioned definition and canonical policy/principals, validates their coherence, and returns an immutable, run-bound, policy-instance-bound prepared selection only for an implemented loader. The concrete current loader delegates its actual principal/stock seeding to FUCQ-85's existing `buildScenarioSeed`, whole-inventory allocator and repository. The six business inputs deliberately refuse while required release, allocation, offer, activity, decision or ordering services are unavailable to the source; this is not a successfully loaded business start state. No caller-supplied function, label, arbitrary rows, availability flag or capability list can enable a loader. Owning stories integrate the actual service preparation and its replay evidence before enabling their entry. In particular, existing `resetRun` allows only employee/slot/stock seed rows: a later prepared brief/offer/pending start state needs a reviewed additive atomic seed boundary, never commands after a half-completed reset or rows pretending an offer was calculated. Decline, expiry and uncertain-handoff preconditions must come from the real services, not a prescribed recipient or outcome.

Named reset command: `{ commandId, expectedRunId, expectedRunVersion, scenarioId, scenarioVersion, fixtureVersion, policyVersion }`, using read-back values. Shape, principal, run and exact version failures remain distinct (`invalid`, `forbidden`, `stale-run`, `stale-version`); they are checked before missing-capability refusal. A missing journey returns HTTP 503 `{ status: unavailable, code: scenario-not-available-yet, reason: not available yet, retryable: false, scenarioId, missingCapabilities, contractVersion }` without changing the clock, rows, current run or cookies. Unknown ID returns `not-found`. Policy/source failures retain their own outcome and are never misreported as a valid empty journey.

A prepared selection is an optional trusted third argument to existing `DemoClock.reset`; old two-argument callers and their receipts retain their meaning. The clock verifies the selection's private source brand, same PolicyService instance, run and versions, includes its complete source/policy/scenario/fixture/input identity in the existing command digest, builds inputs through the existing seed path, then calls the one existing `repository.resetRun`. No second reset transaction or allocator exists. Success is the existing `{ previousRunId, runId, now, versions }`; `versions.scenarioSelection` retains the safe selected identity. Previous commands, decisions and outbox jobs stay stale. Old presenter sessions can only retrieve their exact original reset receipt; changed selection or command cannot reset history. Full current-run/CAS/concurrency/idempotency and synthetic-only restrictions remain FUCQ-85's authority.

`readState` returns existing clock state plus `catalogueVersion` and `currentScenario: { scenarioId, name, scenarioVersion, fixtureVersion, policyVersion } | null`; it derives selection from persisted run metadata (or recognises the existing canonical mechanics run). It never guesses a missing/unrecognised selection. The presenter controls consume this state after reset and keep version, unavailable, pending and stale messages visible.

`buildServer({ gcspIdentity, gcspClock, gcspScenarios, gcspAllowedOrigins })` adds `GET /api/gcsp/presenter/scenarios`, `GET /api/gcsp/presenter/scenarios/current` and `POST /api/gcsp/presenter/scenarios/reset`. Query selectors are unsupported. Existing shared access, exact Origin/CSRF, no-store, server context and separate presenter-cookie guards apply. Named reset uses the extracted FUCQ-85 cookie renewal helper, including its historical receipt and post-commit session-issuance-failure behaviour. JSON never contains credentials or the private identity-inventory snapshot. Missing service composition is unavailable. Startup notification/clock reconciliation and other routes retain their existing responsibilities.

The checked response projection is `server/gcsp/fixtures/scenarios/presentation-v1.json`, asserted against actual computed responses by `server/test/gcsp-scenarios.test.js`. This backend-only story adds no screen or UI component, so new screenshots are unnecessary. Later presenter controls follow [the experience contract](experience-quality.md), [GCSP shell/Used Cars reference](screens/README.md) and `COMPONENTS.md`. [Per-scenario planned click-throughs and dated observations](manual-acceptance-scenarios.md#named-scenario-preparation--fucq-125) clearly separate automated preparation/refusal from unimplemented manual replay. PostgreSQL/provider/live-mail execution remains separately gated.

## Presenter controls projection and composition · FUCQ-126

The additive [presenter controls contract](presenter-controls-contract.md) exposes the existing run/clock/scenario readback, the canonical `clock.presenter.stepSeconds` assumption, named cues and authorised safe principal selectors at `GET /api/gcsp/presenter/controls`. `POST /api/gcsp/presenter/controls/tick` persists the original policy-resolved command plan before composing existing advance/tick receipts. Stable command IDs preserve the target and ordered handler outcomes across retries and reopening. Presenter control authority remains separate from the acting cookie. Interrupted handler outcomes retain their actual reason while preserving the clock's top-level unavailable/retry semantics. Missing release stages produce no invented car count; unavailable business scenarios and unrecoverable raw-cookie issuance replay remain explicit. This adds no migration, business producer or dependency, and does not establish real release/reset acceptance.

## Greg saved-demand projection · FUCQ-99

`createGregDemandService({ repository, policy, clock, identity }).readDemand(context)` and `buildServer({ gcspIdentity, gcspClock, gcspGreg, gcspAllowedOrigins })` expose the trusted Greg-only `GET /api/gcsp/greg/demand`. No query selectors are supported; shared gate/origin/session/no-store and current-run guards remain authoritative. Reads derive the latest confirmed saved briefs, full-candidate FUCQ-29 unmet gates (including unknowns), actual holds/offers/typed decisions and released/held/allocated stock, with brief/policy/clock versions and an opaque projection version. A second complete repository read and clock/identity recheck refuse a mixed concurrent view without adding a snapshot API, tables or migrations. No write, forecast, retail display sample, individual identity/history or score-as-satisfaction enters this projection.

Each aggregate returns `{ count, versions: { brief: [], policy: [] } }`. The assumed canonical `greg.demand.smallCountThreshold = 5` (unit count, 5 November 2026, basis in `greg-demand.md`) is read through PolicyService; smaller counts, including zero, return only `{ kind: band, fewerThan: N, label: fewer than N }`, while counts at/above it return `{ kind: exact, value, label }`. Missing/invalid policy is unavailable. Dashboard consumers render bands without deriving a hidden number and distinguish expressed demand, overlapping gates/outcomes, actual supply and future predictions. This demo suppression rule is not verified BMW policy or formal disclosure protection.

The existing `employee.recommendation.v1` registry additively permits optional `essentials.modelLine = { operator: equals, type: string, unit: null }`. Existing generic BriefService persistence/validation and FUCQ-29 essential gates apply unchanged; no older brief requires this field. Unspecified model choices are explicit, never inferred from current cars or rankings. The existing declined-car exclusion key remains authority; pause/resume and provenance-only or equipment-order changes do not reopen an unchanged declined exact car. Typed decline grouping excludes reason free text. The [full dashboard response contract and repeatable scenarios](greg-demand.md) record input shapes, privacy/version/empty/unavailable/refresh states and upstream producer boundaries. Backend-only: no new screen/component or rendered screenshot claim; experience-quality and agreed shell/Used Cars body references continue to govern its future consumer.

## Order plan · FUCQ-117

`createCanonicalOrderPlanService({ repository, policy, identity, clock, supply? }).readPlan(context, { currentDraft? })` is the Greg-only planning read; the route and panel belong to FUCQ-119. Detail, input trust rules and solver limits are in [the order-plan contract](order-plan-contract.md).

Result: `{ contractVersion, planId, runId, asOf, versions, status, quantities, modelQuantities, allocations, expectedAcceptableCoverage, unallocatedStockRisk, spendMinor, currency, objective, bindingConstraints, unmetNeeds, alternatives, currentDraftComparison, policyProvenance, limitations, solver, supplyActivity, unboundStock }`. `status` is `feasible`, `infeasible` (with `conflicts`, no quantities), `unsupported` (solver limit) or `invalid`. `planId` and every pinned version derive from the inputs, so equal inputs give the same plan.

Ports (all trusted, in-process): forecast `readForecast(context, read)` (default: saved briefs through the future-choice evaluator), supply `readSupply(context, read)` (F104 records, or an injected port of the same shape), catalog `readCatalog(context, read)` and future terms `readFutureTerms(context, request)`. The policy-backed catalog and terms providers read only PolicyService, so the seven `orderPlan.*` keys above plus `supply.leadTimeDays` are the sole source for horizon, budget, bounds, weights, costs and configuration facts.

### Stock left out of the plan · FUCQ-310

A released or held, non-allocated stock row whose `configurationId` is in no catalogue derivative is left out of the planned stock and reported as `unboundStock: { count, models }` (count 0 and `models: []` when none) on every plan from `readPlan` and `previewPlan`. `models` are sorted unique display names from the row's `facts` (`modelLine`, then `eligibilityModelKey`, then `agModelCode`); VINs, order numbers and configuration ids are never exposed. The row first passes the other checks, so missing visibility (`planning-stock-visibility-missing`), unresolved or expired holds (`planning-held-stock-unresolved`), duplicate identities, ambiguous catalogue entries and supply-linked releases that do not bind (`planning-release-provenance-invalid`) still fail closed. A missing or future availability instant on any released or held row is its own error, `planning-stock-availability-invalid` (it replaces `planning-exact-stock-mapping-missing` for that case, which no longer exists), because a valid release always carries `releasedAt` from the tick clock. Greg's Next order panel shows one notice from the server count and names; the plan id and versions do not change.

### Greg-editable constraints and plan operations · FUCQ-119

Policy key `orderPlan.gregEditableKeys` lists what Greg may change: `orderPlan.modelBounds`, `orderPlan.derivativeBounds` and `orderPlan.budgetMinor`. Eligibility, essentials, the catalogue and objective weights are not editable. `createOrderPlanOperations({ repository, policy, identity, clock, supply?, requests? })` (`server/gcsp/predict/plan/operations.js`) gives Greg `readPlan`, `previewPlan` (writes nothing), `saveConstraintDraft` / `readConstraintDraft` (immutable `plan_snapshots`, kind `constraint-draft`), `publishConstraints` (`publishPolicyVersion` then run activation) and `submitPlan`.

`submitPlan` rejects a plan whose id or any version changed with `conflict` code `replan-needed` and `changedInputs`. Otherwise it stores a `submission` snapshot, then calls FUCQ-104 `submit` once per derivative (`<commandId>:<derivativeId>`), passing the plan id and versions as `plan`. FUCQ-104 does not yet accept `plan`; connecting it is the open reconnection item. `readPlan` adds `supplyActivity` (requests are intent, never supply; responses are partly-confirmed, confirmed, delayed and released) and `replan` against the latest submission. Response shapes: `server/test/fixtures/gcsp-order-plan-operations.json`.

FUCQ-121 additively adds `presentation: { forecastBasis, editableKeys, currency, derivatives: [{ derivativeId, modelId, model, derivative, name? }], models: [{ modelId, model }] }` to the `readPlan` and `previewPlan` values, with names read from the policy catalogue. No other field changes.

## Learned demand forecast · FUCQ-123

A second planner run uses a synthetic-trained model beside the baseline plan. Trained on synthetic data; it claims nothing about validated BMW employee behaviour. Code: `server/gcsp/predict/forecast/` and `createLearnedOrderPlanService` in `server/gcsp/predict/plan/compose.js`.

**PredictionInput** (`createPredictionInput`, closed, validated by `validatePredictionInput`): `{ contractVersion '1.0.0', runId, asOf, policyVersion, horizon: { start, end }, cohort: { version, entitlements: [{ entitlementId, employeeId, cohortKey, renewalAt, requiredBy?, period 'YYYY-MM', brief: { preferences, essentials }, permittedChoices: [{ derivativeId, configurationId, vehicleClass, attributes: { body, fuel, seats, boot, monthlyPoints, allowance }, termsVersion }] }] }, terms: { version } }`. Each employee and each derivative occurs once; unreadable terms make the input unavailable.

**DemandForecast** (`createLearnedDemandForecastProvider(...).forecast(context, input, policyRead)`): `{ status 'ok', basis 'synthetic-trained-model', label, version, input, model: { artifactId, featureVersion, modelVersion, activationPolicyVersion, activationEffectiveFrom }, data: { dataHash, datasetKind, generatorVersion, trainingPolicyVersion }, settings, employees: [{ entitlementId, choices: [{ derivativeId, probability }], waitProbability, acceptanceProbability }], aggregate: [{ vehicleClass, period, employees, expected, low, high }], evaluation, limitations }`. Per employee the choice probabilities plus `waitProbability` sum to 1. There is no fit or score field.

**Gates first.** The permitted set per employee is the FUCQ-29 gate result built by the expressed provider; the model only scores and narrows it, so it cannot add a derivative or relax a gate. The learned path reads the repository and never writes.

**Pinned activation.** `choice.model.reference` (`{ artifactId, featureVersion, schemaVersion }`) in the policy version a read is pinned to names the model, read from `docs/gcsp/models/artifacts/` by digest. Activating another artifact is a dated policy publication; an earlier read keeps the artifact it used.

**Fallback.** No result is substituted or partly modelled. The adapter returns `{ status: 'fallback', reason, limitation, coverage?, model? }` for `no-active-model`, `artifact-missing`, `artifact-invalid`, `outside-coverage` or `forecast-policy-unavailable`. Coverage is all-or-nothing: every employee cohort and permitted vehicle class must be in the classes the artifact was evaluated on. Held-out cohorts count as outside coverage, as do `wait` and `unknown` classes; one uncovered employee or class falls the whole cohort back.

**`forecast.learned.v1`** (assumed, synthetic): `choiceMassThreshold` (0.8) keeps the likeliest permitted choices covering that share of non-wait probability; `waitExclusionThreshold` (0.5) leaves out employees whose wait probability is above it; `intervalZ` (1.96) sets the aggregate interval width. Malformed or out-of-range values fall back as `forecast-policy-unavailable`.

**Plan operations.** `readPlan` and `previewPlan` gain one additive field, `learned`; every other field is unchanged and `presentation.forecastBasis` stays `expressed-saved-demand`. A preview's learned plan runs under the same draft policy as its preview plan. A learned failure never changes the baseline response. Shapes:
- `{ status: 'available', label: 'Synthetic-trained model', recommended: false, submittable: false, plan, forecast: { version, model, data, settings, modelExpectsWait, aggregate, evaluation, limitations }, differences }`.
- `{ status: 'fallback', label, recommended: false, submittable: false, reason, limitation, coverage?, model? }`, taken from the adapter.
- `{ status: 'unavailable', label, recommended: false, submittable: false, reason, limitation }` for any other learned failure.
- `differences`: `{ comparable, coverage, orderQuantity, spendMinor, unmetNeeds, derivatives: [{ derivativeId, baseline, learned, delta, changed }] }`, each count `{ baseline, learned, delta }` with delta = learned minus baseline. Coverage is `expectedAcceptableCoverage.covered`; unmet needs is the count. The baseline is the current plan on `readPlan` and the preview plan on `previewPlan`. If either plan is not feasible, `comparable` is false and every quantity and delta is null.

**Baseline stays recommended (HLD Q10).** The baseline plan, built from expressed saved demand, is the only recommended and the only submittable plan. `submitPlan` recomputes the baseline, so a learned plan id gets `conflict` `replan-needed`; there is no learned submit path.

## Ownership and extensions

FUCQ-53's [synthetic identity allocation contract](synthetic-identity-allocation.md) adds offline `allocateSyntheticIdentities` / `allocateInventoryFile` ports, immutable whole-inventory replay, delivered/current-only VIN generation and `publishStockOrders` through the existing repository transaction port. Stock imports start unreleased, carry no VIN and preserve current operational state; `runs.versions.syntheticIdentityInventory` records the artifact revision/digest. Only the seven-digit order reference is exposed by the employee projection. File publication and PostgreSQL import are separate stages with independently atomic failure; this adds no repository table, public write endpoint or scheme-policy source.

| Owner | Implements / consumes |
|---|---|
| FUCQ-80 (FUCQ-79) | This versioned contract, links, assumption keys and extension/change-log rules; no runtime implementation. |
| FUCQ-81 (FUCQ-79) | Repository port, SQL/memory adapters, migrations, initial transaction tables and contract tests. |
| FUCQ-82 (FUCQ-79) | Canonical seed, file-backed PolicyService reads/provenance, source-location entry in build-rules.md. |
| FUCQ-83 (FUCQ-79) | Additive dated policy tables, idempotent seed, PostgreSQL provider, immutable publishing/pinned reads. |
| FUCQ-84 (FUCQ-79) | DemoIdentityAdapter, fictional principals, middleware, acting sessions, role/resource/run boundary. |
| FUCQ-85 (FUCQ-79) | DemoClock, registry/order/replay, startup recovery entry point and synthetic reset. Handler rules belong to the registering stories. |
| FUCQ-54/55 | Existing immutable configuration/VIN/image publication/registry and one read-only in-process/HTTP lookup; current-run stock reads reuse the TransactionRepository. No duplicate identity inventory or runtime publisher. |
| FUCQ-66 | Manual claim/release/expiry rules, timing phases, quotes and expiry handler over FUCQ-81/82/84/85; no second repository. |
| FUCQ-29 | Employee eligibility/affordability/essential gates and ranking, reading FUCQ-82/83; no local rule/default table. |
| FUCQ-30 | Canonical serialisable local feedback actions and confirmed changes; questionnaire and read-only full-candidate employee draft consumers. FUCQ-91 persists through the same confirmed-change helper; FUCQ-107 adds its later offer flow. |
| FUCQ-65 | Manual employee/driver/contract/entitlement context using FUCQ-84 and the shared repository/policy; no separate identity resolver. |
| FUCQ-91/94/95 | BriefService/versioned permission and single-change operation, employee controls and activity projection. |
| FUCQ-92/96/100 | Release pull/replay, shared allocation/tie-break, buddy hold/offer and expiry handlers. |
| FUCQ-93/97/98 | Outbox dispatch/capture, presenter viewer and configured real transport; mail cannot decide allocation. |
| FUCQ-112 (FUCQ-110) | Owned renewal cases, keyed risk-trigger consumer, scheme-team updates/remedies and atomic case notifications over existing foundation ports. Help/case screens and lifecycle producers remain separately owned. |
| FUCQ-116 (FUCQ-110) | Policy-defined document/readiness items, synthetic status capability and live stub, the sole readiness gate and keyed document exceptions over existing foundation ports and FUCQ-111's stage port. |
| FUCQ-102/105/106/107/108 | Run-bound offer access, truthful offer read/display, decisions, one confirmed change and shared ordering handoff. |
| FUCQ-71/72; FUCQ-110 stories | Shared manual/buddy ordering adapter and post-selection target lifecycle/appointment/document states. |
| FUCQ-99/101/103/104; FUCQ-74/75 | Greg aggregates/publish/supply consumers, forecast/plan extensions, scenarios/presenter controls over the same run/policy/time. |

An implementing story adds its schema/key/method and provenance here in the same commit as the additive implementation, plus a change-log entry identifying the owner, contract version and consumer compatibility. Add fields without changing existing meaning, retain old enum readers during rollout, supply provider parity/affected-consumer evidence and update the seed once. If a reversible assumption needs refinement, record its changed key and basis; do not spread a second active default. Human questions about unverified BMW facts can be queued while a labelled synthetic assumption permits progress under the build rules.

## Retail exact-listing decisions · FUCQ-23

Retail `publicMatch.listings[]` additively retains the evaluator's exact `decision = { score, fit, taste, stretch, reasons, tradeOffs }`, plus the member's `name`, `line`, `plate`, `retailerName` and `distance` when known. Existing representative fields, aggregate counts/ranges/feature availability, endpoint caps, `/health` and the columnar pool contract retain their meanings. Ungrouped preview/game results attach their existing match decision to their sole member. The shared card and local refinement consume that exact decision; an older backend's unsupported sibling score/reasons are unavailable rather than reconstructed. The [focused contract, corrected R1 and repeatable trial](exact-listing-decisions.md) distinguish this correction from later evaluator extraction/parity. No GCSP lifecycle or policy keys change.

## Change log and reviewable assumptions

| Version / date / owner | Change and keyed assumptions |
|---|---|
| 1.0.0 / 2026-11-30 / FUCQ-266 | Resolved and closed renewal cases carry no next action or due time: owner updates to those statuses omit both, Java migration `V546_2` makes the columns nullable for terminal rows only, and case-update messages leave the two lines out. |
| 1.0.0 / 2026-11-09 / FUCQ-310 | Order plan leaves out and names released stock with no catalogue binding (`unboundStock` on the plan, additive), instead of failing the whole plan; missing or future availability becomes `planning-stock-availability-invalid`. Other fail-closed checks unchanged. No table, key or route; Next order panel shows one notice. |
| 1.0.0 / 2026-11-09 / FUCQ-123 | Adds the PredictionInput to DemandForecast contract, the learned planner forecast and `createLearnedOrderPlanService`, and an additive `learned` field on `readPlan` / `previewPlan`. Assumed `forecast.learned.v1` (`choiceMassThreshold`, `waitExclusionThreshold`, `intervalZ`); consumes `choice.model.reference`. The baseline stays the recommended and only submittable plan. No table, route or migration. |
| 1.0.0 / 2026-11-09 / FUCQ-167 | Adds the handover `complete` and `recordNoShow` operations to `ordering.appointments.v1` (synthetic and live stub), terminal appointment states `completed` and `no-show`, `POST /api/gcsp/appointments/complete` gated on FUCQ-116's `readReadiness`, an additive `outcome` field on the handover read model, `POST /api/gcsp/appointments/no-show` with the `lifecycle-appointments:exceptions:v1` receipt, and rebooking through `request` (additive `attempt` and `previousAttempts`; attempt n > 1 operation IDs carry `:a<n>`); assumed `lifecycle.appointments.outcomes.v1`. No table; no existing meaning changes. |
| 1.0.0 / 2026-11-07 / FUCQ-117 | Adds the order-plan service, policy-backed catalog and future-terms providers and canonical composition; seven assumed `orderPlan.*` keys (horizon, budget, currency, model/derivative bounds, objective weights, synthetic catalogue). No table, route or UI. |
| 1.0.0 / 2026-11-07 / FUCQ-114 | Adds LifecycleAppointmentService, `lifecycle-appointments` handler, appointment routes, `ordering.appointments.v1` capability and live stub, versioned receipt projection (no table) and per-step pending operations; assumed `lifecycle.appointments.{slots,confirmation,scenario,ownership}.v1`. Consumes `lifecycle.stages.v1` rev 2. No existing meaning changes. |
| 1.0.0 / 2026-11-06 / FUCQ-116 | Adds LifecycleDocumentService, `lifecycle-documents` handler, document routes, `ordering.documentStatus.v1` capability and live stub, versioned receipt projection (no table) and keyed exception receipts with order-specific renewal identity; assumed `lifecycle.documents.{v1,scenario.v1,exceptions.v1}`. Consumes `lifecycle.stages.v1` rev 2. No existing meaning changes. |
| 1.0.0 / 2026-11-06 / FUCQ-111 | Adds LifecycleApprovalService, `lifecycle.stages.v1` rev 2 read/listOrders and internal stagePort, synthetic ordering status capability and live stub, versioned receipt transitions (no table), `lifecycle-approvals` handler and assumed `lifecycle.approval.{ticks,declineScenario,ownership}.v1`. |
| 1.0.0 / 2026-11-05 / FUCQ-71 | Adds the isolated shared selection-ordering port, durable scoped synthetic provider and DemoClock reconciliation; canonical assumed `ordering.terms.v1` / `ordering.approvalStages.v1` and a trusted source transaction callback. Uses existing repository tables, preserves exact stock order identity and target approval names. F71 callback commit/rollback/pending and policy boundaries are scoped evidence; Gary's actual transactional producer, configured SQL/reopen, account/runtime and final whole-suite gates remain incomplete. |
| 1.0.0 / 2026-11-07 / FUCQ-108 | Hands an accepted buddy offer off through FUCQ-71's single ordering adapter via trusted `submitSource`; the offer decision, allocation and selection intent commit in one transaction. Adds `termsDigest`/`declarations` to accept, an allowance recheck against the pinned quote, `progress` on order reads and a `brief-selection:v1` receipt. The offer read additively carries `handoff` and `selection`. No new tables or migrations. |
| 1.0.0 / 2026-11-08 / FUCQ-220 | Adds a generated per-order `orderReference` (assumed `ordering.reference.v1`) on the `selection-order` snapshot and row, with a unique key and additive migration `0006`. Additively projected by the manual order read, the offer read `selection` and lifecycle `source`; `null` for earlier orders. The car's `orderNumber` and the ordering adapter contract are unchanged. |
| 1.0.0 / 2026-11-05 / FUCQ-66 | Adds the manual claim binding, exact versioned claim/review/release/current reads, immutable quote/receipt conventions, pending 202 mapping and expiry handler on existing foundation ports. Existing keyed manual timings are pinned without another default source. No schema/migration or existing contract meaning changes. Deterministic backend fixtures/trials are recorded; required configured PostgreSQL proof remains blocked and no built/deployed or diagram-render claim is made. |
| 1.0.0 / 2026-11-05 / FUCQ-103 | Adds trusted snapshot reads, the bounded monthly-points/preference-weight projection, no-write demand/fit preview and intentional dated publishing. A narrowly validated successor may adopt `employee.recommendation.v1.preferenceWeights` over an unchanged legacy calibration; historical rows/quotes and legacy employee-importance output remain intact. Activation and rendered integration evidence are tracked separately until verified. |
| 1.0.0 / 2026-11-07 / FUCQ-95 | Extends the activity read model additively with `lastSuccessfulCheck`, `searchEvidence`, `sourceStatus`, `currentOffer` (with `href`), `offer-closed`/`searching` states and offer `createdAt`, read from stored allocation receipts and `tick_runs`. No new producer, schema, policy key or command. |
| 1.0.0 / 2026-11-05 / FUCQ-95 | Adds injected employee-only activity GET through the existing shared HTTP boundary, with strict query/context rejection, current-run/no-store reads and explicit missing composition. Consumes the existing read-only brief/receipt/offer projection; no new producer, schema, policy key, command or screen. |
| 1.0.0 / 2026-11-05 / FUCQ-83 | Source checkpoint: additive dated policy tables/migration 0002, idempotent seed, PostgreSQL and explicit memory providers, trusted Greg immutable publishing/replay and unchanged pinned reads. Existing assumptions/0003/consumers remain unchanged. Configured native policy/factory/repository proof passes with exact schema cleanup; combined offline full 1,235 total/1,230 passed/5 native skips has matching strict stamp 07aea3ec1a62. No screen or fresh diagram-render claim. |
| 1.0.0 / 2026-11-05 / FUCQ-98 | Adds backend-configured Brevo transport and private captured outbox provider attempt/acknowledgment fields, canonical retries, safe unconfirmed window expiry and graceful drain. Existing capture default, presenter projection, repository/schema, offer authority and stock/priority behavior remain compatible; live sender/inbox validation is separate. |
| 1.0.0 / 2026-11-05 / FUCQ-94 | Adds canonical editor context and server-only real unsaved preview through strict employee HTTP routes, explicit draft/base provenance, independent consent and truthful empty-equipment no. No approved recommendation downgrade, writes, holds or new screen. |
| 1.0.0 / 2026-11-05 / FUCQ-92 | Adds the pull-provider/release handler and exact persisted `stock-release` / `stock-released` receipt contract over existing clock, repository and policy ports. TEST providers and backend presentation evidence are scoped; real source/corpus, producer and runtime-consumer acceptance remain explicit. No migration, new policy key or existing consumer meaning changes. |
| 1.0.0 / 2026-11-05 / FUCQ-57 | Adds mandatory configured-provider identity classification and successful-result binding checks through the existing retained registry/current-run inventory, preserving the FUCQ-55 envelope and FUCQ-43 real guard. Actual five-WMI generated-store HTTP/in-process/start/reset proofs retain honest US/LHD, unknown and representative-image-contract states. No live authorisation, mutable stock/policy/retail change or new screen. |
| 1.0.0 / 2026-11-05 / FUCQ-112 | Adds RenewalCaseService/routes, `renewal_cases` and migration `0003`, eight dated `renewalCase.*` assumptions, keyed completed-receipt trigger consumer and same-transaction captured case-update jobs. Employee-confirmed preference remedies verify FUCQ-91 history; no allocation/priority mutation, existing port meaning change or screen. |
| 1.0.0 / 2026-11-05 / FUCQ-55 | Additive three-identity lookup/HTTP envelope and same-entry offline profile, with exact tiny selected-store packaging only. Preserves exact run/configuration/source identity, typed outcomes and presentation provenance; reuses existing registry, repository and shared gate. No new policy or storage meaning; scoped lookup/HTTP/offline checks and final23/99/125/133integrated whole suite passed (820pass,2configuredSQLskips; stampc06d774bea5a). |
| 1.0.0 / 2026-11-05 / FUCQ-133 | Adds immutable pinned comparison-policy preparation, pure seeded fictional cohort/stock/releases, the comparison.* assumptions above, explicit what-if overlays and reproducible input manifests. Limited structural fixtures are labelled synthetic; corpus reads require exact retained identity. No runtime route, live-state write, policy publication, migration or existing contract meaning change. |
| 1.0.0 / 2026-11-05 / FUCQ-125 | Adds finite named input catalogue/preparation, explicit unavailable business capabilities, presenter read/reset routes, trusted optional85 fixture selection and existing cookie helper reuse. No new reset/repository schema/policy defaults/dependencies. |
| 1.0.0 / 2026-11-05 / FUCQ-99 | Adds Greg-only current-run saved-demand/actual-outcome/stock projection with per-aggregate brief/policy versions, canonical small-count banding (`greg.demand.smallCountThreshold`), optional registered model-line essential and truthful backend presentation/scenario contract. Reuses repository/identity/clock/shared gates without migrations or existing method/retail changes. |
| 1.0.0 / 2026-11-05 / FUCQ-23 | Additive retail member decision and exact display facts; representative v1 fields and caps remain compatible. The card/refinement consume exact decisions, with truthful mixed-version fallback. No scoring retune, policy key or GCSP transaction change. |
| 1.0.0 / 2026-11-05 / FUCQ-30 | Adds local exact/group exclusion, retail predicate, confirmed preference/essential change and reversible undo/reset actions. The shared canonical helper replaces duplicate FUCQ-91 field-change/no-op logic while retaining its public command, transaction, versioning, audit and consent semantics. Complete read-only employee decisions recompute through existing policy/ranker gates. No new policy key, durable lifecycle operation or existing contract meaning change. |
| 1.0.0 / 2026-11-05 / FUCQ-113 | Adds closed LearningRecord schema v1, validator and stateless observed current-run projection over public repository/identity/clock ports. Historical brief versions, independent pending/accepted/selected/decline/expiry states and explicit unknown historical choice/context/terms preserve provenance and privacy. Backend contract fixtures only; generator, manifests, real corpus and outcome-producer integration remain outstanding. |
| 1.0.0 / 2026-11-05 / FUCQ-65 | Adds ManualContextService, five read ports, guarded account/draft/stock routes and assumed `manual.context.v1`. Existing identity/time/policy/repository and typed FUCQ-29 gates remain authority. Additive JSON/receipt conventions preserve consumers. Backend presentation fixtures cover synthetic/mapped employee reads; claims/quotes/expiry, screens, live integration and diagram rendering remain separate. |
| 1.0.0 / 2026-11-05 / FUCQ-85 | Adds repository currentRun/resetRun, persisted DemoClock/registry/startup/reset and presenter HTTP binding. Adds canonical `clock.commands.v1`, `clock.handler.order.v1`, `clock.scenario.v1`; additive inventory snapshot retains allocator provenance. Same identity authority and employee time port; no existing consumer meaning changes. Backend response fixtures and memory/SQL-driver parity; managed PostgreSQL and draw.io rendering remain unverified. |
| 1.0.0 / 2026-11-05 / FUCQ-29 | Adds the stateless employee recommendation consumer and `employee.recommendation.v1` calibration through the existing PolicyService. Reuses exact snapshots/typed terms, context and clock ports; no existing method meanings change. The authorised trusted cash-filter opt-out preserves retail defaults and avoids invented employee prices. |
| 1.0.0 / 2026-11-05 / FUCQ-53 | Implements seeded target-format stock references and enabled-profile delivered/current VIN association, immutable source/version replay and whole-owned-inventory collision bounds. Adds `runs.versions.syntheticIdentityInventory` metadata through the existing repository port, plain visibility/provenance/failure projection and the independent offline checksum checker. Allocation algorithm/bounds are versioned artifact data; no active scheme assumption or existing consumer meaning changes. |
| 1.0.0 / 2026-11-05 / FUCQ-84 | Implements the agreed identity component and shared HTTP context boundary, run-scoped fictional principal/slot/session seeding, presenter-controlled acting cookies, role and persisted resource ownership guards. Adds `identity.demo.principals`, `identity.session.durationSeconds` `identity.session.clock` and `identity.session.sameSite` to the canonical policy seed without changing existing policy values or contract meanings. Backend context/refusal fixtures and deterministic adapter/HTTP tests protect downstream consumers and retail/gate continuity; managed PostgreSQL execution remains unverified. |
| 1.0.0 / 2026-11-04 / FUCQ-81 | Implements the existing TransactionRepository through `createMemoryRepository({ store })` / `createPostgresRepository({ schema?, migrate? })`; `0001_transaction_foundation.sql` creates 17 foundation tables with additive JSONB payloads, generated scoped keys/foreign keys and partial occupying-car uniqueness. Six policy tables remain FUCQ-83 migration `0002`; no interface meaning changes. Backend outcomes: `server/test/fixtures/gcsp-repository-outcomes.json`. Local scoped evidence is 37 passes across the memory contract and SQL-driver doubles, with two explicit unset-URL skips for the live PostgreSQL contract and native constraints; real SQL execution remains unverified. |
| 1.0.0 / 2026-11-04 / FUCQ-82 | Additive clarification: common discriminant is `status`; preserve actual FS&UK and RR&Production source names without asserting a UKNSC mapping. File provider/seed implementation, exact pin semantics, explicit provider injection, the `eligibility.context.mapping` key and presentation evidence are recorded above; no contract meaning or version change. |
| 1.0.0 / 2026-11-04 / FUCQ-80 | Initial foundation contract; all table/method names are draft `contract.storageVocabulary.v1` / `contract.portVocabulary.v1`; brief numeric scale `brief.slider.scale`; transaction key encoding `transaction.idempotency.keys.v1`; deployment migration ledger `repository.migrationLedger.scope`; presenter commands/order `clock.commands.v1` / `clock.handler.order.v1`. Behavioural/identifier assumptions and source dates are catalogued above. |

Morning review should focus on the assumed manual order-review phase and the explicit tie-break/seed choices. They are revisable synthetic defaults, not additional approved BMW behaviour. Numeric monthly prices/allowances require labelled source rows from FUCQ-82; this document does not invent BMW prices from eligibility matrices.

The FUCQ-80 contract baseline was documentation only. The FUCQ-81/82 backend implementations add no screen or UI component; their presentation fixtures and checks are recorded above. The [experience contract](experience-quality.md) and [shell/palette and Used Cars body reference](screens/README.md) remain binding for implementing stories; screenshots are not applicable to this document change.

## Selection ordering checkpoint · FUCQ-71

`ManualOrderService` exposes trusted employee `readTerms(context)`, `submit(context,input)` and `readOrder(context)`
ports; the exact input/projection and remaining integration gates are in [the ordering contract](manual-order-contract.md).
The existing stock `orderUuid`, seven-digit `orderNumber` and `configurationId` stay authoritative for the car; the
order's own id is the generated `orderReference` (see [Order reference](#order-reference--fucq-220)), and no approval
is generated. Internal handoff/reconciliation phases remain separate from the configured
employee-facing target approval stage.

The additive assumed canonical keys `ordering.terms.v1` and `ordering.approvalStages.v1` supply fictional versioned
terms/declarations/expiry and optional HR → sales-manager → sent-to-ordering names. They use PolicyService and its
retained versions; stored SQL versions require normal publication/activation. Missing or invalid terms fail closed.
The immutable selection snapshot is carried by the existing `pending_operations` row and selection-history receipts;
this checkpoint adds no table, migration, repository provider or independent mutable store.

Source converters accept `convertSelection(context,allocationInput,{commitSelection})`. Their existing source
authority repeats live checks, calls `commitSelection(tx)` before changing its active hold, and commits selection,
claim/hold, stock and slot in that same transaction. A refusal rolls everything back. Pending atomic conversions are
observed through source reconciliation before any ordering write; no retry or tick starts a second allocation.
The callback is trusted startup composition, never a browser-supplied function. FUCQ-108 supplies the buddy source;
it does not inherit manual-only assumptions. The retained FUCQ-66 producer has no transactional callback method yet,
so its passing read-only producer test remains the labelled two-transaction compatibility boundary. Actual producer
integration, account/runtime consumers, configured native PostgreSQL/reopen and final validation remain incomplete.

The synthetic ordering provider persists scoped idempotent receipts in the repository. Every attempt reconciles
before resend; only matching authoritative absence permits execute. Unknown or malformed responses retain occupied
ownership, and unsupported/rejected outcomes never fabricate a confirmation. Reconciliation registers on DemoClock's
existing `pending-reconciliation` stage. Backend presentation fixtures cover validation, pending, failure and actual
approval status; rendered consumer evidence belongs to FUCQ-72.

## Order reference · FUCQ-220

Each order created through `ManualOrderService` (manual cart `submit` and buddy `submitSource`) gets its own server-generated
reference such as `GCSP-000123`. The car's seven-digit `orderNumber` is unchanged and stays the car's own fact.

- **Format:** assumed canonical key `ordering.reference.v1`, `{ schemaVersion: 1, prefix, digits, first }`, read through
  PolicyService at the run's policy version. A missing or invalid entry fails closed: no order is created.
- **Generated once:** inside the transaction that inserts the `selection-order` row, as the highest number already used in the
  run plus one (starting at `first`). It never derives from personal data or an internal id.
- **Stored:** `payload.selection.orderReference` (the immutable snapshot, also in the `selection-received` receipt) and a
  top-level `orderReference` on the `pending_operations` row. The repository key `['orderReference']` is unique per run
  and ignores rows without one.
- **Idempotent:** a repeated command, reload, restart or lost-response retry takes the existing `selection-order` row and
  returns its stored reference; no second row or number is made.
- **Read-only projections (additive):** `ManualOrderService` `orderReference`, the offer read `selection.orderReference`
  and lifecycle `source.orderReference` (order progress). Orders created before this change read `null`; none is invented.
- **Migration:** additive `0006_order_reference.sql` adds a PostgreSQL partial unique index on `(run_id, data->>'orderReference')`
  where present. No table is added and the ordering adapter's external contract is unchanged.

## Scheme display names · FUCQ-218

Assumed canonical key `scheme.displayNames.v1`, `{ schemaVersion: 1, names: { <schemeId>: <name> } }`, read through PolicyService
by `ManualContextService`. Each account `histories[]` entry gains an additive `label` only when the entry names that scheme id;
the account page shows it as the history group title, a `Scheme` row on the current car and on each record (so Print record
carries it). With no name the group stays "Scheme N" and no row shows. Nothing is invented client-side.

- **Stand-ins:** approved by Gary Carter on 9 Nov 2026 until Russell supplies the real names: `choices-fs-uk` "BMW Choices",
  `choices-rr-production` "Rolls-Royce and Production Choices", `pcs-ukfs-bmw` "PCS UK FS BMW", `motorcycle-choices` "Motorcycle Choices".
- **Correction:** edit the one seed entry (status `verified` once confirmed); no consumer changes.

## Lifecycle approval stages · FUCQ-111

`LifecycleApprovalService` (`server/gcsp/lifecycle/approvals/`) owns one approval lifecycle per acknowledged FUCQ-71
`selection-order` operation, keyed by its allocated `orderUuid`, for manual (`cart`) and buddy (`buddy-offer`) sources.
The stage list is `selection received` followed by the order's pinned `ordering.approvalStages.v1` snapshot; HR approval
is present only when that key contains it. A later active policy never relabels an existing order.

Public reads `read(context,{orderUuid})` and `listOrders(context)` require an employee, Greg or presenter session; an
employee sees only their own orders. Routes `GET /api/gcsp/orders/progress?orderUuid=` and `/api/gcsp/orders/progress/all`
discard browser identity and run claims. The frozen server-internal `stagePort()` exposes the same two methods for
DemoClock handlers without a role check, still bound to the current run and environment; it has no route. FUCQ-116
consumes it as `lifecycleStages`. The view is `lifecycle.stages.v1` revision 2: run, order, employee, slot, renewal
identity (`renewalAuthority` `validated` only from the order's own slot renewal, or the employee renewal for that same slot; otherwise `missing` and `renewalId: null`),
source selection operation and versions, top-level pinned `policyVersion` with per-key provenance, `lifecycleRevision`,
DemoClock `asOf`, stages with state, instant and provider reference, owner, next step, outcome, blocked reason and provider
mode. Missing, pending, failed, unsupported and foreign reads return `not-found`, `unavailable` (`state: not-ready`),
`forbidden` or `stale-run`; none invents an order. `listOrders` also returns `failed` (at most 20 `{ orderUuid, status, code }`) and `failedCount`: an order with an undecodable source or a missing or malformed pinned policy row is listed there and skipped, so healthy orders are still enumerated. An unavailable or invalid shared policy source (or any other policy-wide error), an unavailable clock or repository, or a foreign run, refuses the whole list with its own status and cause.

Transitions append completed `event_receipts` rows under `lifecycle:approval:<orderUuid>` (`revision:NNNNNN`, type
`lifecycle-stage-changed`); each stage decision is one `pending_operations` row of type `lifecycle-approval-decision`
reused for every retry. No table or migration is added. Handler `lifecycle-approvals` registers in
`pending-reconciliation` and sorts before `lifecycle-documents`. Presenter ticks count keyed ticks once per tick ID, then
ask the ordering status capability (`synthetic-ordering-status:v1`, beside FUCQ-71's single adapter); startup ticks only
reconcile. Uncertain writes stay pending and are reconciled before retry; the live-shaped stub reports every write
unsupported and leaves the stage. One failing order is recorded in the handler outcome and the rest still advance.

A declined stage atomically records `lifecycle:exceptions` with the keyed event type and top-level `employeeId`,
`renewalId`, `orderUuid`, `occurredAt`, plus stage, reason, revision, transition and provider identity; the FUCQ-112
consumer opens a renewal case from it when renewal authority is validated.

| Key | Assumed default |
|---|---|
| `lifecycle.approval.ticks.v1` | HR approval 2, sales-manager approval 2, sent to ordering 1; presenter ticks |
| `lifecycle.approval.declineScenario.v1` | disabled; stage sales-manager approval; `approval-declined` |
| `lifecycle.approval.ownership.v1` | owner and next step per stage and outcome |

Response shapes for the later order progress screen are `server/test/fixtures/gcsp-lifecycle-approval-outcomes.json`.
Completed handover (FUCQ-253): once FUCQ-167's handover outcome is `completed`, reads of a `sent-to-ordering` order append the stage
named by `lifecycle.appointments.outcomes.v1` `states.completed.stage` (default `handover`), approved at the completion time with its
provider reference, and set `currentStage` to it, `outcome: handed-over` and the keyed completed owner/next step. This is derived at read
time from the appointment port; no revision is written. A missing or failing outcome read keeps the `sent-to-ordering` view.
Remaining: FUCQ-71's selection-acknowledged receipt lacks top-level `renewalId`/`orderUuid`/`occurredAt`, and no
validated renewal authority is seeded, so decline cases stay unopened in the default run; runtime composition is FUCQ-100's lane.

## Lifecycle documents and readiness · FUCQ-116

`LifecycleDocumentService` (`server/gcsp/lifecycle/documents/`) tracks the documents and vehicle-readiness steps for one
lifecycle order. It reads FUCQ-111's internal `stagePort()` synchronously as `lifecycleStages` during its DemoClock handler
`lifecycle-documents` (`pending-reconciliation`, after `lifecycle-approvals` and before `renewal-risk-cases`). When the keyed
opening stage is `approved` with a valid instant and `lifecycleRevision > 0`, the scheme's policy items open once, bound to
that revision; later revisions update only `lastObservedRevision` and existing progress is kept. Missing producer, revision 0,
unsupported mode, foreign run, unknown contract, invalid renewal authority or an unavailable read stay explicit `not-open`
reasons, never an approved stage. One order that cannot open or progress is listed in the handler outcome's `blocked[]`.

Each item has `status` (`not-started`, `waiting-for-employee`, `in-progress`, `complete`, `failed` with `reason`), `owner`
(`employee`, `scheme-team`, `retailer`), DemoClock `dueAt`, `providerReference` and its synthetic assumption and basis.
Employee items form her task list; completing one records a labelled synthetic acknowledgement, never a signature.
Scheme-team and retailer items progress through the `ordering.documentStatus.v1` capability beside FUCQ-71's single
ordering adapter (receipts `synthetic-ordering:documents:v1`); the live-shaped stub reports every write `unsupported`.
`readReadiness` is the only handover-ready authority: `ready` only when every document is complete and the car is ready.

State is one versioned projection per order in `event_receipts` (consumer `lifecycle-documents:state:v1`, event = orderUuid,
compare-and-swap in one transaction); no table or migration is added. Overdue employee items and failed items record one
completed receipt each under `lifecycle-documents:exceptions:v1`, typed by policy, with top-level `employeeId`, `renewalId`,
`orderUuid`, `occurredAt` plus the order's own `entitlementSlotId` and `renewalAuthority` from the stage view; missing
authority stays `renewalId: null`, never the employee's default renewal. FUCQ-112 opens cases from them only when
`renewalCase.lifecycle.eventTypes` selects the type; the default selection does not.

| Key | Assumed default |
|---|---|
| `lifecycle.documents.v1` | opening stage `sent to ordering` approved; agreement acknowledgement (employee, 2 days), licence check (scheme team, 1 hour), vehicle preparation (retailer, 1 day), delivery to retailer (retailer, 2 days) |
| `lifecycle.documents.scenario.v1` | no failing item; failure reason text |
| `lifecycle.documents.exceptions.v1` | `document-overdue`, `document-failed` |

Routes `GET /api/gcsp/documents`, `GET /api/gcsp/documents/readiness?orderUuid=` and `POST /api/gcsp/documents/tasks/complete`
discard browser identity and run claims. Employees see and complete only their own items; Greg and presenter may read
readiness. A producer `forbidden` read and another employee's order at any stage are refused with `forbidden`. Response
shapes for the later order progress screen are `server/test/fixtures/gcsp-lifecycle-documents-outcomes.json`; this
backend-only story adds no screen. Remaining: runtime and route composition (FUCQ-100's lane), FUCQ-114's readiness
consumer, actual producer integration evidence, native PostgreSQL and the full suite.

## Lifecycle appointments · FUCQ-114

`LifecycleAppointmentService` (`server/gcsp/lifecycle/appointments/`) lets Paula request and see a replacement handover slot.
The `ordering.appointments.v1` capability beside FUCQ-71's ordering adapter has `offerSlots`, `requestSlot`, `confirm`,
`acceptProposal` and `reconcile`. The synthetic adapter is deterministic and receipts each write once
(`synthetic-appointments:v1`). The live-shaped stub offers no slots and reports every write `unsupported`
(`live-appointments-unsupported`, with a reviewable reason), leaving the state where it was.

States: `requested` -> (`change-proposed` -> Paula accepts) -> `scheduled`. `booked` is true only when `scheduled`. Each
history row is `{state, at, providerReference}` on demo-clock time. Completion and no-show belong to FUCQ-167.

Request rule: FUCQ-111's stage port must show `sent to ordering` approved. Paula picks one of the slots the adapter offers
(from the keyed lead days, days offered, slot length and daily start times). Repeating the same request returns the same
appointment; a different slot is a `conflict`. A tick handler `lifecycle-appointments` (`pending-reconciliation`) confirms,
or proposes the next daily slot when the scenario key is on, after the keyed delay. A proposal becomes `scheduled` only when
Paula accepts it; no tick accepts for her. The startup tick only reconciles. An uncertain or timed-out write stays pending
under the same operation ID and is reconciled before any retry; only `not-found` allows the same write once more.

Storage adds no migration: one versioned projection per order in `event_receipts` (consumer
`lifecycle-appointments:state:v1`, event = orderUuid), one `pending_operations` row per step (request, confirm, accept)
and the adapter receipts above.

Routes (browser identity and run claims discarded; context is server-owned): `GET /api/gcsp/appointments?orderUuid=`,
`POST /api/gcsp/appointments/request` `{orderUuid, slotId}` and `POST /api/gcsp/appointments/accept`
`{orderUuid, proposalId}`. Employees reach only their own order; Greg and the presenter may read. Another employee is
`forbidden`; unsupported query keys are `invalid`.

| Key | Assumed default |
|---|---|
| `lifecycle.appointments.slots.v1` | opens at `sent to ordering`; 2 clear days, 3 days offered, 60-minute slots at 09:00 and 13:00 UTC |
| `lifecycle.appointments.confirmation.v1` | 1800 seconds of demo time before confirmation; 2000 ms provider call timeout |
| `lifecycle.appointments.scenario.v1` | no proposed change; proposal reason text |
| `lifecycle.appointments.ownership.v1` | owner (`employee`, `retailer`, `scheme-team`) and next-step copy per state, plus ineligible, pending and blocked |

Read model: `contractVersion`, `runId`, `orderUuid`, `employeeId`, `state`, `booked`, `slot`, `requestedSlot`,
`proposedSlot`, `proposalId`, `history`, `owner`, `nextStep`, `pending`, `blocked`, `offeredSlots`, `eligibility`,
`policyVersion`, `assumptions`, `provider`, `fictional`. Shapes for FUCQ-120 are in
`server/test/fixtures/gcsp-lifecycle-appointment-outcomes.json`:

| Case | `state` | `booked` | `owner` | Next step |
|---|---|---|---|---|
| requested | `requested` | false | retailer | Waiting for the retailer to confirm your slot. |
| proposed change | `change-proposed` | false | employee | Accept the new time to confirm your handover. |
| pending (uncertain write) | unchanged, `pending.step` set | false | scheme-team | Waiting for the scheme team to confirm the last update. |
| scheduled | `scheduled` | true | retailer | The retailer prepares your car for the handover. |

A refused write returns `unsupported` with `code`, `reason` and, once a slot was offered, the unchanged `appointment` (owner
scheme-team). This backend-only story adds no screen.

Terminal outcomes (FUCQ-167): `POST /api/gcsp/appointments/complete` `{orderUuid}` (presenter or Greg) moves a `scheduled` handover
to `completed` only when FUCQ-116's `readReadiness` reports `ready`. Not ready is a `conflict` `handover-not-ready` with
`readiness {state, documentsComplete, vehicleReady, blocking}`, the keyed `owner`/`nextStep` and the unchanged `appointment`; an absent or
failing readiness port is `unavailable` `handover-readiness-unavailable`; a non-scheduled appointment is `conflict`
`appointment-not-scheduled`. The write uses operation `appointment:<digest>:complete` under one idempotency key, is reconciled before any
retry, and records the demo-clock time and provider reference in `history` and the read model's `outcome` `{state, at, providerReference}`
(null until then). The live stub refuses it as `unsupported`. Owners and copy come from `lifecycle.appointments.outcomes.v1`, which also keys
the no-show exception type. The return purpose has no terminal outcomes.

No-show and rebooking (FUCQ-167): `POST /api/gcsp/appointments/no-show` `{orderUuid}` (presenter or Greg; no scenario key) moves a `scheduled`
handover to `no-show` (readiness is not consulted; `appointment-not-scheduled` otherwise, `appointment-update-pending` while another step is
pending; the live stub is `unsupported`). It reads the order's renewal authority from the FUCQ-111 stage port (`missing` stays `renewalId: null`),
then in the same transaction as the outcome records one `completed` receipt under consumer `lifecycle-appointments:exceptions:v1`, eventId the
no-show operation ID, eventType the keyed `exceptionTypes.noShow`, value `{employeeId, renewalId, orderUuid, occurredAt, entitlementSlotId,
renewalAuthority, exceptionType, policyVersion, providerReference, attempt, fictional}`; this is the receipt FUCQ-112 turns into a
`lifecycle-exception` case. Nothing is written to orders, holds, allocations or slots: the order stays allocated. In state `no-show` the read
model has the keyed owner/nextStep, `booked: false`, `outcome` set and fresh `offeredSlots`. Paula rebooks with the existing `request`
`{orderUuid, slotId}`: one transaction starts attempt n+1 (`attempt`, and `previousAttempts [{attempt, state, slot, outcome}]` hold the missed
one), resets the state to `not-requested` then `requested` for the new slot, and keeps `history` append-only. Attempt 1 operation IDs are unchanged;
attempt n > 1 uses `appointment:<digest>:a<n>:<step>`. Repeating the rebook returns the same appointment; another employee is `forbidden`.
`attempt` and `previousAttempts` are additive on the handover read model only. Writes keep one idempotency key per operation, reconcile before
any retry and use the server-owned principal and run. `server/test/fixtures/gcsp-lifecycle-appointment-outcomes.json` publishes the completed
and no-show response shapes (and the exception receipt keys) for the order-progress UI.

Outcome timing (FUCQ-260): a new completion or no-show is accepted only once the demo clock reaches the booked slot start plus
`lifecycle.appointments.outcomeTiming.v1` (`completeAfterSlotStartSeconds`, `noShowAfterSlotStartSeconds`, both 0 by default). Earlier is a
`conflict` `appointment-outcome-too-early` with `availableFrom`, the keyed `tooEarly` owner/nextStep and the unchanged `appointment`; nothing
is written. Completion checks readiness first. A repeat of a recorded outcome and the reconciliation of a pending one are unaffected. After a
no-show, the missed slot of this and every earlier attempt is left out of `offeredSlots` and refused by the rebook request (`invalid`).

## Lifecycle return plan · FUCQ-118

`LifecycleReturnPlanService` (`server/gcsp/lifecycle/return-plan/`) plans the return of Paula's current car in its own right,
apart from the new car's handover. It reads FUCQ-71's `selection-order` record read-only (old contract, vehicle slot, collection
location and the return mileage captured at selection) and books the return through FUCQ-114's service and
`ordering.appointments.v1` port, run with `purpose: 'return'`. Nothing here writes `employees`, `entitlement_slots` or any
contract. Only a confirmed return changes her current car, and that belongs to FUCQ-168 (returned and missed outcomes too).

Applicability: a replacement order has a plan; a new order has none (`applicable: false`, `state: null`, no appointment, no
offers). A replacement selection without its old-car record is an explicit `unavailable` (`return-plan-source-invalid`).

States: `not-planned` -> `return-requested` (appointment `requested` or `change-proposed`) -> `return-scheduled`. `scheduled` is
true only for `return-scheduled`; a requested or proposed return is never shown as scheduled. Each history row is
`{state, appointmentState, at, providerReference}` on demo-clock time. The return appointment has its own projection, operation
IDs (`return-appointment:`) and provider references, so it can never be mistaken for the handover.

Request rule: Paula chooses `same-visit` (the return books the handover's own scheduled slot) or `separate` (a slot the adapter
offers from the keyed days, filtered to start after the handover ends and within the keyed days after it). Both need the
handover `scheduled`; `separate` also accepts `completed`, so the return can still be planned after collection (FUCQ-251;
`same-visit` then shows "Your new car has already been handed over."). A new order, or a handover not yet in a required state, is a `conflict`; an unknown choice or an unoffered
slot is `invalid`. Repeating the same request returns the same plan; a different choice or slot is a `conflict`. The return location
(FUCQ-497, owner ruling 30 November 2026) is the stored Return Location for every order with an existing vehicle, manual or buddy
(`kind: 'return-location'`, `locationId`, `label` the full address, rule `handover-retailer` once a choice is made), and `null`
for an order with no existing vehicle. One row is stored in `return_locations` (V497_1, reference data): BCA, Blackbushe Airport.
PI held: none (a business address). It replaces the earlier collection-location and buddy home-address labels (FUCQ-194). The tick handler
`lifecycle-return-appointments` (`pending-reconciliation`) confirms, or proposes, after the keyed delay as the handover does;
a proposal becomes `return-scheduled` only when Paula accepts it.

Appointment service options added in FUCQ-118 (handover defaults unchanged): `purpose` ('handover' | 'return', namespacing the
state consumer, handler, operation and command IDs), `ownershipKey`, `slotSource` (replaces `offerSlots`) and `requestFields`
(extra request keys kept on the projection as `plan` and compared on repeats).

Storage adds no migration: one versioned projection per order in `event_receipts` (consumer
`lifecycle-return-appointments:state:v1`, event = orderUuid), one `pending_operations` row per step and the adapter receipts of
FUCQ-114.

Routes (browser identity and run claims discarded; context is server-owned): `GET /api/gcsp/return-plan?orderUuid=`,
`POST /api/gcsp/return-plan/request` `{orderUuid, choice, slotId}` and `POST /api/gcsp/return-plan/accept`
`{orderUuid, proposalId}`. Employees reach only their own order; Greg and the presenter may read. Another employee is
`forbidden`; unsupported query keys are `invalid`.

| Key | Assumed default (synthetic demo assumption) |
|---|---|
| `lifecycle.return.options.v1` | choices `same-visit` and `separate` with labels; both need the handover `scheduled`, and `separate` also accepts `completed` (FUCQ-251); separate slots from 2 clear days, 10 days offered, 60-minute slots at 09:00 and 13:00 UTC, starting after the handover and within 7 days of it; location `handover-retailer` |
| `lifecycle.return.ownership.v1` | owner and next-step copy per return state, plus ineligible, pending and blocked |
| `lifecycle.appointments.slots.v1`, `.confirmation.v1`, `.scenario.v1` | reused unchanged (HLD review Q19) |

Read model: `contractVersion`, `runId`, `orderUuid`, `employeeId`, `applicable`, `state`, `scheduled`, `oldContractId`,
`vehicleSlotId`, `currentCar` (read-only account identity), `returnMileage` (`{value, unit: 'mi', recordedAt, source: 'selection'}`),
`choice`, `location`, `appointment` (the return appointment read model), `handover` (state, booked, slot, provider reference),
`slot`, `requestedSlot`, `proposedSlot`, `proposalId`, `providerReference`, `history`, `owner`, `nextStep`, `pending`, `blocked`,
`choices` (each `{id, label, available, reason, selected}`), `offeredSlots` per choice, `policyVersion`, `assumptions`,
`fictional`. Shapes for FUCQ-120 are in `server/test/fixtures/gcsp-lifecycle-return-plan-outcomes.json`:

| Case | `state` | `scheduled` | `owner` | Next step |
|---|---|---|---|---|
| handover not yet scheduled | `not-planned` | false | employee | Confirm your new car's handover first, then plan the return. |
| return requested | `return-requested` | false | retailer | Waiting for the retailer to confirm your return slot. |
| proposed change | `return-requested` (`appointment.state` `change-proposed`) | false | employee | Accept the new time to confirm your return. |
| return scheduled | `return-scheduled` | true | retailer | Keep driving your current car until the return. |
| new order | `null` (`applicable: false`) | false | none | none |

A refused write returns `unsupported` with `code`, `reason` and, once a slot was offered, the unchanged `plan`. This
backend-only story adds no screen.

## Lifecycle return outcomes · FUCQ-168

The return plan (FUCQ-118) gains the terminal outcomes of a scheduled return, recorded apart from the return appointment
and from the new car's handover. Physical return stays outside the main walkthrough, so the confirmation comes from the
synthetic adapter, and only when `lifecycle.return.outcome.v1` is enabled (off by default; the default journey is unchanged).

Port: the outcome step of `ordering.appointments.v1` (`server/gcsp/adapters/synthetic-return-outcomes.js`), passed to
`LifecycleReturnPlanService` as `outcomes`, with `confirmOutcome(operation, now)` and `reconcile(operation)`. The synthetic
provider answers `in-progress` before the keyed time, then the pinned outcome once (receipts `synthetic-return-outcomes:v1`,
references `SYN-RET-`). The live-shaped stub refuses with `live-return-outcomes-unsupported` and nothing changes.

Recording: tick handler `lifecycle-return-outcomes` (`pending-reconciliation`, registered after
`lifecycle-return-appointments` and before `renewal-risk-cases`). On a presenter tick, once the return appointment is
`scheduled` with no pending write, it opens one `pending_operations` row (`lifecycle-return-outcome`, stable ID
`return-outcome:<digest>:outcome`) and one projection (`event_receipts`, consumer `lifecycle-return-outcomes:state:v1`,
event = orderUuid). The operation pins the outcome and the time (slot end plus the keyed delay). An uncertain or timed-out
write stays pending under the same operation ID and is reconciled first; only `not-found` allows the write again, and the
startup tick only reconciles. In the same transaction as the outcome:

* `returned` applies `return-confirmed` to the current-car relationship (below);
* `missed` leaves the current car alone and records the keyed lifecycle-exception receipt: consumer
  `lifecycle-return:exceptions:v1`, event `<orderUuid>:return-missed`, event type from the key (`return-missed`, its own type
  since FUCQ-259 so the case is not read as a missed handover, selected by `renewalCase.lifecycle.eventTypes`), value `{employeeId, renewalId, orderUuid, occurredAt, exceptionType,
  oldContractId, entitlementSlotId, renewalAuthority, location, appointment, providerReference, policyVersion, fictional}`.
  The renewal-risk trigger opens one case from it.

Read model additions (`GET /api/gcsp/return-plan`, no new route): states `returned` and `return-missed` (`scheduled` false);
`outcome` `{state, at, location, appointment: {purpose: 'return', slotId, slot, providerReference}, providerReference,
oldContractId}` or `null`; a history row `{state, appointmentState: null, at, providerReference}`; `relationship` (below);
owner and next step from the key. An uncertain outcome shows `pending.step: 'outcome'`; a refused one shows `blocked`.
Shapes are in `server/test/fixtures/gcsp-lifecycle-return-plan-outcomes.json`:

| Case | `state` | `owner` | Next step | `relationship.currentCar` |
|---|---|---|---|---|
| returned | `returned` | retailer | Your current car has been returned. Nothing more is needed from you. | the new car once its handover is confirmed, else `null` |
| missed | `return-missed` | scheme-team | The scheme team will contact you to rearrange the return of your current car. | the old contract, still held |

### Current-car relationship

`server/gcsp/lifecycle/current-car/` holds Paula's relationship per exact order: the old car by contract and slot (none for a
new order), the new car by `orderUuid` until delivery (VIN only when a completion supplies one). Only two confirmed events
change it: `handover-completed` and `return-confirmed`. Acceptance, approval and scheduling never call it. Storage adds no
migration: a projection (consumer `lifecycle-current-car:state:v1`, event = orderUuid) and one receipt per event
(`lifecycle-current-car:events:v1`, event `<type>:<orderUuid>`). A repeat is a no-op; changed input is a `conflict`
(`idempotency-input-changed`). Another employee is `forbidden`; another contract is `conflict`
(`current-car-identity-mismatch`); a return on a new order is `conflict` (`return-not-applicable`).

Shape: `{contractVersion: 'lifecycle.current-car.v1', runId, orderUuid, employeeId, currentCar, oldCar: {contractId, slotId,
status: 'held' | 'returned', returnedAt, providerReference, location} | null, newCar: {orderUuid, configurationId, status:
'on-order' | 'collected', collectedAt, vin, providerReference}, changes: [{type, at, providerReference, appointment}],
fictional}`. `currentCar` is `{kind: 'order', orderUuid, vin}` once collected, else `{kind: 'contract', contractId, slotId}`
while the old car is held, else `null`. The account's contract records are not rewritten; their consumers move to this
relationship in a later story.

FUCQ-252: `GET /api/gcsp/manual/account` adds `currentCarRelationships` (every recorded relationship for the employee, by
`listCurrentCars(repository, context)`, in this shape) only once a handover or return is confirmed; otherwise the field is
absent and the account is unchanged. The account page's current-car card follows it: a contract the relationship no longer
holds as current is not shown as current, a collected order is, and a return before handover shows "No current car".

FUCQ-167's handover completion calls `applyCurrentCarEvent(tx, runId, event)` in the same transaction as the `completed`
outcome (handover purpose only), with `{type: 'handover-completed', orderUuid, employeeId, occurredAt, providerReference,
appointment: {purpose: 'handover', slotId, providerReference}, vin?}`; a refused, uncertain or not-ready completion changes
nothing. An order with no selection record has no relationship and completes unchanged. Callers outside a transaction use
`recordCurrentCarEvent(repository, systemContext, event)`.

| Key | Assumed default (synthetic demo assumption) |
|---|---|
| `lifecycle.return.outcome.v1` | off; outcome `returned` (or `missed`); 1800 seconds of demo time after the slot ends; exception type `return-missed`; owner and next step per outcome |

This backend-only story adds no screen.

## Current-car feedback in recommendations (FUCQ-371)

The existing recommendation service applies the saved current-car rating and Same again. One canonical assumed entry, `employee.currentCarFeedback.v1` in `server/gcsp/policy/seed-v1.json`, holds every rule: rating classes (4-5 positive, 1-2 negative, 3 or unset neutral), the `similarity` and `sameAgain` fact dimensions, the `improvement` rule and `precedence` (`gates`, `sameAgain`, `rating`, `preferences`). The evaluator reads it only when a request carries feedback; other requests are unchanged (no extra read, no new fields). A missing or invalid entry, or a pinned version without it, applies no effect and records `feedback: { applied: false, reason: 'feedback-policy-unavailable' }`.

* **Request.** `recommend`, the stored-subject evaluator and the unsaved preview accept optional `currentCarRating` and `sameAgain` in exactly the stored shapes (`currentCarRatingValid`, `sameAgainValid`); anything else is `invalid`. A request can never carry the baseline.
* **Baseline.** The provider source may add `currentCar: { contractId, source: { mode, sourceVersion, observedAt }, facts }`, built by the pure `projectCurrentCarBaseline` from the employee's current contract (`server/gcsp/recommendation/current-car.js`). Absent fields stay unknown. A rating or Same again for another `contractId`, or with no baseline, is neutral and recorded.
* **Evaluation.** Only after all gates pass, so feedback never relaxes a gate. Similarity and continuity need every dimension confirmed equal on both sides (`similar`/`same`); one confirmed difference is `different`; otherwise `unknown`. Positive improvement is `proven` only when `scorePreferences` shows no confirmed expressed preference worse and at least one better. Same again overrides rating and category ranking: only continuity matches stay, each with a null score, so the shared ranker (FUCQ-381) orders them by points use, then stock identity. Retained categories, importance and rating are untouched.
* **Decision record.** Each decision under feedback carries `feedback: { policyKey, policyVersion, applied, rating: { value, class }, sameAgain, baseline: { contractId, sourceVersion } | null, similarity, improvement, continuity, effect: none|kept|omitted, reasonCode }`; `versions.feedback` is `policyKey@policyVersion+baselineSourceVersion` and is also on the top-level `versions` when applied.
* **Codes.** Omission is a blocker (`gateStatus` `ineligible`, never `unknowns`): `feedback-similar-omitted`, `feedback-not-similar-or-better`, `same-again-different`. Kept reasons: `feedback-similar`, `feedback-improvement` (with `keys`), `same-again-match`. Inert `reasonCode`s: `feedback-neutral`, `feedback-baseline-unavailable`, `feedback-contract-mismatch`, `feedback-different`, `feedback-similarity-unknown`, `gate-not-passed`.
* If every candidate is omitted the state is `no-viable-stock`; evaluation never searches, reserves, allocates or orders.


## Native generated stock · FUCQ-538 (26 November 2026)

The complete original F538 contract ports the retained Node generator/run-stock source and Main generated tranche, including F229/F231/F310. Data strategy is **specified: existing PostgreSQL 17/application services**, from the migration replacement contract of 13 November (persistence section); this increment adds internal Java adapters, not another engine, store or pipeline. The selected `generated-stock` provider reuses the current pull, receipt, clock and release transaction boundary; explicit published-demo scenarios retain their declared source, while an unavailable generated source never silently substitutes demo cars. Offline Node preparation supplies comparison evidence only; the Java runtime generates its own exact stock. Ordinary restart reuses committed generation and release state; reset retires the run without deleting retained source or prior identities.

- **Source and pins:** the retained `demo-fleet.v1` manifest `7c9cc707ab44b36f9cb5eb64b54170b25d914d5ee7e31722384c737612c45a9c` qualifies a bounded fixture/partial corpus: 240 configurations (4,530,504 bytes), two images (1,410 bytes), zero VIN mappings. Existing plan classification selects 142 entries from 154 usable; all 142 complete input digests and the complete 500-car Node output/report/inventory matched the native port in focused validation. Pin run, generator/identity versions, seed, policy, clock, corpus dataset/version/manifest, configuration plan, visibility and scenario guarantee. All assumptions are read through PolicyService. Exact source evidence and unknown fields remain intact.
- **Authority/keys:** existing `(environment_id,run_id,order_uuid)` `stock_cars` rows hold generated cars in `unreleased` state; immutable `configuration_id` is not an exclusive-car key. Their attributes retain complete generated row facts and a private `generatedIdentity` allocation record. The existing system-actor command receipt `stock:generate` holds the original request descriptor and generation report; identical canonical command input replays, changed input conflicts. Seven-digit order numbers are unique per run; UUID/wholesaler allocations check all retained native generator identities in the environment. No VIN is allocated.
- **Atomicity/concurrency:** load and verify immutable corpus/policy inputs outside the transaction. Serialize native identity allocation with one environment-scoped PostgreSQL transaction advisory lock, then read only selected allocation metadata, generate, insert the complete run stock and commit its report/receipt/revision together through TransactionRunner. A racing identical command returns the original receipt; conflicting input, identity collisions, invalid generation or an interrupted write commits no partial stock. Reset's existing active-run guard prevents late old-run writes.
- **Read/release:** generated pulls use the run's committed rows ordered by exact order number, grouped by planned window; use the existing tranche provider/validator, preserving confirmed Production priority. Release receipts reconstruct visible stock on restart. Unreleased cars whose availability ends at or before the pull time are omitted and recorded in a sorted in-memory expired-ID collection, as Node generated-provider.js does; a new provider rebuilds that collection on its next pull from committed rows and release receipts. No new persisted expired state is introduced. Already released/held cars remain visible and retain their exact provenance and state. F229 anchors delivery beyond the full release horizon. F310's existing planning consumer omits and names unbound configurations rather than inventing bindings.
- **Workload/access:** one immutable source load per preparation; one selected allocation-metadata read across retained generated identities, one current-run generated-row read, batched stock inserts and one small report receipt/revision transaction per successful generation. Existing primary-key/run indexes and release/custody paths remain authoritative. Validation records actual rows/bytes, selected query plans, query/lock scope and measured resource peaks; no product cap or unrelated-domain query campaign is introduced. Derived in-memory plans have no authority and can be rebuilt from committed rows after restart; no source artifact must be rewritten.
- **PI held:** generated stock attributes and allocation metadata contain synthetic stock identities and configuration metadata, with no new real PI. The request/report retains the existing fictional scenario-principal reference for guarantee qualification. Existing PostgreSQL backups inherit those categories and existing retention/reset policy; immutable corpus/reference inputs contain no new real PI collected by this increment.
- **Reversal/evidence:** selecting an existing provider changes future source composition without deleting committed rows/receipts; prior run history stays immutable. Scoped real PostgreSQL/OIDC tests cover generation, tick/release/allocation, replay/conflict, stale/unavailable/expiry, ordinary process restart and F310 callers, with exact Node output comparisons. Full Java is required in canonical CI if the changed test profile/shared configuration triggers it; other full suites remain dispatcher-batch work. No UI layout/control is added, so presentation checks concern unchanged response/fact contracts and the existing Main flow, not a new browser gate.

F538 presenter delta: `RunClock.controls` and `NEXT_RELEASE` point-read only `report.release.windows` from the existing `(environment,run,system:stock-generation,stock:generate)` receipt. The next future generated window takes precedence; an exhausted generated schedule has no named-cue fallback. Explicit `mode:to` retains its named-time meaning, and stored presenter plans retain replay targets. No clock loader, guard, timestamp, handler order or schema changes.

F538 measured native workload (PostgreSQL 17.12, 500-car retained input, 26 November): complete generated row JSON 24,404,266 bytes and stored attributes 25,802,836 bytes; one atomic JSONB batch insert. Generation took 1,604 ms in the focused fixture. Allocation metadata projection returned 500 rows in one bitmap-heap loop (22.417 ms); current-run complete projection returned 500 rows in one index-scan loop (75.389 ms), zero temporary blocks. Sorting the complete JSON in PostgreSQL had written 25,520 KiB to temporary disk, so the adapter now sorts Java references by validated seven-digit order number/canonical UUID after closing the read. These are local observations at 500 rows, not growth or hosted latency guarantees; retained-environment allocation work remains proportional to its complete identity inventory. The environment lock covers inventory read/generation/batch insert/receipt commit; immutable file loading remains outside it. Native plans and full scoped results are recorded in `docs/gcsp/evidence/fucq538/generated-stock-port-2026-11-26.md`.
