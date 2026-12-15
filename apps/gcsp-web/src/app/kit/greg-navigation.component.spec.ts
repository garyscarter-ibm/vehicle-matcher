import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { GregNavigationComponent, GregView } from './greg-navigation.component';

@Component({ imports: [GregNavigationComponent], template: `<gcsp-greg-navigation [page]="page" [panels]="{ dashboard: demand, policy: policy }" /><ng-template #demand>Saved demand</ng-template><ng-template #policy>Policy draft</ng-template>` })
class Host { readonly page = inject(ActivatedRoute).snapshot.data['page'] as GregView; }

@Component({ imports: [GregNavigationComponent], template: `<gcsp-greg-navigation [page]="page" [showIntro]="true" [panels]="{ overview: a, upcoming: b, more: c }" /><ng-template #a>Release scorecard</ng-template><ng-template #b>Next order page</ng-template><ng-template #c>All the detail</ng-template>` })
class TopHost { readonly page = inject(ActivatedRoute).snapshot.data['page'] as GregView; }

describe('shared Greg dashboard navigation', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([
    { path: 'greg', component: Host, data: { page: 'dashboard' } },
    { path: 'greg/plan', component: Host, data: { page: 'next-order' } },
    { path: 'greg/cases', component: Host, data: { page: 'cases' } },
    { path: 'comparison', component: Host, data: { page: 'comparison' } },
    { path: 'greg/overview', component: TopHost, data: { page: 'overview' } },
    { path: 'greg/next-order', component: TopHost, data: { page: 'upcoming' } },
    { path: 'greg/more', component: TopHost, data: { page: 'more' } },
  ])] }));
  it('connects all six source-order controls to existing routes without losing unrelated query context', async () => {
    const harness = await RouterTestingHarness.create('/greg?brand=mini'); const router = TestBed.inject(Router);
    const buttons = () => harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('[role=tab]');
    expect(Array.from(buttons(), button => button.textContent)).toEqual(['Next order', 'Demand and supply', 'Policy', 'Order requests', 'Route comparison', 'Renewal cases']);
    const expected = ['/greg/plan?brand=mini', '/greg?brand=mini', '/greg?brand=mini#policy', '/greg/plan?brand=mini#gcsp-order-requests', '/comparison?brand=mini', '/greg/cases?brand=mini'];
    for (let index = 0; index < expected.length; index++) {
      buttons()[index].click(); await harness.fixture.whenStable(); harness.detectChanges();
      expect(router.url).toBe(expected[index]); expect(buttons()[index].getAttribute('aria-selected')).toBe('true');
    }
  });
  it('reflects direct fragments, query selections and history while retaining both local panels', async () => {
    const harness = await RouterTestingHarness.create('/greg#policy');
    const selected = () => harness.routeNativeElement!.querySelector('[role=tab][aria-selected=true]')?.textContent;
    expect(selected()).toBe('Policy'); expect(harness.routeNativeElement!.textContent).toContain('Saved demand'); expect(harness.routeNativeElement!.textContent).toContain('Policy draft');
    const policy = harness.routeNativeElement!.querySelector('[role=tabpanel]:not([hidden])');
    await harness.navigateByUrl('/greg?view=policy'); expect(selected()).toBe('Policy');
    expect(harness.routeNativeElement!.querySelector('[role=tabpanel]:not([hidden])')).toBe(policy);
    await harness.navigateByUrl('/greg'); expect(selected()).toBe('Demand and supply');
    await harness.navigateByUrl('/greg/plan#gcsp-order-requests'); expect(selected()).toBe('Order requests');
    await harness.navigateByUrl('/greg/plan?view=orders'); expect(selected()).toBe('Order requests');
  });
  it('offers the three simplified pages, with the detail link last, and keeps the selected one in step with the route', async () => {
    const harness = await RouterTestingHarness.create('/greg/overview?brand=mini'); const router = TestBed.inject(Router);
    const tabs = () => Array.from(harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('[role=tab]'));
    expect(tabs().map(tab => tab.textContent)).toEqual(['How releases are going', 'Next order', 'Cases, policy and detail']);
    expect(tabs().map(tab => tab.classList.contains('gcsp-tab-end'))).toEqual([false, false, true]);
    expect(harness.routeNativeElement!.querySelector('h1')?.textContent).toBe('Employee car ordering');
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    for (const [index, url] of [[1, '/greg/next-order?brand=mini'], [2, '/greg/more?brand=mini'], [0, '/greg/overview?brand=mini']] as const) {
      tabs()[index].click(); await harness.fixture.whenStable(); harness.detectChanges();
      expect(router.url).toBe(url); expect(tabs()[index].getAttribute('aria-selected')).toBe('true');
    }
    await harness.navigateByUrl('/greg/next-order'); expect(harness.routeNativeElement!.textContent).toContain('Next order page');
  });
});
