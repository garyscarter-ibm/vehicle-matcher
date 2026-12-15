import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AuthPort } from '../auth/auth.port';
import { GregClient, gregContextKey, gregSession } from '../greg-demand-policy/greg.client';
import { LiveRefreshService } from '../live-refresh.service';
import type { GregResult } from '../greg-demand-policy/greg.types';
import type { GregHistory } from './greg-history.types';

export type GregHistoryState = 'loading' | 'ready' | 'unavailable' | 'denied' | 'auth-required';
interface Snapshot { readonly key: string | null; readonly history: GregHistory | null; readonly state: GregHistoryState }

const stateOf = (result: GregResult<GregHistory>): GregHistoryState => {
  if (result.state === 'ready') return 'ready';
  if (result.state === 'failed') return result.problem === 'authentication-required' ? 'auth-required' : result.problem === 'role-required' ? 'denied' : 'unavailable';
  if (result.state === 'refused') return result.refusal.status === 'unauthenticated' ? 'auth-required' : result.refusal.status === 'forbidden' ? 'denied' : 'unavailable';
  return 'unavailable';
};

/** Shared by the Greg overview and Next order pages. It clears when the signed-in scope changes and refreshes silently. */
@Injectable({ providedIn: 'root' })
export class GregHistoryStore {
  private readonly auth = inject(AuthPort);
  private readonly client = inject(GregClient);
  private readonly live = inject(LiveRefreshService);
  private readonly snapshot = signal<Snapshot>({ key: null, history: null, state: 'loading' });
  private controller?: AbortController;
  private generation = 0;
  private attached = 0;
  private seen: string | null | undefined;
  private stopLive: (() => void) | null = null;
  readonly history = computed(() => this.snapshot().history);
  readonly state = computed(() => this.snapshot().state);

  constructor() {
    effect(() => {
      const session = this.auth.state(); const key = gregSession(session) ? gregContextKey(session.context) : null;
      untracked(() => {
        if (key === this.seen) return;
        this.seen = key; if (this.attached) void this.read(true);
      });
    });
  }

  /** Called by each page while it is on screen; returns the detach function. */
  attach(): () => void {
    this.attached++; this.seen = this.keyNow();
    if (this.attached === 1) this.stopLive = this.live.subscribe(() => this.read(true));
    void this.read(!!this.snapshot().history);
    let done = false;
    return () => {
      if (done) return; done = true; this.attached--;
      if (!this.attached) { this.stopLive?.(); this.stopLive = null; this.cancel(); }
    };
  }

  /** Explicit retry: shows the loading state only when nothing is on screen yet. */
  reload(): Promise<void> { return this.read(!!this.snapshot().history); }

  private keyNow(): string | null { const session = this.auth.state(); return gregSession(session) ? gregContextKey(session.context) : null; }
  private cancel(): void { this.generation++; this.controller?.abort(); this.controller = undefined; }

  private async read(silent: boolean): Promise<void> {
    const session = this.auth.state();
    if (!gregSession(session)) {
      this.cancel(); const denied = (session.status as string) === 'ready' || session.status === 'denied';
      this.snapshot.set({ key: null, history: null, state: denied ? 'denied' : session.status === 'signed-out' ? 'auth-required' : 'loading' }); return;
    }
    const key = gregContextKey(session.context);
    if (key !== this.snapshot().key) { this.cancel(); this.snapshot.set({ key, history: null, state: 'loading' }); silent = false; }
    else if (silent && this.controller && this.snapshot().state === 'loading') return;
    this.cancel(); const generation = this.generation; const controller = this.controller = new AbortController();
    if (!silent) this.snapshot.update(s => ({ ...s, state: 'loading' }));
    const result = await this.client.loadHistory({ signal: controller.signal });
    const current = this.auth.state();
    if (generation !== this.generation || !gregSession(current) || gregContextKey(current.context) !== key) return;
    if (result.state === 'ready') this.snapshot.update(s => ({ ...s, history: result.value, state: 'ready' }));
    else if (silent && this.snapshot().history) return;
    else this.snapshot.update(s => ({ ...s, history: null, state: stateOf(result) }));
  }
}
