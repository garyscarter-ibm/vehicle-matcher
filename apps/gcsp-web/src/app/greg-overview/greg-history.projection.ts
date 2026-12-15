import { bad, boolean, envelope, integer, list, object, text } from '../greg-demand-policy/greg.projection';
import type { GregResult } from '../greg-demand-policy/greg.types';
import type { GregHistory, GregHistoryOffers, GregNextOrder, GregRelease } from './greg-history.types';

const day = (v: unknown): string => { const s = text(v); return /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) ? s : bad(); };
const instant = (v: unknown): string => { const s = text(v); return Number.isFinite(Date.parse(s)) ? s : bad(); };
function release(v: unknown): GregRelease {
  const o = object(v); const r = { releaseId: text(o['releaseId']), date: day(o['date']), live: boolean(o['live']), released: integer(o['released']),
    buddy: integer(o['buddy']), manual: integer(o['manual']), notTaken: integer(o['notTaken']) };
  return r.released === r.buddy + r.manual + r.notTaken ? r : bad();
}
function offers(v: unknown): GregHistoryOffers {
  const o = object(v); return { made: integer(o['made']), accepted: integer(o['accepted']), declined: integer(o['declined']),
    expired: integer(o['expired']), averageHoursToAnswer: integer(o['averageHoursToAnswer']) };
}
function nextOrder(v: unknown): GregNextOrder {
  const o = object(v); const last = object(o['lastOrder']);
  return { releaseLabel: text(o['releaseLabel']), cars: integer(o['cars']), employeesCovered: integer(o['employeesCovered']), renewBy: text(o['renewBy']),
    spendGbp: integer(o['spendGbp']), noImmediateTaker: integer(o['noImmediateTaker']),
    mix: list(o['mix'], m => { const x = object(m); return { label: text(x['label']), fuel: text(x['fuel']), cars: integer(x['cars']) }; }),
    reasons: list(o['reasons'], text),
    lastOrder: { label: text(last['label']), cars: integer(last['cars']), confirmedOn: day(last['confirmedOn']), placed: integer(last['placed']) } };
}
export function projectHistory(v: unknown): GregHistory {
  const o = object(v);
  return { runId: text(o['runId']), asOf: instant(o['asOf']), releases: list(o['releases'], release), offers: offers(o['offers']),
    declineReasons: list(o['declineReasons'], d => { const x = object(d); return { key: text(x['key']), label: text(x['label']), count: integer(x['count']) }; }),
    demandVsSupply: list(o['demandVsSupply'], d => { const x = object(d); return { key: text(x['key']), label: text(x['label']), wanted: integer(x['wanted']), released: integer(x['released']) }; }),
    nextOrder: nextOrder(o['nextOrder']) };
}
export function parseGregHistory(raw: unknown, runId: string): GregResult<GregHistory> {
  const result = envelope(raw, projectHistory);
  return result.state === 'ready' && result.value.runId !== runId ? { state: 'scope-mismatch', value: null } : result;
}
