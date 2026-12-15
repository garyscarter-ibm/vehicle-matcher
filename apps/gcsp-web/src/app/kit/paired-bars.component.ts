import { Component, computed, input } from '@angular/core';

export interface PairedBarRow { readonly label: string; readonly first: number; readonly second: number; readonly note: string; readonly tone: 'bad' | 'good' }
let sequence = 0;

/** Two thin bars per row on one shared scale, with both counts and a verdict in words. */
@Component({
  selector: 'gcsp-paired-bars', host: { style: 'display: block; min-width: 0' }, styleUrl: './paired-bars.component.css',
  template: `
  <figure class="gcsp-paired" [attr.aria-labelledby]="id">
    <figcaption [id]="id" class="gcsp-vh">{{ label() }}</figcaption>
    <ul class="gcsp-paired-legend"><li><i class="is-first"></i>{{ firstLabel() }}</li><li><i class="is-second"></i>{{ secondLabel() }}</li></ul>
    <ul class="gcsp-paired-rows">@for (row of rows(); track $index) {
      <li class="gcsp-paired-row"><span class="gcsp-paired-label" [title]="row.label">{{ row.label }}</span>
        <span class="gcsp-paired-track" aria-hidden="true"><span class="is-first" [style.width.%]="share(row.first)"></span><span class="is-second" [style.width.%]="share(row.second)"></span></span>
        <span class="gcsp-paired-counts" aria-hidden="true">{{ row.first }} / {{ row.second }}</span><span class="gcsp-vh">{{ firstLabel() }} {{ row.first }}, {{ secondLabel() }} {{ row.second }}.</span>
        <span class="gcsp-paired-note" [class.is-bad]="row.tone === 'bad'" [class.is-good]="row.tone === 'good'">{{ row.note }}</span></li>
    } @empty { <li class="gcsp-paired-empty">None</li> }</ul>
  </figure>`,
})
export class PairedBarsComponent {
  readonly label = input(''); readonly firstLabel = input(''); readonly secondLabel = input('');
  readonly rows = input<readonly PairedBarRow[]>([]);
  readonly id = `gcsp-paired-${++sequence}`;
  private readonly max = computed(() => Math.max(1, ...this.rows().flatMap(r => [r.first, r.second])));
  share(value: number): number { return Math.round(Math.max(0, value) / this.max() * 10000) / 100; }
}
