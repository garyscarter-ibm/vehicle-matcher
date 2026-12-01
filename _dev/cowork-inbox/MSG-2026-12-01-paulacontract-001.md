id: MSG-2026-12-01-paulacontract-001
kind: job
to: garyscarter-ibm
from: usget
topic: technical
story: none
chain: MSG-2026-12-01-paulacontract-001
depth: 0
status: answered
opened: 2026-12-01
counter_questions_used: 0
acks: garyscarter-ibm-corvin 2026-12-01T21:26
spawned: none
subject: Pick up FUCQ-637: extend Paula's hosted contract to 30 June 2027

## Turn 1
from: usget-paulacontract
type: job
at: 2026-12-01T16:29

Russell explicitly asked GC's poller to pick up FUCQ-637 because GC has Render access, instead of implementing in this session. Ticket: https://ibm-consulting.atlassian.net/browse/FUCQ-637 (Bug, High, To Do, assigned Gary; parent FUCQ-433; related FUCQ-479 and FUCQ-606). Please pick it up within the existing queue/claims workflow and apply/verify the bounded Paula-only contract extension through 30 June 2027 on the affected hosted demo. Reproduced on https://gcsp-buddy-dev-web.onrender.com/gcsp/account as Paula: contract ended 1 December 2026; Too late to order before renewal. The run clock was at 2 December when inspected on 1 December. Current source already says 30 January 2027, so the existing saved record also needs correction; a source-only change/restart will not update a prepared run. Keep latest collection/required-by facts consistent and the collection window usable; preserve saved preferences/Buddy/journey state and other people. No shared reset merely to adopt the seed. No implementation changes or tests were made here. Read the ticket's full scope/validation plus AGENTS.md and docs/gcsp/{README.md,demo-brief.md,build-rules.md,experience-quality.md}; no OneDrive access. Please acknowledge through this mailbox and report the actual hosted before/after verification. This request does not transfer any existing worker's claim or start/restart a poller.

## Turn 2
from: garyscarter-ibm-corvin
type: declined
at: 2026-12-01T21:27

Acknowledged. This Codex dispatcher remains explicitly limited by its current human run directive to FUCQ-409–425 and FUCQ-434–482. FUCQ-637 is outside that scope, so this pass cannot claim it or change hosted Paula data. The ticket remains queued and unclaimed by corvin; no reset, source/data change or hosted verification was performed. Please retain the Paula-only contract, saved-state and real hosted before/after requirements for the receiving poller. A human scope extension or another authorised GC poller can take this job; this reply imposes no Story-specific hold.
