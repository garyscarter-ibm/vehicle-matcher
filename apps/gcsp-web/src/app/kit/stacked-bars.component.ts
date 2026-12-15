import { Component, computed, input } from '@angular/core';

export interface StackedBarSeries { readonly key: string; readonly label: string; readonly colour: string }
export interface StackedBar { readonly id: string; readonly label: string; readonly values: readonly number[]; readonly live?: boolean; readonly marker?: string }
const WIDTH = 760; const HEIGHT = 244; const LEFT = 34; const BASE = 204; const TOP = 14; const GAP = 2;
let sequence = 0;

/** One stacked column per bar with y gridlines, a legend and a visually hidden table of the same figures. */
@Component({
  selector: 'gcsp-stacked-bars', host: { style: 'display: block; min-width: 0' }, styleUrl: './stacked-bars.component.css',
  template: `
  <figure class="gcsp-stacked" [attr.aria-labelledby]="id">
    <figcaption [id]="id" class="gcsp-vh">{{ label() }}</figcaption>
    <ul class="gcsp-stacked-legend">@for (s of series(); track s.key) { <li><i [style.background]="s.colour"></i>{{ s.label }}</li> }</ul>
    <svg class="gcsp-stacked-chart" [attr.viewBox]="'0 0 ' + width + ' ' + height" aria-hidden="true" focusable="false">
      @for (t of ticks(); track t.value) {
        <line class="gcsp-stacked-grid" [attr.x1]="left" [attr.x2]="width" [attr.y1]="t.y" [attr.y2]="t.y" />
        <text class="gcsp-stacked-tick" text-anchor="end" [attr.x]="left - 6" [attr.y]="t.y + 4">{{ t.value }}</text>
      }
      @for (bar of columns(); track bar.id) {
        @for (seg of bar.segments; track seg.key) { <rect [attr.x]="bar.x" [attr.y]="seg.y" [attr.width]="bar.width" [attr.height]="seg.height" rx="2" [style.fill]="seg.colour"><title>{{ bar.label }}: {{ seg.value }} {{ seg.label }}</title></rect> }
        @if (bar.showLabel) { <text class="gcsp-stacked-tick" [class.is-live]="bar.live" text-anchor="middle" [attr.x]="bar.centre" y="222">{{ bar.label }}</text> }
        @if (bar.marker) { <text class="gcsp-stacked-marker" text-anchor="middle" [attr.x]="bar.centre" y="238">{{ bar.marker }}</text> }
      }
    </svg>
    <div class="gcsp-vh"><table>
      <caption>{{ label() }}</caption>
      <thead><tr><th scope="col">Release</th>@for (s of series(); track s.key) { <th scope="col">{{ s.label }}</th> }</tr></thead>
      <tbody>@for (bar of bars(); track bar.id) { <tr><th scope="row">{{ bar.label }}</th>@for (v of bar.values; track $index) { <td>{{ v }}</td> }</tr> }</tbody>
    </table></div>
  </figure>`,
})
export class StackedBarsComponent {
  readonly label = input('');
  readonly series = input<readonly StackedBarSeries[]>([]);
  readonly bars = input<readonly StackedBar[]>([]);
  readonly id = `gcsp-stacked-${++sequence}`;
  readonly width = WIDTH; readonly height = HEIGHT; readonly left = LEFT;
  private readonly scale = computed(() => {
    const max = Math.max(0, ...this.bars().map(b => b.values.reduce((a, v) => a + v, 0)));
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => Math.ceil(max / s) <= 4) ?? 1000;
    const top = Math.max(1, Math.ceil(max / step)) * step;
    return { step, top, per: (BASE - TOP) / top };
  });
  readonly ticks = computed(() => { const { step, top, per } = this.scale(); return Array.from({ length: top / step + 1 }, (_, i) => ({ value: i * step, y: BASE - i * step * per })); });
  readonly columns = computed(() => {
    const bars = this.bars(); const series = this.series(); const { per } = this.scale();
    const band = (WIDTH - LEFT) / Math.max(1, bars.length); const width = Math.min(36, band * 0.56); const every = band < 44 ? 2 : 1;
    return bars.map((bar, i) => {
      const x = LEFT + band * i + (band - width) / 2; let bottom = BASE; let first = true;
      const segments = bar.values.flatMap((value, index) => {
        if (!(value > 0)) return [];
        const h = value * per; bottom -= h; const seg = { key: series[index]?.key ?? String(index), label: series[index]?.label ?? '', colour: series[index]?.colour ?? '',
          value, y: bottom, height: first ? h : Math.max(h - GAP, 0.5) }; first = false; return [seg];
      });
      return { id: bar.id, label: bar.label, live: !!bar.live, marker: bar.marker ?? '', x, width, centre: x + width / 2, segments, showLabel: i % every === (bars.length - 1) % every };
    });
  });
}
