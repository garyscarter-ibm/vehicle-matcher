import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountClient } from '../account/account.client';
import { AuthPort, SessionState } from '../auth/auth.port';
import { StockComponent } from './stock.component';
import { StockDecision, StockFact, StockPayload, StockCar } from './stock.types';
import { StockNavigationSnapshot } from './stock.store';

const ready: SessionState = { status: 'ready', context: { subject: 'user-1', employeeId: 'employee-1', environmentId: 'test', runId: 'run-1',
  roles: ['employee'], policyVersion: 'policy-1', capabilities: [] } };
const fact = (value: StockFact['value'], assurance = 'confirmed-build'): StockFact => ({ value, status: value === null ? 'unknown' : 'known', unit: null,
  provenance: { sourceRef: 'source', version: 'facts-1', observedAt: '2026-11-05T12:00:00Z', assurance } });
function decision(id: number): StockDecision {
  const orderUuid = `stock-${id}`; const candidateKey = `fixture:exact-stock:${orderUuid}`;
  return { orderUuid, orderNumber: String(id).padStart(7, '0'), candidateKey, configurationId: 'shared-config', draftVersion: 2,
    gateStatus: id === 2 ? 'ineligible' : id === 3 ? 'needs-confirmation' : 'eligible', blockers: [], unknowns: [],
    snapshot: { identityKind: 'exact-stock', candidateKey, sourceNamespace: 'fixture', sourceKeys: { stockId: orderUuid }, snapshotVersion: `snapshot-${id}`,
      display: { name: `BMW car ${id}` }, facts: { series: fact('3 Series'), body: fact(id % 2 ? 'estate' : 'saloon'), exterior: fact('Blue'),
        equipment: fact([{ code: 'S0488', name: 'Lumbar support' }]), reference: fact('Reference only', 'model-reference'), other: fact(false, 'derived') } },
    terms: { kind: 'employee-scheme', termsVersion: `terms-${id}`, points: { value: id * 100, unit: 'points' }, allowanceInputs: { allowance: { value: 1000, unit: 'points' } }, contribution: null },
    versions: { brief: 2, facts: 'facts-1', policy: 'policy-1', stock: 'source-stock-1', clock: 'clock-1', snapshot: `snapshot-${id}`, terms: `terms-${id}`, availability: `availability-${id}` },
    claimInput: id === 2 || id === 3 ? null : { orderUuid, expectedStockVersion: id + 10, expectedDraftVersion: 2,
      expectedContextVersion: 'context-1', expectedTermsDigest: `opaque-${id}` } };
}
function stock(count = 8): StockPayload {
  const decisions = Array.from({ length: count }, (_, i) => decision(i + 1)); const cars = decisions.filter(car => car.gateStatus === 'eligible');
  return { state: count ? 'available-stock' : 'empty-stock', decisions, cars, total: cars.length, ranked: false, browsingReservesStock: false,
    versions: { brief: 2, facts: 'facts-1', policy: 'policy-1', stock: 'source-stock-1', clock: 'clock-1', draft: 2, context: 'context-1' } };
}
const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach(fn => fn()); vi.restoreAllMocks(); });
describe('released stock screen', () => {
  const auth = signal<SessionState>(ready); const client = { readStock: vi.fn() };
  beforeEach(() => {
    auth.set(ready); client.readStock.mockReset().mockResolvedValue({ status: 'ok', value: stock() });
    Object.defineProperty(window, 'innerWidth', { value: 1440, writable: true, configurable: true });
    TestBed.configureTestingModule({ providers: [{ provide: AuthPort, useValue: { state: auth } }, { provide: AccountClient, useValue: client }] });
  });
  async function screen(navigation: unknown = null) {
    const fixture = TestBed.createComponent(StockComponent); fixture.componentRef.setInput('navigation', navigation);
    const root = fixture.nativeElement as HTMLElement; document.body.append(root); cleanups.push(() => { fixture.destroy(); root.remove(); });
    await fixture.whenStable(); fixture.detectChanges(); return { fixture, root, component: fixture.componentInstance };
  }
  const grid = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('.gcsp-stock-grid gcsp-vehicle-card article'));
  const buttons = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
  const button = (root: HTMLElement, text: string) => buttons(root).find(b => b.textContent?.trim() === text)!;

  it('renders all released decisions as distinct exact cards and keeps counted options/allowance authoritative', async () => {
    const { root, component } = await screen();
    expect(grid(root)).toHaveLength(6); expect(component.store.allCars()).toHaveLength(8);
    expect(root.textContent).toContain('8 cars');
    expect(root.textContent).toContain('Your allowance: 1,000 points a month'); expect(root.textContent).toContain('No image for this car yet');
    expect(new Set(component.store.allCars().map(car => car.identity.configurationId)).size).toBe(1);
    expect(root.querySelector<HTMLButtonElement>('[data-member-id="stock-3"] .vm-card-actions button')?.disabled).toBe(true);
  });
  it('drops the release history and four-figure count lines for one plain result count', async () => {
    client.readStock.mockResolvedValue({ status: 'ok', value: { ...stock(), releaseHistory: { runId: 'run-1', observedAt: '2026-11-05T12:00:00.000Z',
      source: { state: 'current-version-unknown' }, history: { state: 'released', releasedCarCount: 8, releaseCount: 2,
        latestReleasedAt: '2026-11-05T11:00:00.000Z', sourceVersions: ['source-stock-1'] } } } });
    const { root, fixture } = await screen(); const text = root.textContent!;
    for (const gone of ['Release history', 'Latest visible release', 'No confirmed releases', 'released cars ·', 'eligible matching']) expect(text).not.toContain(gone);
    expect(root.querySelector('[role="status"] .gcsp-note')?.textContent).toBe('8 cars');
    const search = root.querySelector<HTMLInputElement>('#stock-query')!; search.value = 'BMW car 5'; search.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(root.querySelector('[role="status"] .gcsp-note')?.textContent).toBe('1 car');
  });
  it('collapses ineligible cars under one heading with one reason line each and no actions', async () => {
    const source = stock(); const decisions = source.decisions.map(car => car.orderUuid === 'stock-2'
      ? { ...car, blockers: [{ code: 'driver-ineligible' }] } : car.orderUuid === 'stock-5'
      ? { ...car, gateStatus: 'ineligible' as const, claimInput: null, blockers: ['Registered to another buddy.'] } : car);
    client.readStock.mockResolvedValue({ status: 'ok', value: { ...source, decisions, cars: decisions.filter(car => car.gateStatus === 'eligible'), total: 5 } });
    const { root, component } = await screen();
    const details = root.querySelector<HTMLDetailsElement>('details.gcsp-stock-blocked')!;
    expect(details.open).toBe(false); expect(details.querySelector('summary')?.textContent).toBe("2 cars you can't choose");
    const blocked = Array.from(details.querySelectorAll<HTMLElement>('gcsp-vehicle-card article'));
    expect(blocked.map(card => card.dataset['memberId'])).toEqual(['stock-2', 'stock-5']);
    expect(blocked.map(card => card.querySelector('.vm-card-gate')?.textContent))
      .toEqual(['You are not eligible to drive this car.', 'Registered to another buddy.']);
    for (const card of blocked) { expect(card.dataset['gate']).toBe('ineligible'); expect(card.querySelectorAll('button')).toHaveLength(0); expect(card.textContent).not.toContain('Not eligible'); }
    expect(grid(root).map(card => card.getAttribute('data-member-id'))).not.toContain('stock-2');
    expect(grid(root).some(card => card.getAttribute('data-gate') === 'ineligible')).toBe(false);
    expect(component.store.blockedCars()).toHaveLength(2);
  });
  it('falls back to the review reason when an ineligible car has no blocker and keeps singular wording', async () => {
    client.readStock.mockResolvedValue({ status: 'ok', value: stock(3) });
    const { root } = await screen();
    expect(root.querySelector('details.gcsp-stock-blocked summary')?.textContent).toBe("1 car you can't choose");
    expect(root.querySelector('details.gcsp-stock-blocked .vm-card-gate')?.textContent).toBe('This car is not eligible.');
  });
  it('shows no blocked heading when every matching car can be chosen', async () => {
    client.readStock.mockResolvedValue({ status: 'ok', value: stock(1) });
    const { root } = await screen(); expect(root.querySelector('details.gcsp-stock-blocked')).toBeNull();
  });
  it('restores the held-offer action and car-taken refresh notice above the retained cards', async () => {
    client.readStock.mockResolvedValue({ status: 'ok', value: { ...stock(), heldOffer: { offerId: 'offer/1', runId: 'run-1' } } });
    const { root, fixture, component } = await screen(); const view = vi.fn(); component.viewOffer.subscribe(view);
    expect(button(root, 'View your offer').closest('div[gcspStatusScreen].vm-screen.vm-status')).not.toBeNull();
    expect(button(root, 'View your offer').classList.contains('vm-btn-primary')).toBe(true);
    button(root, 'View your offer').click(); expect(view).toHaveBeenCalledExactlyOnceWith('offer/1');
    expect(grid(root)).toHaveLength(6);
    fixture.componentRef.setInput('reservation', { state: 'failed', blocked: false, selection: null, claim: null, failure: 'car-taken', refresh: 0 });
    fixture.detectChanges(); expect(root.textContent).toContain('This car is no longer available');
    expect(button(root, 'Refresh availability').closest('div[gcspStatusScreen].vm-screen.vm-status')).not.toBeNull();
    expect(button(root, 'Refresh availability').classList.contains('vm-btn-ghost')).toBe(true);
    expect(grid(root)).toHaveLength(6);
    const refreshed = vi.fn(); component.availabilityRefresh.subscribe(refreshed);
    button(root, 'Refresh availability').click(); await fixture.whenStable(); expect(client.readStock).toHaveBeenCalledTimes(2); expect(refreshed).toHaveBeenCalledOnce();
  });
  it('exposes only deliberate status/retry actions and blocks back while reservation custody is unresolved', async () => {
    const { root, fixture, component } = await screen(); const check = vi.fn(); const retry = vi.fn(); const back = vi.fn();
    component.checkReservation.subscribe(check); component.retryReservation.subscribe(retry); component.back.subscribe(back);
    fixture.componentRef.setInput('reservation', { state: 'retry-available', blocked: true, selection: null, claim: null, failure: null, refresh: 0 });
    fixture.detectChanges(); button(root, 'Check status').click(); button(root, 'Retry this reservation').click();
    expect(check).toHaveBeenCalledOnce(); expect(retry).toHaveBeenCalledOnce();
    button(root, 'Back to your choices').click(); expect(back).not.toHaveBeenCalled();
    expect(root.querySelector('.gcsp-stock.vm.gcsp-gallery-body')).not.toBeNull();
  });
  it('keeps a refused exact car unavailable in its card, detail and direct action while other cars remain selectable', async () => {
    const { root, fixture, component } = await screen(); const review = vi.fn(); component.review.subscribe(review);
    fixture.componentRef.setInput('reservation', { state: 'failed', blocked: false, selection: null, claim: null,
      failure: 'car-taken', takenIds: ['stock-1'], refresh: 0 });
    fixture.detectChanges();
    const taken = root.querySelector<HTMLElement>('[data-member-id="stock-1"]')!;
    expect(button(taken, 'Review this car').disabled).toBe(true); expect(taken.textContent).toContain('This car is no longer available.');
    expect(button(root.querySelector<HTMLElement>('[data-member-id="stock-4"]')!, 'Review this car').disabled).toBe(false);
    component.activate({ memberId: 'stock-1', action: 'review' }); expect(review).not.toHaveBeenCalled();
    component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    expect(button(root.querySelector<HTMLElement>('[aria-label="Selected vehicle"]')!, 'Review this car').disabled).toBe(true);
    component.reviewDetail(); expect(review).not.toHaveBeenCalled();
    fixture.componentRef.setInput('reservation', { state: 'ready', blocked: false, selection: null, claim: null,
      failure: null, takenIds: [], refresh: 0 }); fixture.detectChanges(); component.reviewDetail();
    expect(review).toHaveBeenCalledExactlyOnceWith(component.store.selectedCar()!.review);
  });
  it('waits for terminal recovery stock refresh then retries the exact car with only its current supplied pins', async () => {
    const { root, fixture, component } = await screen(); const review = vi.fn(); const retry = vi.fn();
    component.review.subscribe(review); component.retryReservation.subscribe(retry);
    let finish!: (value: unknown) => void;
    client.readStock.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    fixture.componentRef.setInput('reservation', { state: 'failed', blocked: false, selection: null, claim: null,
      failure: 'claim-failed', takenIds: [], retryTargetId: 'stock-1', refresh: 1 });
    fixture.detectChanges();
    const action = button(root, 'Retry this reservation'); expect(action).toBeDefined(); expect(action.disabled).toBe(true);
    action.click(); expect(review).not.toHaveBeenCalled(); expect(retry).not.toHaveBeenCalled();
    const current = stock(); const decisions = current.decisions.map(car => car.orderUuid === 'stock-1'
      ? { ...car, claimInput: { ...car.claimInput!, expectedStockVersion: 90 } } : car);
    const fresh = { ...current, decisions, cars: decisions.filter(car => car.gateStatus === 'eligible') };
    finish({ status: 'ok', value: fresh }); await fixture.whenStable(); fixture.detectChanges();
    expect(component.store.failure()).toBeNull();
    await vi.waitFor(() => { fixture.detectChanges(); expect(component.store.loading()).toBe(false);
      expect(component.freshRetryCar()).not.toBeNull(); expect(button(root, 'Retry this reservation').disabled).toBe(false); });
    button(root, 'Retry this reservation').click();
    expect(review).toHaveBeenCalledExactlyOnceWith(component.store.allCars()[0].review);
    expect(review.mock.calls[0][0].claimInput.expectedStockVersion).toBe(90); expect(retry).not.toHaveBeenCalled();
  });
  it.each(['missing', 'ineligible', 'no-pins', 'unavailable'])('does not retry a terminal car from %s refreshed stock or substitute its configuration', async variant => {
    const { root, fixture, component } = await screen(); const review = vi.fn(); component.review.subscribe(review);
    const current = stock(); const decisions = current.decisions.filter(car => variant !== 'missing' || car.orderUuid !== 'stock-1')
      .map(car => car.orderUuid === 'stock-1' ? { ...car, ...(variant === 'ineligible' ? { gateStatus: 'ineligible' as const, claimInput: null } : {}),
        ...(variant === 'no-pins' ? { claimInput: null } : {}) } : car);
    const cars = decisions.filter(car => car.gateStatus === 'eligible');
    const fresh = { ...current, decisions, cars, total: cars.length };
    client.readStock.mockResolvedValueOnce(variant === 'unavailable' ? { status: 'unavailable', code: 'stock-read-failed', retryable: true } : { status: 'ok', value: fresh });
    fixture.componentRef.setInput('reservation', { state: 'failed', blocked: false, selection: null, claim: null,
      failure: 'claim-failed', takenIds: [], retryTargetId: 'stock-1', refresh: 1 });
    await fixture.whenStable(); fixture.detectChanges();
    if (variant !== 'unavailable') expect(component.store.failure()).toBeNull();
    const action = button(root, 'Retry this reservation'); expect(action).toBeDefined(); expect(action.disabled).toBe(true);
    action.click(); expect(review).not.toHaveBeenCalled();
  });
  it('filters through existing store from native search/sort and shows a clear-filter recovery', async () => {
    const { root, fixture, component } = await screen(); const search = root.querySelector<HTMLInputElement>('#stock-query')!;
    search.value = 'missing model'; search.dispatchEvent(new Event('input', { bubbles: true })); fixture.detectChanges();
    expect(root.textContent).toContain('No cars match these filters'); expect(root.querySelectorAll('gcsp-vehicle-card')).toHaveLength(0);
    button(root, 'Clear filters').click(); fixture.detectChanges(); expect(component.store.controls().query).toBe('');
    const sort = root.querySelector<HTMLSelectElement>('#stock-sort')!; sort.value = 'points'; sort.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(component.store.controls().sort).toBe('points'); expect(root.querySelector('[data-member-id]')?.getAttribute('data-member-id')).toBe('stock-1');
  });
  it('opens in-page exact details and source evidence then returns to the same detail action', async () => {
    const { root, fixture, component } = await screen(); const origin = root.querySelector<HTMLButtonElement>('[data-details-id="stock-4"]')!;
    origin.focus(); origin.click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelectorAll('gcsp-vehicle-card')).toHaveLength(0); expect(component.store.selectedId()).toBe('stock-4');
    expect(root.querySelector('[data-detail-heading]')?.textContent).toBe('BMW car 4'); expect(document.activeElement).toBe(root.querySelector('[data-detail-heading]'));
    expect(root.textContent).not.toContain('Order no.'); expect(Array.from(root.querySelectorAll('.gcsp-stock-detail dt')).find(dt => dt.textContent === 'Car order number')?.nextElementSibling?.textContent).toBe('0000004'); expect(root.textContent).toContain('Reference only'); expect(root.textContent).toContain('Lumbar support');
    expect(Array.from(root.querySelectorAll('summary')).map(x => x.textContent)).toContain('Model reference facts');
    button(root, 'Back to released cars').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(document.activeElement?.getAttribute('data-details-id')).toBe('stock-4'); expect(component.store.pageCars()).toHaveLength(6);
  });
  it('pages six or three with focus on first added card and preserves expansion on resize', async () => {
    window.innerWidth = 375; const { root, fixture, component } = await screen();
    expect(grid(root)).toHaveLength(3); expect(root.textContent).toContain('Showing 3 of 7 cars');
    button(root, 'Show more cars').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(grid(root)).toHaveLength(6); expect(document.activeElement?.getAttribute('data-member-id')).toBe('stock-5');
    window.innerWidth = 1440; window.dispatchEvent(new Event('resize')); fixture.detectChanges(); expect(component.store.limit()).toBe(6);
    button(root, 'Show more cars').click(); fixture.detectChanges(); expect(grid(root)).toHaveLength(7);
    expect(root.querySelectorAll('details.gcsp-stock-blocked gcsp-vehicle-card')).toHaveLength(1); expect(root.textContent).toContain('Showing 7 of 7 cars');
  });
  it('emits the source-issued exact review descriptor, never a same-configuration substitute', async () => {
    const { root, component, fixture } = await screen(); const events: StockCar['review'][] = []; component.review.subscribe(event => events.push(event));
    button(root.querySelector<HTMLElement>('[data-member-id="stock-1"]')!, 'Review this car').click();
    component.activate({ memberId: 'stock-2', action: 'review' }); expect(events).toHaveLength(1);
    expect(events[0]).toBe(component.store.allCars()[0].review); expect(events[0].claimInput?.expectedTermsDigest).toBe('opaque-1');
    component.activate({ memberId: 'stock-4', action: 'details' }); fixture.detectChanges(); component.reviewDetail(); expect(events[1].orderUuid).toBe('stock-4');
  });
  it('honours host review unavailability for card/detail DOM and direct methods while keeping standalone defaults', async () => {
    const { root, fixture, component } = await screen(); const emitted: StockCar['review'][] = [];
    component.review.subscribe(event => emitted.push(event));
    fixture.componentRef.setInput('reviewUnavailableReason', 'Reviewing a car is currently unavailable.'); fixture.detectChanges();
    expect(button(root.querySelector<HTMLElement>('[data-member-id="stock-1"]')!, 'Review this car').disabled).toBe(true);
    component.activate({ memberId: 'stock-1', action: 'review' }); component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    expect(button(root, 'Review this car').disabled).toBe(true); expect(root.textContent).toContain('Reviewing a car is currently unavailable.'); component.reviewDetail(); expect(emitted).toEqual([]);
    fixture.componentRef.setInput('reviewUnavailableReason', null); fixture.detectChanges(); expect(button(root, 'Review this car').disabled).toBe(false);
    component.reviewDetail(); expect(emitted[0]).toBe(component.store.selectedCar()!.review);
  });
  it('restores scoped filter/page/exact detail snapshots and emits only navigation facts', async () => {
    const { root, component, fixture } = await screen(); const events: { snapshot: StockNavigationSnapshot | null; replace: boolean }[] = [];
    component.navigationChange.subscribe(event => events.push(event)); component.showMore(); fixture.detectChanges();
    component.activate({ memberId: 'stock-8', action: 'details' }); fixture.detectChanges(); const snapshot = component.store.navigationSnapshot()!;
    expect(Object.keys(snapshot).sort()).toEqual(['controls', 'limit', 'scope', 'selectedId', 'version']);
    component.closeDetail(); fixture.detectChanges(); fixture.componentRef.setInput('navigation', structuredClone(snapshot)); await fixture.whenStable(); fixture.detectChanges();
    expect(root.querySelector('[data-detail-heading]')?.textContent).toBe('BMW car 8'); expect(component.store.limit()).toBe(12);
    expect(events.some(event => !event.replace && event.snapshot?.selectedId === 'stock-8')).toBe(true);
    fixture.componentRef.setInput('navigation', { ...snapshot, scope: 'another-user' }); await fixture.whenStable(); expect(component.store.selectedId()).toBe('stock-8');
  });
  it.each(['rendered', 'missing', 'filtered'] as const)('returns focus for a different restored exact detail: %s', async outcome => {
    const { root, component, fixture } = await screen();
    button(root.querySelector<HTMLElement>('[data-member-id="stock-1"]')!, 'Vehicle details').click();
    fixture.detectChanges(); await fixture.whenStable();
    button(root, 'Back to released cars').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(document.activeElement?.getAttribute('data-details-id')).toBe('stock-1');
    const selectedId = outcome === 'missing' ? 'stock-missing' : 'stock-4';
    const snapshot = component.store.navigationSnapshot()!;
    fixture.componentRef.setInput('navigation', { ...snapshot, selectedId,
      controls: { ...snapshot.controls, query: outcome === 'filtered' ? 'BMW car 1' : '' } });
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(component.store.selectedId()).toBe(selectedId);
    expect(root.querySelector('[aria-label="Selected vehicle"]')?.textContent)
      .toContain(outcome === 'missing' ? 'This car is no longer available' : 'BMW car 4');
    button(root, 'Back to released cars').click(); fixture.detectChanges(); await fixture.whenStable();
    const target = outcome === 'rendered' ? root.querySelector('[data-details-id="stock-4"]') : root.querySelector('#stock-query');
    expect(target).not.toBeNull(); expect(document.activeElement).toBe(target);
    expect(document.activeElement?.getAttribute('data-details-id')).not.toBe('stock-1');
    expect(component.store.selectedId()).toBeNull();
  });
  it('hides stale facts during reload and keeps missing exact selection unavailable without substitution', async () => {
    const { root, component, fixture } = await screen(); component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    let resolve!: (value: unknown) => void; client.readStock.mockReturnValueOnce(new Promise(done => resolve = done));
    const load = component.reload(); fixture.detectChanges(); expect(root.textContent).toContain('Refreshing this car'); expect(root.textContent).not.toContain('BMW car 1');
    resolve({ status: 'ok', value: stock(0) }); await load; fixture.detectChanges();
    expect(root.textContent).toContain('This car is no longer available'); expect(component.store.selectedId()).toBe('stock-1'); expect(component.store.selectedCar()).toBeNull();
  });
  it.each([
    [{ status: 'unavailable', retryable: true }, 'Stock is unavailable', 'Refresh availability'],
    [{ status: 'forbidden' }, 'Released stock is not available to this account', null],
    [{ status: 'unauthenticated' }, 'Sign in to browse released cars', null],
    [{ status: 'authentication-required' }, 'Sign in to browse released cars', null],
    [{ status: 'invalid' }, 'Check your choices', 'Back to your choices'],
  ])('keeps selected-detail failure and recovery authoritative for %j', async (failure, title, action) => {
    const { root, component, fixture } = await screen();
    component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    client.readStock.mockResolvedValueOnce(failure); await component.reload(); fixture.detectChanges();
    const detail = root.querySelector<HTMLElement>('[aria-label="Selected vehicle"]')!;
    expect(detail.textContent).toContain(title);
    expect(detail.textContent).not.toContain('This car is no longer available');
    expect(detail.textContent).not.toContain('BMW car 1');
    expect(component.store.selectedId()).toBe('stock-1'); expect(component.store.selectedSource()).toBeNull();
    expect(buttons(detail).map(node => node.textContent?.trim())).toEqual(['Back to released cars', ...(action ? [action] : [])]);
    expect(client.readStock).toHaveBeenCalledTimes(2);
    // The next authoritative response restores only this exact selection, never a sibling configuration.
    await component.reload(); fixture.detectChanges();
    expect(component.store.selectedId()).toBe('stock-1'); expect(root.querySelector('[data-detail-heading]')?.textContent).toBe('BMW car 1');
  });
  it('retries a selected source failure through loading and honours a confirmed taken response', async () => {
    const { root, component, fixture } = await screen(); component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    client.readStock.mockResolvedValueOnce({ status: 'unavailable' }); await component.reload(); fixture.detectChanges();
    let resolve!: (value: unknown) => void; client.readStock.mockReturnValueOnce(new Promise(done => resolve = done));
    button(root, 'Refresh availability').click(); fixture.detectChanges();
    expect(root.textContent).toContain('Refreshing this car'); expect(component.store.selectedId()).toBe('stock-1');
    resolve({ status: 'conflict', view: { state: 'car-taken' } }); await fixture.whenStable(); fixture.detectChanges();
    expect(root.textContent).toContain('This car is no longer available'); expect(component.store.selectedId()).toBe('stock-1');
    expect(component.store.selectedSource()).toBeNull(); expect(button(root, 'Refresh availability')).toBeDefined();
  });
  it.each([
    [{ status: 'unavailable', retryable: true }, 'Stock is unavailable'],
    [{ status: 'stale-run' }, 'Your choices or stock have changed'],
    [{ status: 'invalid' }, 'Check your choices'],
    [{ status: 'ok', value: stock(0) }, 'No released stock'],
  ])('renders source/empty outcomes truthfully: %s', async (envelope, title) => {
    client.readStock.mockResolvedValue(envelope); const { root } = await screen(); expect(root.textContent).toContain(title); expect(root.querySelectorAll('gcsp-vehicle-card')).toHaveLength(0);
  });
  it('preserves the source primary image and keeps filters available while exact details are open', async () => {
    const source = stock(2); const first = source.decisions[0];
    const primary = '/assets/gcsp-vehicle-evidence/000cfa6bd4d71e51611f32283003aacf383c9c9d12f1a29f25b600a98d496490.webp';
    const changed = { ...first, snapshot: { ...first.snapshot, display: { ...first.snapshot.display, photo: primary,
      images: [{ src: '/assets/gcsp-vehicle-evidence/01af2978ba13fd99e11d6477eb706e0648f67d5602bc72e8e20217908b235748.webp', alt: 'Other' }, { src: primary, alt: 'Exact primary' }] } } };
    client.readStock.mockResolvedValue({ status: 'ok', value: { ...source, decisions: [changed, source.decisions[1]], cars: [changed] } });
    const { root, fixture, component } = await screen();
    expect(root.querySelector('.vm-card-photo')?.getAttribute('alt')).toBe('Exact primary');
    component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    const search = root.querySelector<HTMLInputElement>('#stock-query')!; search.value = 'No matches'; search.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(component.store.selectedId()).toBe('stock-1'); expect(root.querySelector('[data-detail-heading]')?.textContent).toBe('BMW car 1');
  });
  it('suppresses private cards and detail immediately on account/run change and aborts on teardown', async () => {
    const { root, component, fixture } = await screen(); component.activate({ memberId: 'stock-1', action: 'details' }); fixture.detectChanges();
    auth.set({ status: 'denied', message: 'No access' }); fixture.detectChanges(); expect(root.textContent).not.toContain('BMW car 1');
    expect(root.textContent).toContain('Released stock is not available to this account');
    const options = client.readStock.mock.calls[0][0]; fixture.destroy(); expect(options.signal.aborted).toBe(true);
  });
});
