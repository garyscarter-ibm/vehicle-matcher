import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPort } from './auth/auth.port';
import { LiveRefreshService, RUN_PULSE_INTERVAL_MS } from './live-refresh.service';
import { RunPulseClient, RunPulseResult } from './run-pulse.client';
import { PRESENTER_ACTION_KEY, publishPresenterAction } from './kit/presenter-actions';

// Synthetic DOM events prove orchestration, not actual hidden-tab or BFCache behavior.
describe('shared native live refresh lifecycle', () => {
  let service: LiveRefreshService; let host: Document; let visibility: DocumentVisibilityState;
  const read = vi.fn(async (): Promise<RunPulseResult> => ({ status: 'ok', value: { runId: 'run-1', clockVersion: 1 } }));
  const restored = (persisted: boolean) => Object.assign(new Event('pageshow'), { persisted });
  beforeEach(() => {
    vi.useFakeTimers(); visibility = 'visible'; host = document.implementation.createHTMLDocument('refresh');
    Object.defineProperty(host, 'defaultView', { configurable: true, value: window });
    vi.spyOn(host, 'visibilityState', 'get').mockImplementation(() => visibility);
    const auth = { state: () => ({ status: 'ready', context: { runId: 'run-1' } }), retry: vi.fn(async () => {}) };
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: host }, { provide: AuthPort, useValue: auth },
      { provide: RunPulseClient, useValue: { read } }] });
    service = TestBed.inject(LiveRefreshService);
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('starts no resource or initial read before or during registration, then shares one 30-second timer', async () => {
    const start = vi.spyOn(window, 'setInterval'); const first = vi.fn(); const second = vi.fn();
    expect(vi.getTimerCount()).toBe(0);
    service.subscribe(first); service.subscribe(second);
    expect(first).not.toHaveBeenCalled(); expect(second).not.toHaveBeenCalled();
    expect(start.mock.calls.filter(([, delay]) => delay === 30_000)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(29_999); expect(first).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); expect(first).toHaveBeenCalledOnce(); expect(second).toHaveBeenCalledOnce();
  });

  it('stops polling while hidden and rereads immediately when visible again', async () => {
    const refresh = vi.fn(); service.subscribe(refresh);
    visibility = 'hidden'; host.dispatchEvent(new Event('visibilitychange'));
    expect(vi.getTimerCount()).toBe(0); await vi.advanceTimersByTimeAsync(90_000); expect(refresh).not.toHaveBeenCalled();
    visibility = 'visible'; host.dispatchEvent(new Event('visibilitychange')); await Promise.resolve();
    expect(refresh).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(2);
    await vi.advanceTimersByTimeAsync(30_000); expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('does not start a poll for a hidden registration and ignores hidden restores', async () => {
    visibility = 'hidden'; const refresh = vi.fn(); service.subscribe(refresh);
    expect(vi.getTimerCount()).toBe(0); window.dispatchEvent(restored(true)); expect(refresh).not.toHaveBeenCalled();
    visibility = 'visible'; window.dispatchEvent(restored(true)); expect(refresh).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(2);
  });

  it('rereads only persisted pageshow restores and leaves ordinary initial pageshow silent', async () => {
    const refresh = vi.fn(); service.subscribe(refresh);
    window.dispatchEvent(restored(false)); expect(refresh).not.toHaveBeenCalled();
    window.dispatchEvent(restored(true)); await Promise.resolve(); expect(refresh).toHaveBeenCalledOnce();
    window.dispatchEvent(restored(true)); expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('isolates thrown and rejected callbacks and lets the next trigger retry them', async () => {
    const thrown = vi.fn(() => { throw new Error('consumer read'); });
    const rejected = vi.fn(() => Promise.reject(new Error('consumer promise'))); const good = vi.fn();
    service.subscribe(thrown); service.subscribe(rejected); service.subscribe(good);
    host.dispatchEvent(new Event('visibilitychange')); await Promise.resolve();
    expect(good).toHaveBeenCalledOnce();
    host.dispatchEvent(new Event('visibilitychange')); await Promise.resolve();
    expect(thrown).toHaveBeenCalledTimes(2); expect(rejected).toHaveBeenCalledTimes(2); expect(good).toHaveBeenCalledTimes(2);
  });

  it('does not overlap an unresolved callback while other consumers keep refreshing', async () => {
    let release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
    const slow = vi.fn(() => pending); const quick = vi.fn(); service.subscribe(slow); service.subscribe(quick);
    host.dispatchEvent(new Event('visibilitychange')); await Promise.resolve();
    window.dispatchEvent(restored(true)); await Promise.resolve();
    expect(slow).toHaveBeenCalledOnce(); expect(quick).toHaveBeenCalledTimes(2);
    release(); await pending; await Promise.resolve();
    host.dispatchEvent(new Event('visibilitychange')); expect(slow).toHaveBeenCalledTimes(2);
  });

  it('unregisters idempotently, removes the last listeners/timer and can register again', async () => {
    const removeDocument = vi.spyOn(host, 'removeEventListener'); const removeWindow = vi.spyOn(window, 'removeEventListener');
    const first = vi.fn(); const second = vi.fn(); const stopFirst = service.subscribe(first); const stopSecond = service.subscribe(second);
    stopFirst(); stopFirst(); expect(vi.getTimerCount()).toBe(2);
    host.dispatchEvent(new Event('visibilitychange')); await Promise.resolve();
    expect(first).not.toHaveBeenCalled(); expect(second).toHaveBeenCalledOnce();
    stopSecond(); expect(vi.getTimerCount()).toBe(0);
    expect(removeDocument).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    expect(removeWindow).toHaveBeenCalledWith('pageshow', expect.any(Function));
    window.dispatchEvent(restored(true)); expect(second).toHaveBeenCalledOnce();
    const third = vi.fn(); service.subscribe(third); await vi.advanceTimersByTimeAsync(30_000); expect(third).toHaveBeenCalledOnce();
  });

  it('root destruction detaches everything and a late promise cannot restart listeners', async () => {
    let release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
    const refresh = vi.fn(() => pending); const stop = service.subscribe(refresh);
    host.dispatchEvent(new Event('visibilitychange')); TestBed.resetTestingModule();
    expect(vi.getTimerCount()).toBe(0); release(); await pending; await Promise.resolve(); stop();
    service.subscribe(vi.fn()); host.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(restored(true));
    await vi.advanceTimersByTimeAsync(60_000); expect(refresh).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  });

  it('registers presenter publishing and cross-tab delivery once for the first consumer and removes both after the last', async () => {
    const addDocument = vi.spyOn(host, 'addEventListener'); const addWindow = vi.spyOn(window, 'addEventListener');
    const removeDocument = vi.spyOn(host, 'removeEventListener'); const removeWindow = vi.spyOn(window, 'removeEventListener');
    const first = vi.fn(); const second = vi.fn();
    publishPresenterAction(host); expect(addDocument.mock.calls.filter(([name]) => name === PRESENTER_ACTION_KEY)).toHaveLength(0);
    const stopFirst = service.subscribe(first); const stopSecond = service.subscribe(second);
    expect(addDocument.mock.calls.filter(([name]) => name === PRESENTER_ACTION_KEY)).toHaveLength(1);
    expect(addWindow.mock.calls.filter(([name]) => name === 'storage')).toHaveLength(1);
    publishPresenterAction(host); await Promise.resolve(); expect(first).toHaveBeenCalledOnce(); expect(second).toHaveBeenCalledOnce();
    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' })); expect(second).toHaveBeenCalledOnce();
    stopFirst(); publishPresenterAction(host); await Promise.resolve(); expect(first).toHaveBeenCalledOnce(); expect(second).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new StorageEvent('storage', { key: PRESENTER_ACTION_KEY })); await Promise.resolve(); expect(second).toHaveBeenCalledTimes(3);
    stopSecond(); stopSecond();
    expect(removeDocument.mock.calls.filter(([name]) => name === PRESENTER_ACTION_KEY)).toHaveLength(1);
    expect(removeWindow.mock.calls.filter(([name]) => name === 'storage')).toHaveLength(1);
    publishPresenterAction(host); window.dispatchEvent(new StorageEvent('storage', { key: PRESENTER_ACTION_KEY })); expect(second).toHaveBeenCalledTimes(3);
    const third = vi.fn(); service.subscribe(third); publishPresenterAction(host); expect(third).toHaveBeenCalledOnce();
    expect(addDocument.mock.calls.filter(([name]) => name === PRESENTER_ACTION_KEY)).toHaveLength(2);
  });

  it('uses the same hidden-page and pending-consumer guards for presenter, native and cross-tab events', async () => {
    let release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
    const slow = vi.fn(() => pending); const quick = vi.fn(); service.subscribe(slow); service.subscribe(quick);
    visibility = 'hidden'; publishPresenterAction(host); window.dispatchEvent(new StorageEvent('storage', { key: PRESENTER_ACTION_KEY }));
    expect(slow).not.toHaveBeenCalled(); expect(quick).not.toHaveBeenCalled();
    visibility = 'visible'; publishPresenterAction(host); await Promise.resolve();
    window.dispatchEvent(new StorageEvent('storage', { key: PRESENTER_ACTION_KEY })); await Promise.resolve();
    host.dispatchEvent(new Event('visibilitychange')); await Promise.resolve();
    expect(slow).toHaveBeenCalledOnce(); expect(quick).toHaveBeenCalledTimes(3);
    release(); await pending; await Promise.resolve(); publishPresenterAction(host); expect(slow).toHaveBeenCalledTimes(2);
  });

  it('isolates presenter callback failures and permanently removes presenter listeners on destruction', async () => {
    const thrown = vi.fn(() => { throw new Error('presenter consumer'); });
    const rejected = vi.fn(() => Promise.reject(new Error('presenter promise'))); const good = vi.fn();
    service.subscribe(thrown); service.subscribe(rejected); const stop = service.subscribe(good);
    publishPresenterAction(host); await Promise.resolve(); publishPresenterAction(host); await Promise.resolve();
    expect(thrown).toHaveBeenCalledTimes(2); expect(rejected).toHaveBeenCalledTimes(2); expect(good).toHaveBeenCalledTimes(2);
    const removeDocument = vi.spyOn(host, 'removeEventListener'); const removeWindow = vi.spyOn(window, 'removeEventListener');
    TestBed.resetTestingModule(); stop();
    expect(removeDocument).toHaveBeenCalledWith(PRESENTER_ACTION_KEY, expect.any(Function));
    expect(removeWindow).toHaveBeenCalledWith('storage', expect.any(Function));
    const late = vi.fn(); service.subscribe(late); publishPresenterAction(host); window.dispatchEvent(new StorageEvent('storage', { key: PRESENTER_ACTION_KEY }));
    await Promise.resolve(); expect(late).not.toHaveBeenCalled(); expect(good).toHaveBeenCalledTimes(2);
    await vi.runOnlyPendingTimersAsync(); expect(vi.getTimerCount()).toBe(0); expect(good).toHaveBeenCalledTimes(2);
  });

  it('handles a document without a window without allocating a timer', () => {
    TestBed.resetTestingModule(); Object.defineProperty(host, 'defaultView', { configurable: true, value: null });
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: host }] });
    const refresh = vi.fn(); TestBed.inject(LiveRefreshService).subscribe(refresh);
    host.dispatchEvent(new Event('visibilitychange')); expect(refresh).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  });
});

describe('run pulse from a separate operator client', () => {
  let host: Document; let visibility: DocumentVisibilityState; let pulses: RunPulseResult[]; let calls: string[]; let sessionRun: string;
  const pulse = (runId: string, clockVersion: number): RunPulseResult => ({ status: 'ok', value: { runId, clockVersion } });
  const read = vi.fn(async (): Promise<RunPulseResult> => pulses.shift() ?? pulse('run-1', 1));
  const retry = vi.fn(async () => { calls.push('retry'); });
  const tick = () => vi.advanceTimersByTimeAsync(RUN_PULSE_INTERVAL_MS);
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const subscribe = (service: LiveRefreshService) => service.subscribe(() => { calls.push('notify'); });
  beforeEach(() => {
    vi.useFakeTimers(); visibility = 'visible'; pulses = []; calls = []; sessionRun = 'run-1'; read.mockClear(); retry.mockClear();
    read.mockImplementation(async () => pulses.shift() ?? pulse('run-1', 1));
    host = document.implementation.createHTMLDocument('pulse');
    Object.defineProperty(host, 'defaultView', { configurable: true, value: window });
    vi.spyOn(host, 'visibilityState', 'get').mockImplementation(() => visibility);
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: host }, { provide: RunPulseClient, useValue: { read } },
      { provide: AuthPort, useValue: { state: () => ({ status: 'ready', context: { runId: sessionRun } }), retry } }] });
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('records the first pulse as a baseline, notifies once on a clock change and not on an unchanged pulse', async () => {
    pulses.push(pulse('run-1', 4), pulse('run-1', 4), pulse('run-1', 5), pulse('run-1', 5));
    subscribe(TestBed.inject(LiveRefreshService));
    await settle(); expect(calls).toEqual([]); await tick(); expect(calls).toEqual([]);
    await tick(); expect(calls).toEqual(['notify']); await tick(); expect(calls).toEqual(['notify']); expect(retry).not.toHaveBeenCalled();
  });

  it('re-reads the session context before notifying when the pulse run differs from the session run', async () => {
    pulses.push(pulse('run-1', 4), pulse('run-2', 1), pulse('run-2', 1));
    subscribe(TestBed.inject(LiveRefreshService));
    await settle(); await tick(); expect(calls).toEqual(['retry', 'notify']);
    await tick(); expect(calls).toEqual(['retry', 'notify']);
  });

  it('re-reads the session context once for a stale-run pulse and then notifies', async () => {
    pulses.push({ status: 'stale-run' }, { status: 'stale-run' });
    subscribe(TestBed.inject(LiveRefreshService));
    await settle(); expect(calls).toEqual(['retry', 'notify']); await tick(); expect(calls).toEqual(['retry', 'notify']);
  });

  it('stays silent when the pulse read fails or signs out and does not treat the next good pulse as a change', async () => {
    pulses.push(pulse('run-1', 4), { status: 'unavailable' }, { status: 'signed-out' }, pulse('run-1', 4));
    subscribe(TestBed.inject(LiveRefreshService));
    await settle(); await tick(); await tick(); await tick(); expect(calls).toEqual([]); expect(retry).not.toHaveBeenCalled();
  });

  it('stops reading while hidden or without subscribers and resumes when visible', async () => {
    const stop = subscribe(TestBed.inject(LiveRefreshService));
    await settle(); expect(read).toHaveBeenCalledTimes(1);
    visibility = 'hidden'; host.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(30_000); expect(read).toHaveBeenCalledTimes(1);
    visibility = 'visible'; host.dispatchEvent(new Event('visibilitychange')); await settle(); expect(read).toHaveBeenCalledTimes(2);
    await tick(); expect(read).toHaveBeenCalledTimes(3);
    stop(); await vi.advanceTimersByTimeAsync(30_000); expect(read).toHaveBeenCalledTimes(3); expect(vi.getTimerCount()).toBe(0);
  });

  it('takes its baseline at subscription, so an operator change before the first interval still notifies', async () => {
    let server = 4; read.mockImplementation(async () => pulse('run-1', server));
    subscribe(TestBed.inject(LiveRefreshService));
    await settle(); expect(read).toHaveBeenCalledTimes(1); expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_000); server = 5;
    await vi.advanceTimersByTimeAsync(RUN_PULSE_INTERVAL_MS - 1_000); expect(calls).toEqual(['notify']);
  });

  it('treats a thrown pulse read as unavailable', async () => {
    read.mockImplementation(() => { throw new Error('no auth state'); });
    subscribe(TestBed.inject(LiveRefreshService));
    await settle(); await tick(); expect(calls).toEqual([]); expect(retry).not.toHaveBeenCalled();
  });

  it('keeps one pulse read in flight at most', async () => {
    let release!: (value: RunPulseResult) => void;
    read.mockImplementationOnce(() => new Promise<RunPulseResult>(resolve => { release = resolve; }));
    subscribe(TestBed.inject(LiveRefreshService));
    await vi.advanceTimersByTimeAsync(RUN_PULSE_INTERVAL_MS * 3); expect(read).toHaveBeenCalledTimes(1);
    release(pulse('run-1', 1)); await tick(); expect(read).toHaveBeenCalledTimes(2);
  });
});
