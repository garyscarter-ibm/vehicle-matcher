import { Component, input, output } from '@angular/core';

export interface ChoicePill { readonly id: string; readonly label: string }

/** A short row of pill buttons where exactly one choice is pressed. */
@Component({
  selector: 'gcsp-choice-pills', host: { style: 'display: block; min-width: 0' }, styleUrl: './choice-pills.component.css',
  template: `<div class="gcsp-pills" role="group" [attr.aria-label]="label()">@for (option of options(); track option.id) {
    <button class="gcsp-pill" type="button" [attr.aria-pressed]="option.id === value()" (click)="choose(option.id)">{{ option.label }}</button> }</div>`,
})
export class ChoicePillsComponent {
  readonly label = input.required<string>();
  readonly options = input<readonly ChoicePill[]>([]);
  readonly value = input<string>('');
  readonly valueChange = output<string>();
  choose(id: string): void { if (id !== this.value()) this.valueChange.emit(id); }
}
