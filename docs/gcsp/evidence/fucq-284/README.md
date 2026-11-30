# FUCQ-284 browser evidence: one shell content inset

Slice A of DEV-2026-11-09-GC-056. Memory runtime over local HTTPS, system Chrome, Paula's journey, 1280x900 and 375x812, plus the presenter workspace with a presenter session.

Rerun: `GCSP_OFFLINE=1 FUCQ284_PORT=9465 TMPDIR=<owned scratch> perl -e 'alarm 600; exec @ARGV' node --test --test-force-exit --test-concurrency=1 docs/gcsp/evidence/fucq-284/browser-check.test.mjs`

results.json `shell` holds the contract per width: the page h1 x is equal on Your cars, brief, activity and offer, the crumb starts at that x, no kicker shows above the h1, and the presenter strip and its region start at that x. Before the change (FUCQ-280 evidence) the h1 x was 72/120/152/120 at 1280 and 12/16/16/16 at 375.

**Status: historical evidence (FUCQ-591, 2026-11-30).** The rerun command above no longer works: `browser-check.test.mjs` imports `scripts/gcsp-demo.mjs` and `server/test/helpers/gcsp-journey.js` (deleted by FUCQ-482) and uses a Playwright path on one collaborator's machine. It also requires `.gcsp-presenter-region`, which FUCQ-361 (a1498f9f6) removed from the shell; `server/test/gcsp-shell.test.js` now asserts its absence. No runner, script or CI job references it, and it is outside the npm test glob. The captures and `results.json` record the shell contract as it was; the current inset is pinned by `server/test/gcsp-shell-inset.test.js`.
