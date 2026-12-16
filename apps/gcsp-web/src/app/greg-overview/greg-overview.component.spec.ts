import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPort } from '../auth/auth.port';
import { GregClient } from '../greg-demand-policy/greg.client';
import type { GregResult } from '../greg-demand-policy/greg.types';
import { LiveRefreshService } from '../live-refresh.service';
import { parseGregHistory } from './greg-history.projection';
import { historyBody } from './greg-history.fixtures';
import type { GregHistory } from './greg-history.types';
import { GregMoreComponent } from './greg-more.component';
import { GregNextOrderComponent } from './greg-next-order.component';
import { GregOverviewComponent } from './greg-overview.component';

const context = { subject: 'greg', environmentId: 'isolated', runId: 'run-1', roles: ['greg' as const], policyVersion: 'policy-1', capabilities: [] };
const history = (): GregHistory => { const r = parseGregHistory(historyBody(), 'run-1'); if (r.state !== 'ready') throw new Error('fixture'); return r.value; };
const ok = (value = history()): GregResult<GregHistory> => ({ state: 'ready', value });
const down: GregResult<GregHistory> = { state: 'refused', value: null, refusal: { status: 'unavailable', code: 'history-unavailable', reason: 'x', retryable: true } };

describe('Greg history pages', () => {
  const client = { loadHistory: vi.fn<GregClient['loadHistory']>() }; let pulse: () => void | Promise<void> = () => undefined;
  beforeEach(() => {
    client.loadHistory.mockReset().mockResolvedValue(ok());
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthPort, useValue: { state: signal({ status: 'ready', context }), signIn: vi.fn() } }, { provide: GregClient, useValue: client },
      { provide: LiveRefreshService, useValue: { subscribe: (refresh: () => void | Promise<void>) => { pulse = refresh; return () => undefined; } } }] });
  });
  afterEach(() => TestBed.resetTestingModule());
  async function mount<T>(type: new () => T): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(type); fixture.detectChanges(); await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).toBeNull(); }); return fixture;
  }
  const text = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

  it('shows a loading skeleton first, then the four tiles, chart and panels for the last 12 releases', async () => {
    const fixture = TestBed.createComponent(GregOverviewComponent); fixture.detectChanges();
    const skeleton = fixture.nativeElement.querySelector('.gcsp-skeleton') as HTMLElement;
    expect(skeleton.dataset['layout']).toBe('dashboard'); expect(skeleton.querySelectorAll('.gcsp-skeleton-stats.is-tiles > div')).toHaveLength(4);
    expect(skeleton.querySelector('.gcsp-skeleton-pair')).not.toBeNull(); expect(skeleton.querySelector('[role="status"]')?.textContent).toBe('Loading the release history.');
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.greg-kpis')).not.toBeNull(); });
    const root = fixture.nativeElement as HTMLElement;
    expect(Array.from(root.querySelectorAll('.gcsp-tile-label'), n => n.textContent)).toEqual(['Cars released', 'Placed by Buddy', 'First offer accepted', 'Cars not taken']);
    expect(text(fixture)).toContain('Latest release 16 Dec'); expect(text(fixture)).toContain('Of 229 Buddy offers');
    expect(Array.from(root.querySelectorAll('.gcsp-pill'), n => n.textContent)).toEqual(['Last 12 releases', 'Last 4', 'This year']);
    expect(root.querySelectorAll('.gcsp-stacked-chart rect').length).toBeGreaterThan(12);
    expect(text(fixture)).toContain('Today'); expect(text(fixture)).toContain('15 short'); expect(text(fixture)).toContain('Covered'); expect(text(fixture)).toContain('64 declines with a reason');
    expect(root.querySelector('.gcsp-stacked-chart')!.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelectorAll('.gcsp-stacked table tbody tr')).toHaveLength(12);
    expect(Array.from(root.querySelectorAll('.gcsp-stacked-legend li'), n => n.textContent)).toContain('Still to place');
    expect(text(fixture)).not.toMatch(/—|demo|synthetic|fictional|example/i);
  });
  it('filters the release list client-side when a period is chosen', async () => {
    const fixture = await mount(GregOverviewComponent); const root = fixture.nativeElement as HTMLElement;
    const pill = (label: string) => Array.from(root.querySelectorAll<HTMLButtonElement>('.gcsp-pill')).find(b => b.textContent === label)!;
    pill('Last 4').click(); fixture.detectChanges();
    expect(root.querySelectorAll('.gcsp-stacked table tbody tr')).toHaveLength(4); expect(pill('Last 4').getAttribute('aria-pressed')).toBe('true');
    expect(text(fixture)).toContain('4 releases since 25 Nov'); expect(client.loadHistory).toHaveBeenCalledOnce();
    pill('This year').click(); fixture.detectChanges(); expect(root.querySelectorAll('.gcsp-stacked table tbody tr')).toHaveLength(13);
  });
  it('picks up a new release without reload and never blanks to loading on the automatic read', async () => {
    const fixture = await mount(GregOverviewComponent); const root = fixture.nativeElement as HTMLElement;
    const more = history(); const added = { ...more, releases: [...more.releases, { releaseId: 'release-live-2', date: '2026-12-17', live: true, released: 5, buddy: 3, manual: 1, notTaken: 1 }] };
    let release!: (r: GregResult<GregHistory>) => void; client.loadHistory.mockReturnValueOnce(new Promise(done => { release = done; }));
    const refreshing = pulse(); fixture.detectChanges();
    expect(root.querySelector('.gcsp-skeleton')).toBeNull(); expect(root.querySelector('.greg-kpis')).not.toBeNull(); expect(text(fixture)).toContain('Latest release 16 Dec');
    release(ok(added)); await refreshing; fixture.detectChanges();
    expect(text(fixture)).toContain('Latest release 17 Dec');
    client.loadHistory.mockResolvedValueOnce(down); await pulse(); fixture.detectChanges(); expect(text(fixture)).toContain('Latest release 17 Dec');
  });
  it('says the history is unavailable with Try again when nothing can be shown', async () => {
    client.loadHistory.mockResolvedValueOnce(down); const fixture = TestBed.createComponent(GregOverviewComponent); fixture.detectChanges();
    await vi.waitFor(() => { fixture.detectChanges(); expect(text(fixture)).toContain('Release history is not available'); });
    client.loadHistory.mockResolvedValueOnce(ok()); (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!.click();
    await vi.waitFor(() => { fixture.detectChanges(); expect(text(fixture)).toContain('Cars released'); });
  });
  it('renders the recommendation, order mix, reasons and last order, with the request button going to the order flow', async () => {
    const fixture = await mount(GregNextOrderComponent); const root = fixture.nativeElement as HTMLElement;
    expect(text(fixture)).toContain('Recommended for the January release'); expect(text(fixture)).toContain('34 cars');
    expect(text(fixture)).toContain('Covers 31 employees who renew before April and have no suitable car today.');
    expect(text(fixture)).toContain('Spend about £1.46m');
    const button = Array.from(root.querySelectorAll('a')).find(a => a.textContent === 'Review and request from Production')!; expect(button.getAttribute('href')).toBe('/greg/plan');
    expect(text(fixture)).toContain('3 Series Touring 320iPetrol and plug-in hybrid'); expect(text(fixture)).toContain('Electric');
    expect(root.querySelectorAll('.greg-why li')).toHaveLength(2);
    expect(text(fixture)).toContain('December request: 28 cars, confirmed by Production on 2 Dec. 24 are already placed with employees.');
  });
  it('links every earlier Greg screen from Cases, policy and detail', () => {
    const fixture = TestBed.createComponent(GregMoreComponent); fixture.detectChanges();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'), a => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([['Next order planning detail', '/greg/plan'], ['Demand and supply', '/greg'], ['Policy', '/greg#policy'], ['Order requests', '/greg/plan#gcsp-order-requests'],
      ['Route comparison', '/comparison'], ['Renewal cases', '/greg/cases']]);
  });
});
