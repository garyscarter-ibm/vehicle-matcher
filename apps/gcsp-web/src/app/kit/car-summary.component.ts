import { Component, computed, input } from '@angular/core';
import type { MediaGalleryImage } from './media-gallery.component';
import { MediaWellComponent } from './media-well.component';

/** One car: image, name, points and status, in two sizes. The car order number belongs in the caller's details. */
@Component({
  selector: 'gcsp-car-summary',
  imports: [MediaWellComponent],
  host: { '[class.is-full]': "size() === 'full'" },
  styleUrl: './car-summary.component.css',
  template: `
    <ng-content select="[carSummaryMedia]"><gcsp-media-well [name]="name()" [line]="line()" [image]="image()" [placeholder]="placeholder()" /></ng-content>
    <div class="vm-card-body">
      @if (kicker()) { <p class="gcsp-note">{{ kicker() }}</p> }
      <div class="vm-card-head">
        @if (headingLevel() === 2) {
          <h2 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h2>
        } @else {
          <h3 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h3>
        }
      </div>
      @if (points() !== undefined || status()) {
        <div class="vm-card-terms">
          @if (points() !== undefined) {
            <p class="gcsp-points">
              @if (points() !== null) { <span class="gcsp-points-n">{{ number(points()!) }}</span><span class="gcsp-points-unit"> points a month</span> }
              @else { <span class="gcsp-points-unit">Monthly points not supplied</span> }
            </p>
            @if (points() !== null && allowance() != null) {
              @if (points()! > allowance()!) { <p class="gcsp-status is-over">{{ number(points()! - allowance()!) }} points over your allowance</p> }
              @else { <p class="gcsp-status is-ok">Within your allowance, {{ number(allowance()! - points()!) }} points left</p> }
            } @else { <p class="gcsp-note">Allowance not supplied</p> }
          }
          @if (status()) { <p class="gcsp-status">{{ status() }}</p> }
        </div>
      }
      <ng-content />
    </div>
  `,
})
export class CarSummaryComponent {
  readonly name = input.required<string>();
  readonly size = input<'compact' | 'full'>('compact');
  readonly image = input<MediaGalleryImage | null>(null);
  readonly line = input('');
  readonly placeholder = input('No image for this car yet');
  readonly kicker = input('');
  readonly level = input<2 | 3 | undefined>(undefined);
  readonly headingId = input('');
  readonly detailHeading = input(false);
  /** undefined: the screen shows no points; null: the points were not supplied. */
  readonly points = input<number | null | undefined>(undefined);
  readonly allowance = input<number | null | undefined>(undefined);
  readonly status = input('');
  readonly headingLevel = computed(() => this.level() ?? (this.size() === 'full' ? 2 : 3));
  readonly number = (value: number): string => value.toLocaleString('en-GB');
}
