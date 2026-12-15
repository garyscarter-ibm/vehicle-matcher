import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ChoicePillsComponent } from '../kit/choice-pills.component';
import { CountBarsComponent } from '../kit/count-bars.component';
import { MetricTileComponent } from '../kit/metric-tile.component';
import { PairedBarRow, PairedBarsComponent } from '../kit/paired-bars.component';
import { StackedBar, StackedBarSeries, StackedBarsComponent } from '../kit/stacked-bars.component';
import { GregHistoryStatusComponent } from './greg-history-status.component';
import { GregHistoryStore } from './greg-history.store';
import { GREG_PERIODS, GregPeriod, kpisFor, releasesFor, shortDay } from './greg-overview.model';

const SERIES: readonly StackedBarSeries[] = [
  { key: 'buddy', label: 'Placed by Buddy', colour: '#037493' },
  { key: 'manual', label: 'Chosen manually', colour: '#e76624' },
  { key: 'notTaken', label: 'Not taken', colour: '#c4c9cf' },
  { key: 'open', label: 'Still to place', colour: '#9fd0dd' },
];

@Component({
  selector: 'gcsp-greg-overview',
  imports: [ChoicePillsComponent, CountBarsComponent, MetricTileComponent, PairedBarsComponent, StackedBarsComponent, GregHistoryStatusComponent],
  templateUrl: './greg-overview.component.html', styleUrl: './greg-overview.component.css',
})
export class GregOverviewComponent {
  readonly store = inject(GregHistoryStore);
  readonly periods = GREG_PERIODS; readonly series = SERIES;
  readonly period = signal<GregPeriod>('last12');
  readonly history = this.store.history;
  readonly rows = computed(() => { const h = this.history(); return h ? releasesFor(h, this.period()) : []; });
  readonly kpis = computed(() => { const h = this.history(); return h ? kpisFor(h, this.rows()) : []; });
  readonly latest = computed(() => { const date = this.history()?.releases.at(-1)?.date; return date ? shortDay(date) : ''; });
  readonly bars = computed<readonly StackedBar[]>(() => {
    // Today's unplaced cars are still on offer, not lost, so they get their own series.
    const rows = this.rows(); const lastLive = rows.map(r => r.live).lastIndexOf(true);
    return rows.map((r, i) => ({ id: r.releaseId, label: shortDay(r.date), values: r.live ? [r.buddy, r.manual, 0, r.notTaken] : [r.buddy, r.manual, r.notTaken, 0], live: r.live, marker: i === lastLive ? 'Today' : '' }));
  });
  readonly demand = computed<readonly PairedBarRow[]>(() => (this.history()?.demandVsSupply ?? []).map(d => d.wanted > d.released
    ? { label: d.label, first: d.wanted, second: d.released, note: `${d.wanted - d.released} short`, tone: 'bad' as const }
    : { label: d.label, first: d.wanted, second: d.released, note: 'Covered', tone: 'good' as const }));
  readonly declines = computed(() => (this.history()?.declineReasons ?? []).map(d => ({ label: d.label, count: d.count })));
  readonly declineTotal = computed(() => this.declines().reduce((total, d) => total + d.count, 0));
  constructor() { const detach = this.store.attach(); inject(DestroyRef).onDestroy(detach); }
  choose(id: string): void { this.period.set(id as GregPeriod); }
}
