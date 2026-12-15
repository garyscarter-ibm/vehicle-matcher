import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Everything Greg had before the simplified pages, one click away. */
@Component({
  selector: 'gcsp-greg-more', imports: [RouterLink],
  template: `<ul class="greg-links">@for (link of links; track link.label) {
    <li><a [routerLink]="link.path" [fragment]="link.fragment">{{ link.label }}</a><span class="gcsp-note">{{ link.note }}</span></li> }</ul>`,
  styles: `:host { display: block; min-width: 0; }
    .greg-links { display: grid; gap: var(--gcsp-space-3); max-width: 640px; margin: 0; padding: 0; list-style: none; }
    .greg-links li { display: grid; gap: var(--gcsp-space-half); padding-bottom: var(--gcsp-space-3); border-bottom: 1px solid var(--gcsp-divider); }`,
})
export class GregMoreComponent {
  readonly links: readonly { readonly label: string; readonly note: string; readonly path: string; readonly fragment?: string }[] = [
    { label: 'Next order planning detail', note: 'Limits, preview and the request to Production.', path: '/greg/plan' },
    { label: 'Demand and supply', note: 'Saved demand set against released stock.', path: '/greg' },
    { label: 'Policy', note: 'Points and weights behind offers.', path: '/greg', fragment: 'policy' },
    { label: 'Order requests', note: 'Requests sent to Production and their outcome.', path: '/greg/plan', fragment: 'gcsp-order-requests' },
    { label: 'Route comparison', note: 'Compare ordering routes side by side.', path: '/comparison' },
    { label: 'Renewal cases', note: 'Employees who need help with a renewal.', path: '/greg/cases' },
  ];
}
