import { Component, computed, input } from '@angular/core';
import type { MediaGalleryImage } from './media-gallery.component';
import { MediaWellComponent } from './media-well.component';

export interface PointsPhrase { readonly amount: string | null; readonly unit: string; readonly standing: string; readonly tone: 'ok' | 'over' | 'unknown' }
const grouped = (value: number): string => value.toLocaleString('en-GB');
/** The one points phrase: cost, then standing against the allowance. Every screen words it through here. */
export function pointsPhrase(points: number | null, allowance: number | null | undefined): PointsPhrase {
  const known = typeof allowance === 'number' && Number.isFinite(allowance);
  if (points === null || !Number.isFinite(points)) return { amount: null, unit: 'Monthly points not supplied', standing: known ? `${grouped(allowance as number)} points a month allowance` : 'Allowance not supplied', tone: 'unknown' };
  const amount = grouped(points); const unit = ' points a month';
  if (!known) return { amount, unit, standing: 'Allowance not supplied', tone: 'unknown' };
  return points > (allowance as number) ? { amount, unit, standing: `${grouped(points - (allowance as number))} points over your allowance`, tone: 'over' }
    : { amount, unit, standing: `Within your allowance, ${grouped((allowance as number) - points)} points left`, tone: 'ok' };
}
/** The phrase as one line, for strings built outside a template. */
export function pointsPhraseText(points: number | null, allowance: number | null | undefined): string {
  const phrase = pointsPhrase(points, allowance); return `${phrase.amount ?? ''}${phrase.unit} · ${phrase.standing}`;
}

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
        @switch (headingLevel()) {
          @case (2) { <h2 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [class.gcsp-vehicle-title]="titleSize() === 'title'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h2> }
          @case (4) { <h4 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [class.gcsp-vehicle-title]="titleSize() === 'title'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h4> }
          @case (5) { <h5 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [class.gcsp-vehicle-title]="titleSize() === 'title'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h5> }
          @case (6) { <h6 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [class.gcsp-vehicle-title]="titleSize() === 'title'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h6> }
          @default { <h3 [class.gcsp-h2]="size() === 'full'" [class.vm-card-name]="size() !== 'full'" [class.gcsp-vehicle-title]="titleSize() === 'title'" [attr.id]="headingId() || null" [attr.tabindex]="detailHeading() ? -1 : null" [attr.data-detail-heading]="detailHeading() ? '' : null">{{ name() }}</h3> }
        }
      </div>
      @if (points() !== undefined || status()) {
        <div class="vm-card-terms">
          @if (phrase(); as p) {
            <p class="gcsp-points">
              @if (p.amount !== null) { <span class="gcsp-points-n">{{ p.amount }}</span><span class="gcsp-points-unit">{{ p.unit }}</span> }
              @else { <span class="gcsp-points-unit">{{ p.unit }}</span> }
            </p>
            @if (p.tone === 'unknown') { <p class="gcsp-note">{{ p.standing }}</p> }
            @else { <p class="gcsp-status" [class.is-ok]="p.tone === 'ok'" [class.is-over]="p.tone === 'over'">{{ p.standing }}</p> }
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
  readonly level = input<2 | 3 | 4 | 5 | 6 | undefined>(undefined);
  readonly headingId = input('');
  readonly detailHeading = input(false);
  /** `title` sets the name at page-title size, for the account's current car. */
  readonly titleSize = input<'heading' | 'title'>('heading');
  /** undefined: the screen shows no points; null: the points were not supplied. */
  readonly points = input<number | null | undefined>(undefined);
  readonly allowance = input<number | null | undefined>(undefined);
  readonly status = input('');
  readonly headingLevel = computed(() => this.level() ?? (this.size() === 'full' ? 2 : 3));
  readonly phrase = computed(() => this.points() === undefined ? null : pointsPhrase(this.points() ?? null, this.allowance()));
}
