import { ChangeDetectorRef, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { GregNavigationComponent } from '../kit/greg-navigation.component';
import { ButtonDirective } from '../kit/button.directive';
import { DataTableComponent, DataTableColumn, DataTableRow } from '../kit/data-table.component';
import { ErrorSummaryComponent } from '../kit/error-summary.component';
import { FactListComponent } from '../kit/fact-list.component';
import { LabelledFieldComponent } from '../kit/labelled-field.component';
import { ScreenIntroComponent } from '../kit/screen-intro.component';
import { StatusScreenComponent } from '../kit/status-screen.component';
import { gregTime } from '../kit/friendly-time';
import { carOptionNames, caseGateLabel, caseNotice, caseTime, isTerminal, preferenceLabel, preferenceText, sortCases } from './case.projection';
import { CaseQueueStore, QueueDraft } from './case-queue.store';
import type { CaseStatus } from './case.types';

let serial = 0;
@Component({
  selector: 'gcsp-case-queue',
  imports: [GregNavigationComponent, ButtonDirective, DataTableComponent, ErrorSummaryComponent, FactListComponent, LabelledFieldComponent, ScreenIntroComponent, StatusScreenComponent],
  providers: [CaseQueueStore], templateUrl: './case-queue.component.html', styleUrl: './case-queue.component.css',
})
export class CaseQueueComponent implements OnDestroy {
  readonly store = inject(CaseQueueStore);
  readonly view = this.store.view;
  readonly id = `gcsp-cases-${++serial}`;
  readonly notice = caseNotice;
  readonly time = (value: string) => caseTime(value, 'scheme-team');
  readonly preferenceLabel = preferenceLabel;
  readonly preferenceText = preferenceText;
  private readonly allColumns: readonly DataTableColumn[] = [
    { key: 'employee', label: 'Employee' }, { key: 'deadline', label: 'Renewal deadline (calendar date)' },
    { key: 'trigger', label: 'Opened from' }, { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status' },
    { key: 'owner', label: 'Owner' }, { key: 'due', label: 'Due' },
  ];
  private readonly liftable = ['trigger', 'reason', 'status', 'owner', 'due'];
  readonly order = signal<'deadline' | 'status'>('deadline');
  readonly rows = computed<readonly DataTableRow[]>(() => {
    const displayed = this.view().rows;
    const byId = new Map(displayed.map(row => [row.caseId, row]));
    return sortCases(displayed.map(row => row.source), this.order()).map(source => byId.get(source.caseId)!).map(row => ({ id: row.caseId, label: row.employee || row.reference,
    cells: { employee: `${row.employee} · ${row.reference}`, deadline: row.source.renewalDeadline || 'Needs confirmation',
      trigger: row.facts.find(f => f.label === 'Opened from')?.value || 'Not supplied', reason: row.source.reason,
      status: row.status, owner: row.owner, due: isTerminal(row.source.status) ? '' : gregTime(row.source.dueAt) } }));
  });
  readonly constant = computed(() => {
    const rows = this.rows();
    if (rows.length < 2) return [];
    return this.allColumns.filter(c => this.liftable.includes(c.key) && rows[0].cells[c.key] && rows.every(r => r.cells[c.key] === rows[0].cells[c.key]))
      .map(c => ({ label: c.label, value: rows[0].cells[c.key] as string }));
  });
  readonly columns = computed(() => { const lifted = new Set(this.constant().map(f => f.label)); return this.allColumns.filter(c => !lifted.has(c.label)); });
  readonly rowName = (row: DataTableRow): string => `Open case for ${row.label}`;
  readonly errors = computed(() => Object.entries(this.view().errors).map(([field, message]) => ({ controlId: this.control(field), message })));
  readonly terminal = computed(() => isTerminal(this.view().draft.status as CaseStatus));
  readonly textFields = computed(() => [{ key: 'reason' as const, label: 'Reason for this update' },
    ...(this.terminal() ? [] : [{ key: 'nextAction' as const, label: 'Next action' }])]);
  readonly needsConfirmation = computed(() => {
    const cars = this.view().options?.options.alternativeCars.needsConfirmation || [];
    return carOptionNames(cars).map((name, i) => `${name}: ${cars[i].unknowns?.map(caseGateLabel).join(', ') || 'suitability needs confirmation'}`);
  });
  readonly reviewFacts = computed(() => {
    const input = this.view().review?.input;
    if (!input) return [];
    const remedy = input.remedy;
    return [{ label: 'Case reference', value: this.view().detail?.reference || input.caseId },
      { label: 'Employee', value: this.view().detail?.employee || 'See selected case' },
      { label: 'Status', value: this.store.statusLabel(input.status) }, { label: 'Reason', value: input.reason },
      ...(input.nextAction === undefined || input.dueAt === undefined ? []
        : [{ label: 'Next action', value: input.nextAction }, { label: 'Due (UTC)', value: this.time(input.dueAt) }]),
      { label: 'Remedy', value: remedy?.type === 'manual-decision' ? `Manual decision: ${remedy.decision}`
        : remedy?.type === 'contract-extension' ? `Contract extension until ${remedy.until}`
        : remedy?.type === 'later-release' ? `Later release: ${this.time(remedy.releaseAt)}; source: ${remedy.source}`
        : remedy?.type === 'alternative-car' ? `${this.store.choices().find(c => typeof c.remedy === 'object' && c.remedy.type === 'alternative-car' && c.remedy.orderUuid === remedy.orderUuid)?.label || 'Alternative car'}; exact reference: ${remedy.orderUuid}`
        : remedy?.type === 'preference-relaxation' ? `${preferenceLabel(remedy.path)}: ${preferenceText(remedy.value)}. Employee confirmation is required through their brief.`
        : 'Keep the current recorded remedy' }];
  });
  private readonly table = viewChild(DataTableComponent);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly detector = inject(ChangeDetectorRef);
  private destroyed = false;
  sort(event: Event): void { this.order.set((event.target as HTMLSelectElement).value === 'status' ? 'status' : 'deadline'); }
  control(field: string): string { return `${this.id}-${field}`; }
  described(field: keyof QueueDraft): string | null { return this.view().errors[field] ? `${this.control(field)}-error` : null; }
  edit(field: keyof QueueDraft, event: Event): void { this.store.edit(field, (event.target as HTMLInputElement).value); }
  async open(caseId: string): Promise<void> {
    const result = this.store.open(caseId); this.focus('[data-case-status]');
    if (await result) this.focus(this.view().detail ? '[data-case-heading]' : '[data-case-status]');
  }
  close(): void {
    const selected = this.view().selected; this.store.close(); this.detector.detectChanges();
    if (selected && !this.view().selected && !this.table()?.focusRow(selected)) this.focus('[data-case-status]');
  }
  review(event: Event): void {
    event.preventDefault(); this.store.review();
    this.focus(this.view().review ? '[data-case-review]' : 'gcsp-error-summary section');
  }
  cancelReview(): void { this.store.cancelReview(); this.focus('[data-case-editor] select'); }
  async perform(action: 'refresh' | 'refreshOptions' | 'confirm' | 'retry'): Promise<void> {
    const result = this.store[action](); this.focus('[data-case-status]');
    if (await result) this.focus('[data-case-status]');
  }
  ngOnDestroy(): void { this.destroyed = true; this.store.dispose(); }
  private focus(selector: string): void {
    if (this.destroyed) return;
    this.detector.detectChanges(); this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus();
  }
}
