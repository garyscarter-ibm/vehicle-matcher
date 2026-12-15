const released = [22, 26, 24, 30, 28, 27, 31, 29, 25, 32, 30, 28];
const buddy = [10, 13, 13, 17, 17, 17, 21, 20, 18, 24, 23, 22];
const manual = [6, 7, 6, 8, 7, 6, 6, 6, 5, 5, 5, 4];
const dates = ['2026-09-23', '2026-09-30', '2026-10-07', '2026-10-14', '2026-10-21', '2026-10-28', '2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09'];

/** Contract-shaped body for GET /greg/history: twelve weekly releases then one live release. */
export function historyBody(runId = 'run-1'): Record<string, unknown> {
  return { status: 'ok', value: {
    runId, asOf: '2026-12-16T11:30:00Z',
    releases: [...released.map((n, i) => ({ releaseId: `seed-${String(i + 1).padStart(2, '0')}`, date: dates[i], live: false, released: n, buddy: buddy[i], manual: manual[i], notTaken: n - buddy[i] - manual[i] })),
      { releaseId: 'release-live-1', date: '2026-12-16', live: true, released: 6, buddy: 2, manual: 0, notTaken: 4 }],
    offers: { made: 229, accepted: 156, declined: 64, expired: 9, averageHoursToAnswer: 38 },
    declineReasons: [{ key: 'colour', label: 'Prefers a different colour', count: 21 }, { key: 'electric', label: 'Waiting for an electric car', count: 17 },
      { key: 'points', label: 'Too many points', count: 12 }, { key: 'collection-date', label: 'Collection date too late', count: 8 }, { key: 'other', label: 'Other', count: 6 }],
    demandVsSupply: [{ key: 'G21 Touring', label: '3 Series Touring', wanted: 41, released: 26 }, { key: 'F70 Sports Hatch', label: '1 Series', wanted: 28, released: 30 },
      { key: 'G26 i4 / G61 i5', label: 'i4 / i5', wanted: 33, released: 14 }],
    nextOrder: { releaseLabel: 'January release', cars: 34, employeesCovered: 31, renewBy: 'April', spendGbp: 1460000, noImmediateTaker: 3,
      mix: [{ label: '3 Series Touring 320i', fuel: 'Petrol and plug-in hybrid', cars: 14 }, { label: 'i5 eDrive40 Touring', fuel: 'Electric', cars: 10 }],
      reasons: ['i4 / i5 is 19 short over the last 12 releases, the biggest gap.', 'Electric demand is up: 17 people declined an offer to wait for one.'],
      lastOrder: { label: 'December request', cars: 28, confirmedOn: '2026-12-02', placed: 24 } },
  } };
}
