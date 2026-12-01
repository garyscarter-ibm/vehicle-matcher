import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ManualSummaryComponent } from './manual-summary.component';
import type { ManualClaim, ManualOrder, ManualProjection, ManualReviewDetails } from './manual.types';

const claim = { hold: { mode: 'replacement' }, quote: { orderUuid: 'exact-car', facts: { display: { name: 'Pinned BMW' } }, terms: {} } } as unknown as ManualClaim;
const projection = (): ManualProjection => ({ state: 'review', claim, order: null, terms: { termsVersion: 'dated-terms', validUntil: '2026-11-16T18:00:00Z' } as ManualProjection['terms'],
  declarations: [{ id: 'required', label: 'I confirm the required declaration', appliesTo: 'all' }], wording: 'Actual supplied scheme wording.',
  reviewDetails: null, failure: null, canReview: false, canSubmit: false, canRelease: true, approved: false });
const order = (status: ManualOrder['status']): ManualOrder => ({ schemaVersion: 1, operationId: 'operation', status, orderReference: 'GCS-123', attempts: 1,
  selection: { sourceType: 'cart', holdId: 'hold', orderUuid: 'exact-car', orderNumber: '1234567', configurationId: 'configuration', quoteId: 'quote',
    termsVersion: 'dated-terms', policyVersion: 'policy', receivedAt: '2026-11-16T12:00:00Z' },
  progress: { approved: false, current: status === 'acknowledged' ? 'HR approval' : 'selection received',
    selectionState: status === 'acknowledged' ? 'acknowledged' : status === 'refused' ? 'handoff-failed' : 'handoff-pending',
    stages: [{ name: 'selection received', state: status === 'acknowledged' ? 'complete' : status === 'refused' ? 'failed' : 'pending' },
      { name: 'HR approval', state: status === 'acknowledged' ? 'waiting' : 'not-started' }] },
  view: { state: status === 'acknowledged' ? 'awaiting-approval' : status === 'refused' ? 'handoff-failed' : 'handoff-pending',
    action: status === 'acknowledged' ? 'view-order' : status === 'refused' ? 'contact-support' : 'check-status' },
});

describe('manual final review and actual outcome composition', () => {
  let fixture: ComponentFixture<ManualSummaryComponent>;
  beforeEach(async () => { await TestBed.configureTestingModule({ imports: [ManualSummaryComponent] }).compileComponents(); fixture = TestBed.createComponent(ManualSummaryComponent);
    fixture.componentRef.setInput('projection', projection()); fixture.detectChanges(); });
  afterEach(() => { fixture.destroy(); TestBed.resetTestingModule(); });
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  it('keeps Change car visible and moves Back, Cancel review and Check current claim into More options', () => {
    const root = fixture.nativeElement as HTMLElement; const more = root.querySelector('details.manual-more-options')!;
    const handlers = { back: vi.fn(), cancel: vi.fn(), check: vi.fn(), browse: vi.fn() };
    for (const [name, handler] of Object.entries(handlers)) (fixture.componentInstance as unknown as Record<string, { subscribe(fn: () => void): void }>)[name].subscribe(handler);
    expect(more.querySelector('summary')?.textContent?.trim()).toBe('More options');
    expect(Array.from(root.querySelectorAll('.manual-summary > .gcsp-actions button')).map((b) => b.textContent?.trim())).toEqual(['Change car']);
    expect(Array.from(more.querySelectorAll('button')).map((b) => b.textContent?.trim())).toEqual(['Back', 'Cancel review', 'Check current claim']);
    for (const b of Array.from(root.querySelectorAll<HTMLButtonElement>('.manual-summary > .gcsp-actions button, details.manual-more-options button'))) b.click();
    for (const handler of Object.values(handlers)) expect(handler).toHaveBeenCalledOnce();
  });
  it('reads back five rows and Your details with mapped edit controls before explicit submission', () => {
    const root = fixture.nativeElement as HTMLElement;
    const headings = Array.from(root.querySelectorAll('h2')).map((node) => node.textContent?.trim());
    for (const title of ['Your replacement order', 'Driver and licence', 'Points and contract', 'Collection', 'Your details', 'Car you are returning', 'Before you submit']) expect(headings).toContain(title);
    expect(root.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Submit order');
    expect(text()).not.toContain('dated-terms'); expect(text()).not.toContain('Terms valid until');
    expect(root.querySelectorAll('.gcsp-summary-section[data-card] button')).toHaveLength(4);
  });
  it('renders the readback as one row list with no card or panel containers (FUCQ-355)', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.gcsp-card, .gcsp-panel, .gcsp-card-body')).toHaveLength(0);
    const keys = Array.from(root.querySelectorAll('.gcsp-summary-section[data-card]')).map((row) => row.getAttribute('data-card'));
    expect(keys).toEqual(['order', 'driver', 'points', 'collection', 'details', 'return']);
    for (const row of Array.from(root.querySelectorAll('.gcsp-summary-section[data-card]'))) {
      expect(row.querySelector('h2')?.textContent?.trim()).toBeTruthy();
      if (['return', 'details'].includes(row.getAttribute('data-card')!)) { if (row.getAttribute('data-card') === 'return') expect(row.querySelector('button')).toBeNull(); continue; }
      expect(row.querySelector('button')?.textContent?.trim()).toBeTruthy();
      expect(row.querySelector('.vm-facts.gcsp-record-facts')).not.toBeNull();
    }
    expect(root.querySelector('.manual-vehicle')).not.toBeNull();
  });
  it('shows no cash contribution for the actual pinned employee-scheme null value', () => {
    fixture.componentRef.setInput('projection', { ...projection(), claim: { ...claim, quote: { ...claim.quote,
      terms: { kind: 'employee-scheme', contribution: null } } } }); fixture.detectChanges();
    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-card="points"]')!;
    const label = Array.from(card.querySelectorAll('dt')).find((entry) => entry.textContent?.trim() === 'Cash contribution')!;
    expect(label.nextElementSibling?.textContent?.trim()).toBe('None');
    const heroLabel = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.manual-vehicle dt')).find((entry) => entry.textContent?.trim() === 'Contribution')!;
    expect(heroLabel.nextElementSibling?.textContent?.trim()).toBe('None');
  });
  it('offers finish and printing for an actual saved outcome without exposing its internal car key', () => {
    fixture.componentRef.setInput('projection', { ...projection(), order: order('pending'), claim: null }); fixture.detectChanges();
    expect(text()).toContain('Next steps'); expect(text()).toContain('Finish'); expect(text()).toContain('Print order');
    expect(text()).not.toContain('exact-car'); expect(text()).not.toContain('Car ID');
    expect((fixture.nativeElement as HTMLElement).querySelector('gcsp-stage-list')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.manual-outcome')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.gcsp-card, .gcsp-panel, .gcsp-card-body')).toHaveLength(0);
  });
  it('retains supplied terms and declarations while missing details authority blocks submission', () => {
    fixture.componentRef.setInput('declarations', { required: true }); fixture.detectChanges();
    expect(text()).toContain('Pinned BMW'); expect(text()).toContain('Actual supplied scheme wording.'); expect(text()).not.toContain('dated-terms');
    const submit = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBe(true); expect(submit.getAttribute('aria-describedby')).toBe('manual-details-status'); expect(text()).toContain('contact and collection details are unavailable');
    const event = new Event('submit', { cancelable: true }); (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(event); expect(event.defaultPrevented).toBe(true);
  });
  it.each([false, true])('gives terminal expiry recovery before missing details or dirty guidance (dirty=%s)', (dirty) => {
    fixture.componentRef.setInput('projection', { ...projection(), state: 'expired', canRelease: false, canSubmit: false });
    fixture.componentRef.setInput('detailsDirty', dirty); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement; const status = root.querySelector('#manual-details-status')!.textContent ?? '';
    expect(status).toContain('Your reservation has expired.'); expect(status).toContain('Refresh stock to choose again.');
    expect(status).not.toContain('details are unavailable'); expect(status).not.toContain('Save your details');
    const submitted = vi.fn(); fixture.componentInstance.submit.subscribe(submitted);
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })); expect(submitted).not.toHaveBeenCalled();
  });
  it('emits submission only from a deliberate valid native submit with server permission', () => {
    const submitted = vi.fn(); fixture.componentInstance.submit.subscribe(submitted);
    fixture.componentRef.setInput('declarations', { required: true }); fixture.componentRef.setInput('projection', { ...projection(), canSubmit: true }); fixture.detectChanges();
    expect(submitted).not.toHaveBeenCalled(); const form = (fixture.nativeElement as HTMLElement).querySelector('form')!;
    const event = new Event('submit', { cancelable: true }); form.dispatchEvent(event); expect(event.defaultPrevented).toBe(true); expect(submitted).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('declarations', {}); fixture.detectChanges(); form.dispatchEvent(new Event('submit', { cancelable: true })); expect(submitted).toHaveBeenCalledOnce();
  });
  it.each(['busy', 'resumeRequired', 'permission'] as const)('blocks native submission during %s', (guard) => {
    const submitted = vi.fn(); fixture.componentInstance.submit.subscribe(submitted);
    fixture.componentRef.setInput('declarations', { required: true }); fixture.componentRef.setInput('projection', { ...projection(), canSubmit: guard !== 'permission' });
    if (guard !== 'permission') fixture.componentRef.setInput(guard, true); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement; root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true); expect(submitted).not.toHaveBeenCalled();
  });
  it('renders current saved details without the former permanent unavailable hold', () => {
    fixture.componentRef.setInput('projection', { ...projection(), reviewDetails: { reviewDetailsVersion: 2, details: { contact: { phone: '01632 960000', email: 'actual@example.test' }, expectedReturnMileage: 7000, specialRequirements: 'Actual saved request' },
      mode: 'replacement', frozen: false, editable: true, binding: { expectedDraftVersion: 3 }, constraints: { maximumSpecialRequirements: 80, maximumReturnMileage: 200000 },
      requestedCollection: { date: '2026-12-01', locationId: 'supplied-centre' }, oldContractId: 'old-contract', currentContract: null, contract: null,
      hold: { holdId: 'held-car' }, quote: { quoteId: 'actual-quote' }, orderNumber: '1234567' } as unknown as ManualReviewDetails });
    fixture.componentRef.setInput('detailsDraft', { contact: { phone: '01632 960000', email: 'actual@example.test' }, expectedReturnMileage: 7000, specialRequirements: 'Actual saved request' }); fixture.detectChanges();
    expect(text()).toContain('actual@example.test'); expect(text()).toContain('Actual saved request'); expect(text()).not.toContain('supplied-centre'); expect(text()).toContain('Tuesday 1 December 2026');
    expect(text()).not.toContain('details are unavailable'); expect((fixture.nativeElement as HTMLElement).querySelectorAll('form')).toHaveLength(1);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('form form')).toHaveLength(0);
  });
  it('associates each native checkbox and emits only its actual declaration ID', () => {
    const changed = vi.fn(); fixture.componentInstance.declarationChange.subscribe(changed);
    const checkbox = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect((fixture.nativeElement as HTMLElement).querySelector(`label[for="${checkbox.id}"]`)?.textContent).toContain('I confirm the required declaration');
    checkbox.checked = true; checkbox.dispatchEvent(new Event('change')); expect(changed).toHaveBeenCalledExactlyOnceWith({ id: 'required', checked: true });
    fixture.componentRef.setInput('resumeRequired', true); fixture.detectChanges(); expect(checkbox.closest('fieldset')!.disabled).toBe(true);
    checkbox.dispatchEvent(new Event('change')); expect(changed).toHaveBeenCalledOnce();
  });
  it.each(['pending', 'acknowledged', 'refused'] as const)('shows actual %s state and no repeated submit form', (status) => {
    fixture.componentRef.setInput('projection', { ...projection(), order: order(status), claim: null }); fixture.detectChanges();
    expect(text()).toContain('GCS-123'); expect(text()).toContain('1234567'); expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
    expect(text()).toContain(status === 'acknowledged' ? 'Awaiting approval' : status === 'refused' ? 'Handoff failed' : 'Handoff pending');
    expect(text()).not.toContain('Order approved'); expect((fixture.nativeElement as HTMLElement).querySelectorAll('.is-complete')).toHaveLength(status === 'acknowledged' ? 1 : 0);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('h1')).toHaveLength(1);
  });
  it('does not present a latest claim snapshot as frozen order-addressed readback', () => {
    fixture.componentRef.setInput('projection', { ...projection(), order: order('pending'), reviewDetails: { details: { contact: { email: 'unmatched@example.test' } } } as unknown as ManualReviewDetails }); fixture.detectChanges();
    expect(text()).not.toContain('unmatched@example.test'); expect((fixture.nativeElement as HTMLElement).querySelector('gcsp-manual-review-details')).toBeNull();
  });
  it('offers status read, finish and print for a pending handoff without another submit', () => {
    fixture.componentRef.setInput('projection', { ...projection(), order: order('pending'), claim: null }); fixture.detectChanges();
    const checked = vi.fn(); fixture.componentInstance.check.subscribe(checked);
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')); expect(buttons).toHaveLength(3);
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Finish', 'Print order', 'Check order status']); buttons[2].click(); expect(checked).toHaveBeenCalledOnce();
  });
  const savedDetails = () => ({ reviewDetailsVersion: 2, details: { contact: { phone: '01632 960000', email: 'actual@example.test' }, expectedReturnMileage: 7000, specialRequirements: '' },
    mode: 'replacement', frozen: false, editable: true, binding: { expectedDraftVersion: 3 }, constraints: { maximumSpecialRequirements: 80, maximumReturnMileage: 200000 },
    requestedCollection: { date: '2026-12-01', locationId: 'c' }, oldContractId: 'old', currentContract: null, contract: null, hold: { holdId: 'h' }, quote: { quoteId: 'q' }, orderNumber: '1234567' } as unknown as ManualReviewDetails);
  const draft = { contact: { phone: '01632 960000', email: 'actual@example.test' }, expectedReturnMileage: 7000, specialRequirements: '' };
  it('edits Your details inline on the summary and only emits detail outputs (FUCQ-355)', () => {
    fixture.componentRef.setInput('projection', { ...projection(), reviewDetails: savedDetails() }); fixture.componentRef.setInput('detailsDraft', draft); fixture.componentRef.setInput('canSaveDetails', true); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement; const spies = Object.fromEntries(['browse', 'cancel', 'back', 'edit', 'submit', 'resume'].map((n) => [n, vi.fn()]));
    for (const [n, spy] of Object.entries(spies)) (fixture.componentInstance as unknown as Record<string, { subscribe(fn: () => void): void }>)[n].subscribe(spy);
    const changed = vi.fn(); const saved = vi.fn(); fixture.componentInstance.detailsChange.subscribe(changed); fixture.componentInstance.saveDetails.subscribe(saved);
    const row = root.querySelector('[data-card="details"]')!; expect(row.querySelector('h2')!.textContent?.trim()).toBe('Your details');
    expect(root.querySelector('#manual-contact-phone')).toBeNull(); expect(row.textContent).toContain('actual@example.test'); expect(row.textContent).toContain('7000 mi');
    row.querySelector<HTMLButtonElement>('button[aria-label="Change your details"]')!.click(); fixture.detectChanges();
    const phone = root.querySelector<HTMLInputElement>('#manual-contact-phone')!; phone.value = '01632 960111'; phone.dispatchEvent(new Event('input'));
    expect(changed).toHaveBeenCalledExactlyOnceWith({ ...draft, contact: { ...draft.contact, phone: '01632 960111' } });
    root.querySelector('form#manual-details-form')!.dispatchEvent(new Event('submit', { cancelable: true })); expect(saved).toHaveBeenCalledOnce();
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
    expect(Array.from(root.querySelectorAll('[data-card="return"] dt')).map((n) => n.textContent?.trim())).not.toContain('Expected return mileage');
  });
  it('gives the summary and outcome one primary button each (FUCQ-355)', () => {
    const primary = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button.gcsp-button')).filter((b) => !b.classList.contains('gcsp-button-ghost')).map((b) => b.textContent?.trim());
    fixture.componentRef.setInput('projection', { ...projection(), reviewDetails: savedDetails() }); fixture.componentRef.setInput('detailsDraft', draft); fixture.detectChanges();
    expect(primary()).toEqual(['Submit order']);
    fixture.componentRef.setInput('projection', { ...projection(), order: order('pending'), claim: null }); fixture.detectChanges(); expect(primary()).toEqual(['Finish']);
  });
});
