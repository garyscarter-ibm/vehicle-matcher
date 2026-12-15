import type { GregHistory, GregRelease } from './greg-history.types';

export type GregPeriod = 'last12' | 'last4' | 'year';
export const GREG_PERIODS: readonly { readonly id: GregPeriod; readonly label: string }[] = [
  { id: 'last12', label: 'Last 12 releases' }, { id: 'last4', label: 'Last 4' }, { id: 'year', label: 'This year' },
];
export interface GregKpi { readonly label: string; readonly value: string; readonly note: string; readonly positive: boolean }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sum = (rows: readonly GregRelease[], pick: (r: GregRelease) => number): number => rows.reduce((total, row) => total + pick(row), 0);
const pct = (part: number, whole: number): number => whole > 0 ? Math.round(part / whole * 100) : 0;
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "2026-12-02" as "2 Dec", read as plain calendar parts so the viewer's time zone cannot move the day. */
export function shortDay(day: string): string {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : '';
}
export function releasesFor(history: GregHistory, period: GregPeriod): readonly GregRelease[] {
  const all = history.releases;
  if (period === 'last4') return all.slice(-4);
  if (period === 'last12') return all.slice(-12);
  const year = all.at(-1)?.date.slice(0, 4); return all.filter(r => r.date.slice(0, 4) === year);
}
export function poundsShort(gbp: number): string {
  if (gbp >= 1_000_000) return `£${Number((gbp / 1_000_000).toFixed(2))}m`;
  return gbp >= 1000 ? `£${Math.round(gbp / 1000)}k` : `£${gbp}`;
}
function trend(first: number, last: number, unit: string, suffix = ''): string {
  return first === last ? `Steady at ${first}${unit}${suffix}` : `${last > first ? 'Up' : 'Down'} from ${first}${unit} to ${last}${unit}${suffix}`;
}
export function kpisFor(history: GregHistory, rows: readonly GregRelease[]): readonly GregKpi[] {
  const released = sum(rows, r => r.released);
  // Trends run over completed weekly releases; a small same-day live release would swing them.
  const weekly = rows.filter(r => !r.live); const span = weekly.length > 1 ? weekly : rows;
  const first = span[0]; const last = span.at(-1);
  const share = (r: GregRelease) => pct(r.buddy, r.released);
  const many = span.length > 1 && first && last;
  // Shares and losses count settled releases only; today's cars are still being placed.
  const settled = weekly.length ? weekly : rows;
  return [
    { label: 'Cars released', value: String(released), note: rows[0] ? `${plural(rows.length, 'release', 'releases')} since ${shortDay(rows[0].date)}` : '', positive: false },
    { label: 'Placed by Buddy', value: `${pct(sum(settled, r => r.buddy), sum(settled, r => r.released))}%`, note: many ? trend(share(first), share(last), '%') : '', positive: !!many && share(last) > share(first) },
    { label: 'First offer accepted', value: `${pct(history.offers.accepted, history.offers.made)}%`, note: `Of ${history.offers.made} Buddy offers`, positive: false },
    { label: 'Cars not taken', value: String(sum(settled, r => r.notTaken)), note: many ? trend(first.notTaken, last.notTaken, '', ' a release') : '', positive: !!many && last.notTaken < first.notTaken },
  ];
}
