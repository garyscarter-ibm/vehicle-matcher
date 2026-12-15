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

## Known leftovers (not demo-blocking)
- `apps/gcsp-web/e2e/navigation-parity.test.mjs` still expects Greg to land on `/gcsp/greg/plan`.
- `presenter.client.spec.ts` / `kit/presenter-actions.spec.ts` storage-spy tests fail on this Mac (Node 26, repo pins 24),
  also on the code before these changes.
