# Greg history API contract (demo prep, 15 Dec 2026)

`GET /api/gcsp/v1/greg/history`, role `greg`, bearer auth exactly like `GET /api/gcsp/v1/greg/demand`.
Same envelope conventions as the existing Greg demand endpoint (`{ "status": "ok", "value": ... }`, refusals as there).

```json
{
  "status": "ok",
  "value": {
    "runId": "demo-...",
    "asOf": "2026-12-16T11:30:00Z",
    "releases": [
      { "releaseId": "seed-01", "date": "2026-09-23", "live": false, "released": 22, "buddy": 10, "manual": 6, "notTaken": 6 },
      { "releaseId": "<real stock release id>", "date": "2026-12-16", "live": true, "released": 6, "buddy": 2, "manual": 0, "notTaken": 4 }
    ],
    "offers": { "made": 229, "accepted": 156, "declined": 64, "expired": 9, "averageHoursToAnswer": 38 },
    "declineReasons": [ { "key": "colour", "label": "Prefers a different colour", "count": 21 } ],
    "demandVsSupply": [ { "key": "G21 Touring", "label": "3 Series Touring", "wanted": 41, "released": 26 } ],
    "nextOrder": {
      "releaseLabel": "January release",
      "cars": 34, "employeesCovered": 31, "renewBy": "April", "spendGbp": 1460000, "noImmediateTaker": 3,
      "mix": [ { "label": "3 Series Touring 320i", "fuel": "Petrol and plug-in hybrid", "cars": 14 } ],
      "reasons": [ "i4 / i5 is 19 short over the last 12 releases, the biggest gap." ],
      "lastOrder": { "label": "December request", "cars": 28, "confirmedOn": "2026-12-02", "placed": 24 }
    }
  }
}
```

Rules:
- `releases` is oldest first: 12 seeded weekly releases, then one entry per real release in the current run (`live: true`).
  `released = buddy + manual + notTaken`. Seeded dates are computed relative to the run's start date (week -12 .. week -1)
  so they always precede the live releases whatever day the demo runs.
- Live entries: `buddy` = cars held/allocated by a Buddy offer, `manual` = cars taken by a manual (cart) selection,
  `notTaken` = the rest. Live offer outcomes (made/accepted/declined/expired) are added to `offers`.
- `declineReasons`, `demandVsSupply`, `nextOrder` come from the seed only. All user-facing strings: no em dashes,
  no ids, no "demo"/"synthetic"/"example" wording.
- Counts here are not privacy-banded (aggregate history across many employees).
