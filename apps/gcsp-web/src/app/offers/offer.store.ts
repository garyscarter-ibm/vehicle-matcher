import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { ApplicationContext, AuthPort } from '../auth/auth.port';
import { OfferClient } from './offer.client';
import { OfferFailure, OfferProjection, OfferResult } from './offer.types';

export type OfferStoreState =
  | { readonly status: 'idle'; readonly offerId: null }
  | { readonly status: 'loading'; readonly offerId: string }
  | { readonly status: 'ready'; readonly offerId: string; readonly offer: OfferProjection }
  | { readonly status: 'failed'; readonly offerId: string; readonly failure: OfferFailure };

type SelectedState = Exclude<OfferStoreState, { readonly status: 'idle' }>;
interface Authority { readonly scope: string | null }
interface ResourceSnapshot { readonly authority: Authority; readonly state: SelectedState }
interface ActiveRead { readonly offerId: string; readonly scope: string; readonly authority: Authority; readonly controller: AbortController; readonly epoch: number; readonly expiryReread: boolean; readonly silent: boolean }
// A background reread may only replace the view with a changed offer or a lasting failure.
const TRANSIENT = new Set(['unavailable', 'conflict', 'stale-version']);
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

const AUTH_REQUIRED: OfferFailure = { status: 'unauthenticated', code: 'authentication-required', retryable: false };
const EMPLOYEE_REQUIRED: OfferFailure = { status: 'denied', code: 'employee-role-required', retryable: false };
const CONTEXT_DENIED: OfferFailure = { status: 'denied', code: 'offer-context-denied', retryable: false };
const OFFER_UNAVAILABLE: OfferFailure = { status: 'unavailable', code: 'offer-unavailable', retryable: true };

function authorityKey(context: ApplicationContext): string | null {
  if (!context.roles.includes('employee') || ![context.subject, context.environmentId, context.runId, context.employeeId]
    .every((value) => typeof value === 'string' && value.trim().length > 0)) return null;
  return JSON.stringify([context.subject, context.environmentId, context.runId, context.employeeId]);
}

function contextUnavailable(reason?: string): OfferFailure {
  return { status: 'unavailable', code: 'offer-context-unavailable', retryable: true,
    ...(reason?.trim() ? { reason } : {}) };
}

@Injectable({ providedIn: 'root' })
export class OfferStore {
  private readonly auth = inject(AuthPort);
  private readonly client = inject(OfferClient);
  // Retain observed authority boundaries while coalescing equivalent ready contexts.
  // A current-value Signal cannot reveal transitions no consumer observed.
  private readonly authority = computed<Authority>(() => ({ scope: authorityKeyForState(this.auth.state()) }), {
    equal: (previous, current) => previous.scope === current.scope,
  });
  private readonly selectedOfferId = signal<string | null>(null);
  private readonly snapshot = signal<ResourceSnapshot | null>(null);
  private activeRead: ActiveRead | null = null;
  private epoch = 0;
  private destroyed = false;
  private readonly readPending = signal(false);
  // Presentation can await the bounded expiry reread without changing read/command semantics.
  readonly reading = this.readPending.asReadonly();
  readonly readAuthority = computed<object>(() => this.authority());

  readonly state = computed<OfferStoreState>(() => {
    const offerId = this.selectedOfferId();
    if (offerId === null) return { status: 'idle', offerId: null };

    const authority = this.authority();
    const authState = this.auth.state();
    if (authState.status === 'loading') return { status: 'loading', offerId };
    if (authState.status === 'signed-out') return { status: 'failed', offerId, failure: AUTH_REQUIRED };
    if (authState.status === 'unavailable') return { status: 'failed', offerId, failure: contextUnavailable(authState.message) };
    if (authState.status === 'denied') return { status: 'failed', offerId, failure: { ...CONTEXT_DENIED,
      ...(authState.message.trim() ? { reason: authState.message } : {}) } };

    const scope = authority.scope;
    if (!scope) return { status: 'failed', offerId, failure: EMPLOYEE_REQUIRED };
    const snapshot = this.snapshot();
    return snapshot?.authority === authority && snapshot.state.offerId === offerId
      ? snapshot.state : { status: 'loading', offerId };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.invalidate();
    });
    effect(() => {
      this.auth.state();
      this.selectedOfferId();
      untracked(() => this.reconcile());
    });
  }

  open(offerId: string): void {
    if (this.destroyed) return;
    if (this.selectedOfferId() !== offerId) {
      this.selectedOfferId.set(offerId);
      this.invalidate();
    }
    this.reconcile();
  }

  /** Silent keeps the current offer on screen and replaces it only when the reread differs. */
  refresh(silent = false): void {
    if (!this.destroyed && this.selectedOfferId() !== null) this.reconcile(true, silent);
  }

  clear(): void {
    this.selectedOfferId.set(null);
    this.invalidate();
  }

  private reconcile(force = false, silent = false): void {
    if (this.destroyed) return;
    const offerId = this.selectedOfferId();
    if (offerId === null) { this.invalidate(); return; }

    const authority = this.authority();
    const authState = this.auth.state();
    if (authState.status !== 'ready') { this.invalidate(); return; }
    const scope = authority.scope;
    if (!scope) { this.invalidate(); return; }

    if (this.activeRead?.offerId === offerId && this.activeRead.authority === authority) return;
    const snapshot = this.snapshot();
    const shown = snapshot?.authority === authority && snapshot.state.offerId === offerId;
    if (!force && shown) return;
    this.startRead(offerId, scope, authority, false, silent && shown);
  }

  private startRead(offerId: string, scope: string, authority: Authority, expiryReread = false, silent = false): void {
    // Keep the pending-at-zero view, or a silently refreshed one, mounted while its read runs.
    this.invalidate(!expiryReread && !silent);
    const request: ActiveRead = { offerId, scope, authority, controller: new AbortController(), epoch: ++this.epoch, expiryReread, silent };
    this.activeRead = request;
    this.readPending.set(true);
    try {
      void this.client.readOffer(offerId, { signal: request.controller.signal, expectedContextKey: scope })
        .then((result) => this.complete(request, result), () => this.complete(request, OFFER_UNAVAILABLE));
    } catch {
      this.complete(request, OFFER_UNAVAILABLE);
    }
  }

  private complete(request: ActiveRead, result: OfferResult<OfferProjection> | OfferFailure): void {
    if (this.destroyed || this.activeRead !== request || request.epoch !== this.epoch || request.controller.signal.aborted
      || this.selectedOfferId() !== request.offerId || this.authority() !== request.authority) return;
    this.activeRead = null;
    this.readPending.set(false);
    const shown = this.snapshot()?.state;
    if (request.silent && shown && (result.status === 'ok' ? shown.status === 'ready' && same(shown.offer, result.value)
      : shown.status === 'ready' ? TRANSIENT.has(result.status) : shown.status === 'failed' && same(shown.failure, result))) return;
    const state: SelectedState = result.status === 'ok'
      ? { status: 'ready', offerId: request.offerId, offer: result.value }
      : { status: 'failed', offerId: request.offerId, failure: result };
    this.snapshot.set({ authority: request.authority, state });
    if (!request.expiryReread && state.status === 'ready' && state.offer.state === 'pending'
      && Date.parse(state.offer.expiresAt) <= Date.parse(state.offer.serverNow)) {
      this.startRead(request.offerId, request.scope, request.authority, true);
    }
  }

  private invalidate(clearSnapshot = true): void {
    this.epoch++;
    this.activeRead?.controller.abort();
    this.activeRead = null;
    this.readPending.set(false);
    if (clearSnapshot) this.snapshot.set(null);
  }
}

function authorityKeyForState(state: ReturnType<AuthPort['state']>): string | null {
  return state.status === 'ready' ? authorityKey(state.context) : null;
}
