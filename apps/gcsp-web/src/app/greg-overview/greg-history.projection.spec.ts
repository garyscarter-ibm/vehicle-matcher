import { describe, expect, it } from 'vitest';
import { parseGregHistory } from './greg-history.projection';
import { historyBody } from './greg-history.fixtures';

describe('Greg history projection', () => {
  it('reads the contract body, oldest release first with the live release last', () => {
    const result = parseGregHistory(historyBody(), 'run-1');
    expect(result.state).toBe('ready');
    if (result.state !== 'ready') return;
    expect(result.value.releases).toHaveLength(13);
    expect(result.value.releases.at(-1)).toMatchObject({ live: true, released: 6, notTaken: 4 });
    expect(result.value.nextOrder).toMatchObject({ cars: 34, spendGbp: 1460000, lastOrder: { confirmedOn: '2026-12-02', placed: 24 } });
    expect(result.value.offers).toMatchObject({ made: 229, accepted: 156 });
  });
  it('refuses a body whose release outcomes do not add up, or that is malformed', () => {
    const bad = historyBody() as { value: { releases: { notTaken: number }[] } }; bad.value.releases[0].notTaken += 1;
    expect(parseGregHistory(bad, 'run-1').state).toBe('invalid-response');
    const dated = historyBody() as { value: { releases: { date: string }[] } }; dated.value.releases[0].date = '16 Dec';
    expect(parseGregHistory(dated, 'run-1').state).toBe('invalid-response');
    expect(parseGregHistory({ status: 'ok' }, 'run-1').state).toBe('invalid-response');
    expect(parseGregHistory(null, 'run-1').state).toBe('invalid-response');
  });
  it('rejects a body for another run and passes a refusal envelope through', () => {
    expect(parseGregHistory(historyBody('run-2'), 'run-1').state).toBe('scope-mismatch');
    const refused = parseGregHistory({ status: 'unavailable', code: 'history-unavailable', reason: 'The release history is unavailable.', retryable: true }, 'run-1');
    expect(refused).toMatchObject({ state: 'refused', refusal: { status: 'unavailable', retryable: true } });
  });
});
