import { Component, DestroyRef, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '../kit/button.directive';
import { DataTableColumn, DataTableComponent, DataTableRow } from '../kit/data-table.component';
import { GregHistoryStatusComponent } from './greg-history-status.component';
import { GregHistoryStore } from './greg-history.store';
import { poundsShort, shortDay } from './greg-overview.model';

@Component({
  selector: 'gcsp-greg-next-order',
  imports: [RouterLink, ButtonDirective, DataTableComponent, GregHistoryStatusComponent],
  templateUrl: './greg-next-order.component.html', styleUrl: './greg-next-order.component.css',
})
export class GregNextOrderComponent {
  readonly store = inject(GregHistoryStore);
  readonly next = computed(() => this.store.history()?.nextOrder ?? null);
  readonly spend = computed(() => poundsShort(this.next()?.spendGbp ?? 0));
  readonly lastOrder = computed(() => {
    const last = this.next()?.lastOrder; if (!last) return '';
    return `${last.label}: ${last.cars} cars, confirmed by Production on ${shortDay(last.confirmedOn)}. ${last.placed} are already placed with employees.`;
  });
  readonly columns: readonly DataTableColumn[] = [{ key: 'model', label: 'Model' }, { key: 'cars', label: 'Cars', numeric: true }];
  readonly rows = computed<readonly DataTableRow[]>(() => (this.next()?.mix ?? []).map((m, i) => ({ id: `mix-${i}`, label: m.label, cells: { model: m.label, cars: m.cars } })));
  readonly fuel = computed(() => new Map((this.next()?.mix ?? []).map(m => [m.label, m.fuel])));
  constructor() { const detach = this.store.attach(); inject(DestroyRef).onDestroy(detach); }
}
