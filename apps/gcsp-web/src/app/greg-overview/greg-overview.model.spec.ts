import { describe, expect, it } from 'vitest';
import { parseGregHistory } from './greg-history.projection';
import { historyBody } from './greg-history.fixtures';
import { kpisFor, poundsShort, releasesFor, shortDay } from './greg-overview.model';
import type { GregHistory } from './greg-history.types';

const history = (): GregHistory => { const r = parseGregHistory(historyBody(), 'run-1'); if (r.state !== 'ready') throw new Error('fixture'); return r.value; };

describe('Greg overview model', () => {
  it('filters releases by period, with This year meaning the calendar year of the latest release', () => {
    const h = history();
    expect(releasesFor(h, 'last12')).toHaveLength(12); expect(releasesFor(h, 'last12')[0].releaseId).toBe('seed-02');
    expect(releasesFor(h, 'last4').map(r => r.date)).toEqual(['2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16']);
    expect(releasesFor(h, 'year')).toHaveLength(13);
    const older = { ...h, releases: [{ ...h.releases[0], date: '2025-12-30' }, ...h.releases.slice(1)] };
    expect(releasesFor(older, 'year')).toHaveLength(12);
  });
  it('builds the four tiles from the selected releases, comparing the first weekly release with the last', () => {
    const h = history(); const rows = releasesFor(h, 'last12');
    const [released, placed, accepted, notTaken] = kpisFor(h, rows);
    const total = rows.reduce((n, r) => n + r.released, 0);
    expect(released).toMatchObject({ label: 'Cars released', value: String(total), note: '12 releases since 30 Sep' });
    const weekly = rows.filter(r => !r.live); const buddy = weekly.reduce((n, r) => n + r.buddy, 0);
    expect(placed.value).toBe(`${Math.round(buddy / weekly.reduce((n, r) => n + r.released, 0) * 100)}%`);
    expect(notTaken.value).toBe(String(weekly.reduce((n, r) => n + r.notTaken, 0)));
    expect(placed.note).toBe('Up from 50% to 79%'); expect(placed.positive).toBe(true);
    expect(accepted).toMatchObject({ value: '68%', note: 'Of 229 Buddy offers' });
    expect(notTaken.note).toBe('Down from 6 to 2 a release'); expect(notTaken.positive).toBe(true);
  });
  it('words trends by direction and leaves them out for a single release', () => {
    const h = history(); const rows = releasesFor(h, 'last4'); const tiles = kpisFor(h, rows);
    expect(tiles[1].note).toBe('Up from 75% to 79%');
    expect(tiles[1].positive).toBe(true);
    const one = kpisFor(h, rows.slice(0, 1)); expect(one[1].note).toBe(''); expect(one[0].note).toBe('1 release since 25 Nov');
    const improving = kpisFor(h, releasesFor(h, 'last12').slice(0, 11)); expect(improving[1].positive).toBe(true); expect(improving[1].note).toBe('Up from 50% to 79%');
  });
  it('formats short days without time zones and spend in pounds', () => {
    expect(shortDay('2026-12-02')).toBe('2 Dec'); expect(shortDay('nonsense')).toBe('');
    expect(poundsShort(1460000)).toBe('£1.46m'); expect(poundsShort(250000)).toBe('£250k'); expect(poundsShort(900)).toBe('£900');
  });
});
