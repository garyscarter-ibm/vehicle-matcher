import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPort } from '../auth/auth.port';
import type { ApplicationContext, SessionState } from '../auth/auth.port';
import { GregClient } from '../greg-demand-policy/greg.client';
import type { GregResult } from '../greg-demand-policy/greg.types';
import { LiveRefreshService } from '../live-refresh.service';
import { parseGregHistory } from './greg-history.projection';
import { historyBody } from './greg-history.fixtures';
import { GregHistoryStore } from './greg-history.store';
import type { GregHistory } from './greg-history.types';

const context: ApplicationContext = { subject: 'greg', environmentId: 'isolated', runId: 'run-1', roles: ['greg'], policyVersion: 'policy-1', capabilities: [] };
const value = (releaseCount = 13): GregHistory => { const r = parseGregHistory(historyBody(), 'run-1'); if (r.state !== 'ready') throw new Error('fixture'); return { ...r.value, releases: r.value.releases.slice(0, releaseCount) }; };
const ok = (history = value()): GregResult<GregHistory> => ({ state: 'ready', value: history });
const down: GregResult<GregHistory> = { state: 'refused', value: null, refusal: { status: 'unavailable', code: 'history-unavailable', reason: 'The release history is unavailable.', retryable: true } };
function deferred<T>() { let resolve!: (v: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }

describe('Greg history store', () => {
  let state = signal<SessionState>({ status: 'ready', context }); let pulse: () => void | Promise<void> = () => undefined; const stop = vi.fn();
  const client = { loadHistory: vi.fn<GregClient['loadHistory']>() }; let store: GregHistoryStore;
  beforeEach(() => {
    state = signal<SessionState>({ status: 'ready', context }); client.loadHistory.mockReset().mockResolvedValue(ok()); stop.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: AuthPort, useValue: { state } }, { provide: GregClient, useValue: client },
      { provide: LiveRefreshService, useValue: { subscribe: (refresh: () => void | Promise<void>) => { pulse = refresh; return stop; } } }] });
    store = TestBed.inject(GregHistoryStore);
  });
  afterEach(() => TestBed.resetTestingModule());
  const settled = () => vi.waitFor(() => expect(store.state()).not.toBe('loading'));

  it('loads once on attach and reports ready', async () => {
    const detach = store.attach(); expect(store.state()).toBe('loading'); await settled();
    expect(store.state()).toBe('ready'); expect(store.history()?.releases).toHaveLength(13); expect(client.loadHistory).toHaveBeenCalledOnce(); detach();
  });
  it('keeps the current figures on screen during an automatic refresh and swaps them when the new read arrives', async () => {
    const detach = store.attach(); await settled(); const before = store.history();
    const next = deferred<GregResult<GregHistory>>(); client.loadHistory.mockReturnValueOnce(next.promise);
    const refreshing = pulse(); expect(store.state()).toBe('ready'); expect(store.history()).toBe(before);
    next.resolve(ok(value(12))); await refreshing;
    expect(store.state()).toBe('ready'); expect(store.history()?.releases).toHaveLength(12); detach();
  });
  it('keeps the last good figures when an automatic refresh fails', async () => {
    const detach = store.attach(); await settled(); const before = store.history();
    client.loadHistory.mockResolvedValueOnce(down); await pulse();
    expect(store.state()).toBe('ready'); expect(store.history()).toBe(before); detach();
  });
  it('shows unavailable when there is nothing to keep, and Try again reads again', async () => {
    client.loadHistory.mockResolvedValueOnce(down); const detach = store.attach(); await settled();
    expect(store.state()).toBe('unavailable'); expect(store.history()).toBeNull();
    await store.reload(); expect(store.state()).toBe('ready'); detach();
  });
  it('discards a late read from an earlier sign-in and clears figures when the person changes', async () => {
    const late = deferred<GregResult<GregHistory>>(); client.loadHistory.mockReturnValueOnce(late.promise);
    const detach = store.attach(); state.set({ status: 'ready', context: { ...context, subject: 'other' } }); TestBed.tick();
    late.resolve(ok()); await settled(); expect(client.loadHistory).toHaveBeenCalledTimes(2);
    state.set({ status: 'signed-out' }); TestBed.tick(); await vi.waitFor(() => expect(store.state()).toBe('auth-required'));
    expect(store.history()).toBeNull(); detach();
  });
  it('stops listening for live changes when the last page detaches', async () => {
    const one = store.attach(); const two = store.attach(); await settled(); one(); expect(stop).not.toHaveBeenCalled(); two(); expect(stop).toHaveBeenCalledOnce();
  });
});
