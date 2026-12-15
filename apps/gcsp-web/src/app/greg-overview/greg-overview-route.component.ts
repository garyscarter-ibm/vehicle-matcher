import { Component, TemplateRef, computed, inject, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { GregNavigationComponent, GregView } from '../kit/greg-navigation.component';
import { GregMoreComponent } from './greg-more.component';
import { GregNextOrderComponent } from './greg-next-order.component';
import { GregOverviewComponent } from './greg-overview.component';

/** The three simplified Greg pages share one tab bar; the route's data names the page. */
@Component({
  selector: 'gcsp-greg-overview-route', imports: [GregNavigationComponent, GregOverviewComponent, GregNextOrderComponent, GregMoreComponent],
  template: `<gcsp-greg-navigation [page]="page" [showIntro]="true" [panels]="panels()" />
    <ng-template #overview><gcsp-greg-overview /></ng-template>
    <ng-template #upcoming><gcsp-greg-next-order /></ng-template>
    <ng-template #more><gcsp-greg-more /></ng-template>`,
  styles: ':host { display: block; min-width: 0; }',
})
export class GregOverviewRouteComponent {
  readonly page = inject(ActivatedRoute).snapshot.data['page'] as GregView;
  private readonly overview = viewChild<TemplateRef<unknown>>('overview');
  private readonly upcoming = viewChild<TemplateRef<unknown>>('upcoming');
  private readonly more = viewChild<TemplateRef<unknown>>('more');
  readonly panels = computed(() => ({ [this.page]: { overview: this.overview(), upcoming: this.upcoming(), more: this.more() }[this.page as 'overview' | 'upcoming' | 'more'] }));
}
