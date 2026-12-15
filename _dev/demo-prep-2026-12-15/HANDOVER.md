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

## In progress: 100 cars per release
- Live uses `GCSP_SUPPLY_PROVIDER=demo` (`render.gcsp-buddy-dev.yaml`), which releases fixed windows `supply.release.windows`
  (6, 3, 3 cars). Policy `supply.release.size`=100 is read only by `generated-stock`, which the Main scenario
  (`main-successful-journey`) already requests; it has never run on hosted dev.
- A local trial (generated-stock + Main reset + first release) was started to measure: cars per release, model mix,
  whether Paula and Alex still get offers, time and memory, and whether the hosted `fleet-source.v1` evidence store works.
- Gary, 15 Dec: "If it works, switch live to 100 cars." No further confirmation needed if the trial is go.
- If the trial is go: change `GCSP_SUPPLY_PROVIDER` to `generated-stock` in `render.gcsp-buddy-dev.yaml` only (the
  evidence paths are already set), push, wait for the API deploy (`/q/health/ready`), Presenter Start again, rehearse the
  full path (scripts in `/tmp/gcsp-demo-prep/rehearsal/final.mjs`, `alex4.mjs`), reset, update the talk track.
  Roll back = set it back to `demo` and push.
- If no-go: keep 6 and tell Gary why.

## Known leftovers (not demo-blocking)
- `apps/gcsp-web/e2e/navigation-parity.test.mjs` still expects Greg to land on `/gcsp/greg/plan`.
- `presenter.client.spec.ts` / `kit/presenter-actions.spec.ts` storage-spy tests fail on this Mac (Node 26, repo pins 24),
  also on the code before these changes.
