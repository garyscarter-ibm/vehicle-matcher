import { DOCUMENT } from '@angular/common';
import { inject, Injectable, OnDestroy } from '@angular/core';
import { AuthPort } from './auth/auth.port';
import { subscribePresenterActions } from './kit/presenter-actions';
import { RunPulseClient } from './run-pulse.client';

type Refresh = () => void | Promise<void>;

/** Assumed interval: a separate operator client shows on audience screens within a few seconds. */
export const RUN_PULSE_INTERVAL_MS = 3_000;

/** Page signals plus the server run pulse. Each screen retains authority over whether a read is safe. */
@Injectable({ providedIn: 'root' })
export class LiveRefreshService implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;
  private readonly subscribers = new Set<{ readonly refresh: Refresh }>();
  private readonly pending = new Set<Refresh>();
  private readonly auth = inject(AuthPort);
  private readonly pulseClient = inject(RunPulseClient);
  private timer: number | null = null;
  private pulseTimer: number | null = null;
  private pulsing = false;
  private lastPulse: string | null = null;
  private reloadedFor: string | null = null;
  private destroyed = false;
  private stopPresenterActions: (() => void) | null = null;
  private readonly visibilityChanged = () => {
    this.updateTimer();
    this.notify();
  };
  private readonly restored = (event: PageTransitionEvent) => { if (event.persisted) { this.updateTimer(); this.notify(); } };

  subscribe(refresh: Refresh): () => void {
    if (this.destroyed) return () => {};
    const subscription = { refresh };
    this.subscribers.add(subscription);
    if (this.subscribers.size === 1) {
      this.stopPresenterActions = subscribePresenterActions(this.document)(() => this.notify());
      this.document.addEventListener('visibilitychange', this.visibilityChanged);
      this.window?.addEventListener('pageshow', this.restored);
      this.updateTimer();
    }
    return () => {
      if (!this.subscribers.delete(subscription) || this.subscribers.size) return;
      this.stop();
    };
  }
  private updateTimer(): void {
    if (this.document.visibilityState !== 'visible' || !this.subscribers.size || this.destroyed) { this.clearTimer(); return; }
    if (this.timer === null && this.window) this.timer = this.window.setInterval(() => this.notify(), 30_000);
    // Baseline at once: a change made before the first interval would otherwise become the baseline and be missed.
    if (this.pulseTimer === null && this.window) { this.pulseTimer = this.window.setInterval(() => void this.pulse(), RUN_PULSE_INTERVAL_MS); void this.pulse(); }
  }
  private get active(): boolean { return !this.destroyed && !!this.subscribers.size && this.document.visibilityState === 'visible'; }
  /** A changed run clock means another client acted; a changed run re-reads the context before screens refresh. */
  private async pulse(): Promise<void> {
    if (this.pulsing || !this.active) return;
    this.pulsing = true;
    try {
      let result: Awaited<ReturnType<RunPulseClient['read']>>;
      try { result = await this.pulseClient.read(); } catch { return; }
      if (!this.active || result.status === 'unavailable' || result.status === 'signed-out') return;
      const pulsed = result.status === 'ok' ? result.value : null; const stale = !pulsed;
      const key = pulsed ? `${pulsed.runId}:${pulsed.clockVersion}` : 'stale-run';
      let changed = this.lastPulse !== null && key !== this.lastPulse;
      this.lastPulse = key;
      const state = this.auth.state();
      const reloadKey = stale ? key : state.status === 'ready' && pulsed && state.context.runId !== pulsed.runId ? pulsed.runId : null;
      if (reloadKey === null) this.reloadedFor = null;
      else if (reloadKey !== this.reloadedFor) {
        this.reloadedFor = reloadKey; changed = true;
        try { await this.auth.retry(); } catch { /* the next pulse tries again only for a new change */ }
      }
      if (changed && this.active) this.notify();
    } finally { this.pulsing = false; }
  }
  private notify(): void {
    if (this.destroyed || this.document.visibilityState !== 'visible') return;
    for (const subscription of [...this.subscribers]) {
      if (!this.subscribers.has(subscription) || this.pending.has(subscription.refresh)) continue;
      const refresh = subscription.refresh;
      this.pending.add(refresh);
      const settled = () => { this.pending.delete(refresh); };
      try { void Promise.resolve(refresh()).then(settled, settled); }
      catch { settled(); }
    }
  }
  private clearTimer(): void {
    if (this.timer !== null) this.window?.clearInterval(this.timer);
    this.timer = null;
    if (this.pulseTimer !== null) this.window?.clearInterval(this.pulseTimer);
    this.pulseTimer = null;
  }
  private stop(): void {
    this.stopPresenterActions?.();
    this.stopPresenterActions = null;
    this.clearTimer(); this.lastPulse = null; this.reloadedFor = null;
    this.document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.window?.removeEventListener('pageshow', this.restored);
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscribers.clear();
    this.stop();
  }
}
