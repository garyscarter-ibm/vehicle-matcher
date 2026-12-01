import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPort, SessionState } from './auth/auth.port';
import { PORTAL_FETCH, RuntimeConfigService } from './auth/runtime-config';
import { RunPulseClient } from './run-pulse.client';

const ready = (): SessionState => ({ status: 'ready', context: { subject: 's', environmentId: 'dev', runId: 'run-1', roles: ['employee'],
  employeeId: 'e', policyVersion: 'p', capabilities: [] } });
const reply = (status: number, body: unknown) => ({ status, ok: status === 200, json: async () => body });
const good = { status: 'ok', value: { runId: 'run-1', clockVersion: 3, now: '2026-12-01T10:00:00Z' } };

describe('run pulse client', () => {
  const state = signal<SessionState>(ready()); const fetcher = vi.fn(); let token: string | null;
  beforeEach(() => {
    state.set(ready()); token = 'tok'; fetcher.mockReset().mockResolvedValue(reply(200, good));
    TestBed.configureTestingModule({ providers: [{ provide: PORTAL_FETCH, useValue: fetcher },
      { provide: RuntimeConfigService, useValue: { load: async () => ({ environmentId: 'dev', apiBaseUrl: 'https://x.test/api/gcsp/v1' }) } },
      { provide: AuthPort, useValue: { state, getAccessToken: async () => token } }] });
  });

  it('reads the pulse with the bearer token and no credentials, returning only runId and clockVersion', async () => {
    expect(await TestBed.inject(RunPulseClient).read()).toEqual({ status: 'ok', value: { runId: 'run-1', clockVersion: 3 } });
    const [url, init] = fetcher.mock.calls[0]; expect(url).toBe('https://x.test/api/gcsp/v1/run/pulse');
    expect(init).toMatchObject({ method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error' });
    expect(init.headers.Authorization).toBe('Bearer tok');
  });
  it('does not call the server unless signed in with a token', async () => {
    state.set({ status: 'signed-out' }); expect(await TestBed.inject(RunPulseClient).read()).toEqual({ status: 'signed-out' });
    state.set(ready()); token = null; expect((await TestBed.inject(RunPulseClient).read()).status).toBe('unavailable');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('maps stale-run, refusals, outages and invalid bodies to failure kinds', async () => {
    const client = TestBed.inject(RunPulseClient);
    fetcher.mockResolvedValueOnce(reply(409, { status: 'stale-run' })); expect(await client.read()).toEqual({ status: 'stale-run' });
    fetcher.mockResolvedValueOnce(reply(401, {})); expect(await client.read()).toEqual({ status: 'signed-out' });
    fetcher.mockResolvedValueOnce(reply(503, { status: 'unavailable' })); expect(await client.read()).toEqual({ status: 'unavailable' });
    fetcher.mockRejectedValueOnce(new Error('offline')); expect(await client.read()).toEqual({ status: 'unavailable' });
    for (const value of [{ runId: '', clockVersion: 1 }, { runId: 'r'.repeat(129), clockVersion: 1 }, { runId: 'r', clockVersion: -1 },
      { runId: 'r', clockVersion: 1.5 }, { runId: 'r', clockVersion: '1' }]) {
      fetcher.mockResolvedValueOnce(reply(200, { status: 'ok', value })); expect(await client.read()).toEqual({ status: 'unavailable' });
    }
  });
});
