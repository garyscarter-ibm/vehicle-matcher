import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { OutboxMessage } from '../outbox/outbox.client';
import { MailDetailComponent, previewDocument } from './mail-detail.component';

// OfferMessages.render output for an active offer (Node renderOfferMessage emits the same bytes).
const OFFER_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your vehicle offer is ready to review</title></head><body style="margin:0;background:#f5f6f6;color:#1f2328;font-family:Arial,sans-serif;line-height:1.6"><main style="max-width:600px;margin:0 auto;padding:24px;background:#fff;overflow-wrap:anywhere"><p style="font-size:14px;color:#4e545d">GCSP employee vehicle scheme</p><h1 style="font-size:26px;line-height:1.25">Paula, your vehicle offer is ready to review</h1><h2 style="font-size:20px">G21 Touring 320i</h2><div style="background:#fff;border:1px solid #dcdee1;padding:16px;margin:16px 0 24px"><p style="margin:0;">Respond by 11:00 on Wednesday 18 November.</p></div><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0"><tr><td bgcolor="#037493"><a style="display:inline-block;padding:12px 24px;border:1px solid #037493;background:#037493;color:#fff;font-weight:bold;text-decoration:none" href="https://gcsp-proof.example.test/gcsp/offers/offer-1">View offer</a></td></tr></table><p style="font-size:12px;color:#4e545d">If you cannot use the button, copy this address:</p><p style="font-size:12px;word-break:break-all">https://gcsp-proof.example.test/gcsp/offers/offer-1</p></main></body></html>';
const parsed = (frame: HTMLIFrameElement) => new DOMParser().parseFromString(frame.getAttribute('srcdoc') ?? '', 'text/html');
const captured = (htmlBody: string): OutboxMessage => ({ jobId: 'mail-2', messageKind: 'offer', state: 'sent', transport: 'captured', attempts: 1, error: null, nextAttemptAt: null, time: '2026-11-18T09:00:00Z', recipient: { employeeId: 'employee-paula', name: 'Paula Mason' }, subject: 'Your vehicle offer is ready to review', textBody: null, htmlBody, offerLink: '/gcsp/offers/offer-1' });
afterEach(() => TestBed.resetTestingModule());
describe('shared captured email detail', () => {
  it('preserves safe sanitized sandboxed HTML, plain text, status and offer link handling', async () => {
    const fixture = TestBed.createComponent(MailDetailComponent);
    const message: OutboxMessage = { jobId: 'mail-1', messageKind: 'offer', state: 'sent', transport: 'captured', attempts: 1, error: null, nextAttemptAt: null, time: '2026-11-16T11:30:00Z', recipient: { employeeId: 'paula', name: 'Paula Mason' }, subject: 'Your car offer', textBody: 'Your car is ready.', htmlBody: '<p>Your car</p><script>window.bad=true</script>', offerLink: 'javascript:alert(1)' };
    fixture.componentRef.setInput('message', message); await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement; const frame = root.querySelector('iframe')!;
    expect(frame.getAttribute('sandbox')).toBe(''); expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame.getAttribute('srcdoc')).toContain('<p>Your car</p>'); expect((window as { bad?: boolean }).bad).toBeUndefined();
    expect(root.textContent).toContain('Captured, not sent'); expect(root.querySelector('a')).toBeNull();
    fixture.componentRef.setInput('message', { ...message, offerLink: '/gcsp/offers/offer-1' });
    fixture.componentRef.setInput('showHeading', false); await fixture.whenStable();
    expect(root.querySelector('h2')).toBeNull(); expect(root.querySelector('a')?.getAttribute('href')).toBe('/gcsp/offers/offer-1');
    expect(root.querySelector('pre')?.textContent).toBe('Your car is ready.');
  });
  it('keeps the generated offer email typography, spacing and action styling in the preview (FUCQ-524)', async () => {
    const fixture = TestBed.createComponent(MailDetailComponent);
    fixture.componentRef.setInput('message', captured(OFFER_HTML)); await fixture.whenStable();
    const doc = parsed(fixture.nativeElement.querySelector('iframe'));
    expect(doc.title).toBe('Your vehicle offer is ready to review');
    expect(doc.body.textContent?.trim().startsWith('GCSP employee vehicle scheme')).toBe(true);
    expect(doc.body.getAttribute('style')).toContain('font-family:Arial,sans-serif');
    expect(doc.querySelector('main')?.getAttribute('style')).toContain('max-width:600px;margin:0 auto;padding:24px');
    expect(doc.querySelector('h1')?.getAttribute('style')).toBe('font-size:26px;line-height:1.25');
    const action = doc.querySelector('a')!;
    expect(action.textContent).toBe('View offer'); expect(action.getAttribute('href')).toBe('https://gcsp-proof.example.test/gcsp/offers/offer-1');
    expect(action.getAttribute('style')).toContain('padding:12px 24px'); expect(action.getAttribute('style')).toContain('background:#037493;color:#fff');
    expect(doc.querySelector('td')?.getAttribute('bgcolor')).toBe('#037493');
  });
  it('keeps hostile email content inert: empty sandbox, script-free preview policy and nothing in the host page (FUCQ-524)', async () => {
    const hostile = '<meta http-equiv="Content-Security-Policy" content="script-src *"><base href="https://evil.example/">'
      + '<script>window.f524 = 1</script><img src="x" onerror="window.f524 = 2"><a href="javascript:window.f524 = 3">Run</a>'
      + '<a href="https://evil.example/" target="_top">Top</a><form action="https://evil.example/"><button>Send</button></form>'
      + '<meta http-equiv="refresh" content="0;url=https://evil.example/">';
    const fixture = TestBed.createComponent(MailDetailComponent);
    fixture.componentRef.setInput('message', captured(hostile)); await fixture.whenStable(); await new Promise((done) => setTimeout(done));
    const root: HTMLElement = fixture.nativeElement; const frames = root.querySelectorAll('iframe'); const frame = frames[0];
    expect(frames.length).toBe(1); expect(frame.getAttribute('sandbox')).toBe(''); expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    const policy = parsed(frame).head.firstElementChild!;
    expect(policy.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    expect(policy.getAttribute('content')).toBe("default-src 'none'; img-src * data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'");
    expect(frame.getAttribute('srcdoc')?.startsWith(previewDocument('').trim())).toBe(true);
    expect((window as { f524?: number }).f524).toBeUndefined();
    expect(root.querySelectorAll('script, form, base, [onerror], a[href^="javascript"]').length).toBe(0);
    expect(document.querySelectorAll('script[src*="evil"], base[href*="evil"]').length).toBe(0);
  });
});
