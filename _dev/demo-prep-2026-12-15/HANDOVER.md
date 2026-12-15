# Handover: GCSP Buddy client demo prep (15 Dec 2026, for the 16 Dec demo)

Goal: Gary demos the hosted dev build (https://gcsp-buddy-dev-web.onrender.com/gcsp/, branch `gcsp-poc-dev`,
auto-deploys) to a client on 16 Dec. The happy path must work and the UI must look finished.
Read first: `_dev/demo-prep-2026-12-15/talk-track.md` (run sheet, click path, talk track, live-verified notes).

## Done and pushed to gcsp-poc-dev (all verified on live)
- Background 30 s refresh no longer blanks Your cars / Order progress / Activity (commit 9c1d4af5c).
- Paula "Same again" matches the Touring 320i (seed configurationId); Greg history endpoint `GET /api/gcsp/v1/greg/history`
  with 12 seeded weekly releases + live ones (`_dev/demo-prep-2026-12-15/greg-history-contract.md`).
- Greg lands on `/greg/overview` (Scorecard, option A of `docs/gcsp/mockups/greg-dashboard-2026-12-15/`), Next order tab,
  "Cases, policy and detail" links page. Trend tiles compare weekly (non-live) releases.
- Offer polish: car photo, paint, hidden "not supplied" rows, no midpoint "than you prefer" tradeoffs, activity time on run clock.
- Ids/jargon hidden on presenter, Greg demand/policy/plan; renewal shown as "Renewal by 30 Jan 2027".
- Live scenario left reset (Day 1, waiting for preferences).

## Decisions (Gary)
- Personas: Paula = Same again, Alex = new prefs, Jordan = Buddy not engaged. Reset live freely. Seeded Greg history plus live.
  Demo on hosted dev. Greg design A Scorecard + Next order.
- 15 Dec, late: Gary asked to "Try 100 cars" per release (was 6). In progress, see below.
- 15 Dec, night (Gary, leaving it running overnight): fix the code first. Fallbacks in order: (1) upgrade the hosted
  dev API to Render Standard 2 GB ($25 for a month), and Claude may make that change itself; (2) back to the 6-car demo
  release. If the code fix only fits 40 to 60 cars, upgrade and show 100 instead. Demo is in the afternoon of 16 Dec:
  freeze live 2 hours before, rehearse, reset to Day 1.

## 100 cars per release: trialled 15 Dec, NO-GO, live stays on demo (6, 3, 3)
- Gary: "If it works, switch live to 100 cars." Local trial (generated-stock, Main reset, first release) did not work:
  - Reset generates 500 cars (5 x 100) and fails with OutOfMemoryError at 384m and 512m heap
    (`GeneratedStockPreparation` insert and digest); hosted heap is about 384 MB. Needs about 1 GB, or a code change.
  - Hosted image lacks `server/data/gcsp/vehicle-evidence/fleet-plan.json`: reset returns 503 scenario-preparation-incomplete.
  - Paula "Same again" gets no offer: her Touring 320i configuration never appears in generated stock; the hosted
    corpus has no 3 Series Touring at all. Alex is offered a 2 Series Coupe 220i instead of the 1 Series Hatch.
  - Greg's live bar (100 cars, 1 Buddy) would dwarf the seeded 22 to 32 car weeks and read as a poor result.
- To make 100 work later: stream or chunk generation (or a 1 GB plan), ship fleet-plan.json, guarantee a same-again
  Touring for Paula, scale the Greg seed, then rehearse. Evidence: /tmp/gcsp-demo-prep/gen100/ (local scratch).

## Why Node did 100 and Java can't yet (analysis, 15 Dec evening)
- Same design: Node also used generated-stock, from `server/data/gcsp/vehicle-evidence/demo-fleet.v1` (7 model lines:
  X1, 2 Series Coupe, 1 Series, i5, X2, 3 Series Touring M340i, i4). The Java port works (100 per release at 1 GB heap).
- Java gaps: (1) memory: reset builds all 500 cars plus JSON copies and a full canonical digest in one go, peaking
  about 900 MB; hosted API is Starter 512 MB (about 384 MB heap). (2) The image ships `fleet-source.v1` (only 4 lines, no
  Touring) and omits `fleet-plan.json`. (3) Generated Touring is M340i, so Paula's same-again 320i never matches.
- Fastest credible fix for the demo: hosted API plan to 2 GB (Gary's cost call), ship `demo-fleet.v1` and its plan file
  and point `GCSP_VEHICLE_EVIDENCE_STORE` at it, provider `generated-stock`, align Paula's current car to a generated
  Touring configuration (or guarantee one), scale the Greg seed to about 100 a release, then rehearse.
  Durable fix later: chunk generation and digest so 500 cars fit in 512 MB.

## Known leftovers (not demo-blocking)
- `apps/gcsp-web/e2e/navigation-parity.test.mjs` still expects Greg to land on `/gcsp/greg/plan`.
- `presenter.client.spec.ts` / `kit/presenter-actions.spec.ts` storage-spy tests fail on this Mac (Node 26, repo pins 24),
  also on the code before these changes.

## 100 cars on hosted dev: status 15 Dec, 18:20
- Pushed: memory fix (ca21dec81, Woody), 7-line demo-fleet stock, Paula exact same-again, Greg seed at about 100 a release,
  Greg "Still to place" for today's cars (4ddc04526), presenter writes wait 90 s (fa11f2a77), readiness shows heap (4e75a3285).
- `plan: standard` in the blueprint (a17c74e15) was NOT applied by Render: readiness says heapMaxMb 371. Render applies
  plan changes from the dashboard, not blueprint sync. Gary: Render dashboard, gcsp-buddy-dev-api, Settings, Instance type.
- Live result on Starter: Start again works; first release of 100 gives Paula her exact Touring 320i and Alex a 2 Series
  Coupe; but the API restarted mid-release on several runs (502 for about a minute). Maximus the Horse is cutting tick memory.
- Rollback: set `GCSP_SUPPLY_PROVIDER` back to `demo` in render.gcsp-buddy-dev.yaml and push.

## 100 cars on hosted dev: DONE, 15 Dec 20:45 (live is on 100 cars a release, 7 model lines, Starter 512 MB)
- Maximus the Horse's tick fix (ecc02aee4): slim plan rows, shared per-configuration facts, fewer per-employee copies;
  `JAVA_OPTS=-Xmx256m -XX:ReservedCodeCacheSize=80m -XX:+UseSerialGC`. Readiness now shows heapMaxMb 247.
- Release grid photos fixed (805e01352): tiles asked for /assets/... outside the /gcsp/ base.
- Three full live runs, two releases each: no restart; Paula exact Touring 320i in about 20 s; Alex a 2 Series Coupe.
- No $25 upgrade needed. The blueprint still says `plan: standard` (tests pin it) but Render kept Starter; revert the
  plan line to starter after the demo so the file matches reality.
- Live left reset: Day 1, waiting for preferences. Rollback is still `GCSP_SUPPLY_PROVIDER: demo`.
