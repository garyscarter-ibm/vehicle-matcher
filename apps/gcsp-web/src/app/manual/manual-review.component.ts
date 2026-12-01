import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, output, signal, untracked } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { ErrorSummaryComponent, FieldError } from '../kit/error-summary.component';
import { FactListComponent, FactRow } from '../kit/fact-list.component';
import { CarSummaryComponent } from '../kit/car-summary.component';
import { orderIdentityRows } from '../kit/order-identity';
import { LabelledFieldComponent } from '../kit/labelled-field.component';
import { MediaGalleryComponent, MediaGalleryImage } from '../kit/media-gallery.component';
import { ScreenIntroComponent } from '../kit/screen-intro.component';
import { manualContextRows, manualCountdown, ManualReadbackSource } from './manual.readback';
import { completeManualDetails, manualObject } from './manual.projection';
import type { ManualEditableDetails, ManualHandoff, ManualProjection, ManualQuote, ManualRecord } from './manual.types';

const text = (v: unknown): string | null => typeof v === 'string' && !!v.trim() ? v : null;
function shown(v: unknown): string | number | boolean | null {
  if (v == null || v === '' || manualObject(v) && v['status'] === 'unknown') return null;
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (Array.isArray(v)) return v.map(shown).filter((part) => part !== null).join(', ') || null;
  if (manualObject(v) && 'value' in v) {
    const value = shown(v['value']); const unit = text(v['unit']);
    return value === null ? null : unit && unit !== 'insurance-group' ? `${value} ${unit}` : value;
  }
  return null;
}
/** Display the server-pinned snapshot only. Gallery facts cannot replace an acquired quote. */
export function manualVehicle(quote: ManualQuote | null, handoff: ManualHandoff | null = null) {
  // Java ManualSelection pins the stock snapshot as quote.facts = { facts: snapshot } (FUCQ-520).
  const pinned = quote?.facts; const inner: unknown = pinned?.['facts'];
  const unwrapped = manualObject(inner) && Object.keys(pinned ?? {}).length === 1 ? inner : pinned;
  const snapshot: ManualRecord = unwrapped ?? handoff?.snapshot ?? {};
  const display = manualObject(snapshot['display']) ? snapshot['display'] : {};
  const facts = manualObject(snapshot['facts']) ? snapshot['facts'] : snapshot;
  const terms = quote?.terms ?? handoff?.terms ?? {};
  const name = text(display['name']) ?? 'Car name not supplied';
  const images: MediaGalleryImage[] = Array.isArray(display['images']) ? display['images'].filter(manualObject)
    .filter((image) => text(image['src'])).map((image) => ({ src: image['src'] as string,
      alt: text(image['alt']) ?? name, ...(text(image['caption']) ? { caption: image['caption'] as string } : {}) })) : [];
  if (!images.length && text(display['photo'])) images.push({ src: display['photo'] as string, alt: name });
  const rows: FactRow[] = [
    { label: 'Model', value: shown(facts['model'] ?? facts['marketingModelRange'] ?? facts['modelRange']) },
    { label: 'Body style', value: shown(facts['body'] ?? facts['bodyType']) },
    { label: 'Engine', value: shown(facts['engine']) }, { label: 'Exterior', value: shown(facts['exterior'] ?? facts['colour']) },
    { label: 'Interior', value: shown(facts['interior'] ?? facts['upholsteryCode']) },
    { label: 'Transmission', value: shown(facts['transmission']) }, { label: 'Insurance group', value: shown(facts['insuranceGroup']) },
  ];
  const allowance = manualObject(terms['allowanceInputs']) ? terms['allowanceInputs'] : {};
  const contribution = terms['contribution'];
  const contributionUnknown = manualObject(contribution) && contribution['status'] === 'unknown';
  const noContribution = terms['kind'] === 'employee-scheme' && (contribution === null
    || manualObject(contribution) && contribution['amount'] === 0);
  const count = (record: unknown): number | null => manualObject(record) && record['unit'] === 'points' && typeof record['value'] === 'number' && Number.isFinite(record['value']) ? record['value'] : null;
  const termRows: FactRow[] = [{ label: 'Contribution', value: contributionUnknown ? null : noContribution ? 'None' : manualObject(contribution) && typeof contribution['amount'] === 'number'
    && text(contribution['currency']) ? `${contribution['amount']} ${contribution['currency']}${text(contribution['period']) ? ` / ${contribution['period']}` : ''}` : null }];
  const orderNumber = quote ? shown(facts['orderNumber']) : handoff?.orderNumber;
  return { name, images, rows, termRows, points: count(terms['points']), allowance: count(allowance['allowance']), orderNumber: orderNumber ? String(orderNumber) : null };
}
/** The car's detail rows: order number first, then the contribution. The review's own order number wins. */
export function manualCarFacts(vehicle: ReturnType<typeof manualVehicle>, reviewOrderNumber: string | null | undefined): readonly FactRow[] {
  return [...orderIdentityRows(null, reviewOrderNumber || vehicle.orderNumber), ...vehicle.termRows];
}

const detailControls: Readonly<Record<string, string>> = {
  'contact.phone': 'manual-contact-phone', 'contact.email': 'manual-contact-email',
  expectedReturnMileage: 'manual-return-mileage', specialRequirements: 'manual-special-requirements',
};

@Component({
  selector: 'gcsp-manual-review-details',
  imports: [ButtonDirective, ErrorSummaryComponent, FactListComponent, LabelledFieldComponent],
  template: `
    <section class="manual-details manual-row gcsp-summary-section" data-card="details" aria-labelledby="manual-details-title">
      <h2 id="manual-details-title">Your details</h2>
      @if (projection().reviewDetails; as snapshot) {
        @if (showContext()) { <gcsp-fact-list [rows]="contextRows()" /> }
        @if (!onSummary()) { <p id="manual-details-status" role="status">{{ snapshot.frozen ? 'These review details are frozen.' : detailsDirty() ? 'You have unsaved changes. Save your details before placing your order.' : snapshot.reviewDetailsVersion > 0 ? 'Your saved review details are shown below.' : incomplete() ? 'Complete and save your review details before placing your order.' : 'Your details from setup are shown below. Continue saves them for this review.' }}</p> }
        <gcsp-fact-list [rows]="savedRows()" presentation="source" className="gcsp-record-facts" />
        @if (!snapshot.frozen) {
          <div class="manual-details-change">
            <button gcspButton variant="ghost" type="button" aria-label="Change your details" [attr.aria-expanded]="open()"
              [disabled]="!editable() || forced()" (click)="toggle()">Change</button>
            @if (onSummary()) { <p class="gcsp-field-hint">Keeps your reservation. You tick the declarations again.</p> }
          </div>
        }
        @if (open() && detailsDraft(); as draft) {
          @if (!snapshot.frozen) {
          <form id="manual-details-form" tabindex="-1" (submit)="save($event)" aria-describedby="manual-details-status">
            <gcsp-error-summary [errors]="errors()" />
            <fieldset [disabled]="!editable()">
              <legend>Your contact details</legend>
              <gcsp-labelled-field controlId="manual-contact-phone" label="Contact telephone (required)" [error]="fieldError('contact.phone')">
                <input id="manual-contact-phone" name="phone" type="tel" autocomplete="tel" required [value]="draft.contact.phone"
                  [attr.aria-invalid]="fieldError('contact.phone') ? 'true' : null" [attr.aria-describedby]="describedBy('contact.phone')" (input)="changeText('phone', $event)" />
              </gcsp-labelled-field>
              <gcsp-labelled-field controlId="manual-contact-email" label="Contact email (required)" [error]="fieldError('contact.email')">
                <input id="manual-contact-email" name="email" type="email" autocomplete="email" required [value]="draft.contact.email"
                  [attr.aria-invalid]="fieldError('contact.email') ? 'true' : null" [attr.aria-describedby]="describedBy('contact.email')" (input)="changeText('email', $event)" />
              </gcsp-labelled-field>
              @if (snapshot.mode === 'replacement') {
                <gcsp-labelled-field controlId="manual-return-mileage" label="Expected return mileage (required)" [hint]="mileageHint()" [error]="fieldError('expectedReturnMileage')">
                  <input id="manual-return-mileage" name="expectedReturnMileage" type="number" inputmode="numeric" min="0" step="1" required
                    [max]="snapshot.constraints.maximumReturnMileage" [value]="draft.expectedReturnMileage ?? ''"
                    [attr.aria-invalid]="fieldError('expectedReturnMileage') ? 'true' : null" [attr.aria-describedby]="describedBy('expectedReturnMileage', true)" (input)="changeMileage($event)" />
                </gcsp-labelled-field>
              }
              <gcsp-labelled-field controlId="manual-special-requirements" label="Special requirements (optional)" [hint]="requirementsHint()" [error]="fieldError('specialRequirements')">
                <textarea id="manual-special-requirements" name="specialRequirements" rows="3" [maxLength]="snapshot.constraints.maximumSpecialRequirements" [value]="draft.specialRequirements"
                  [attr.aria-invalid]="fieldError('specialRequirements') ? 'true' : null" [attr.aria-describedby]="describedBy('specialRequirements', true)" (input)="changeText('specialRequirements', $event)"></textarea>
              </gcsp-labelled-field>
            </fieldset>
            @if (!snapshot.frozen) { <button gcspButton type="submit" [disabled]="!editable() || !canSaveDetails()">Save review details</button> }
            <button gcspButton variant="ghost" type="button" [disabled]="!canDiscard()" (click)="discard.emit()">Discard local edits</button>
          </form>
          }
        }
      } @else {
        @if (!onSummary()) { <p id="manual-details-status" role="status">Your contact and collection details are unavailable. Check the current claim to try again.</p> }
      }
    </section>
  `,
  styleUrl: './manual-review.component.css',
})
export class ManualReviewDetailsComponent {
  readonly projection = input.required<ManualProjection>();
  readonly detailsDraft = input<ManualEditableDetails | null>(null);
  readonly showContext = input(true); readonly onSummary = input(false);
  readonly detailsDirty = input(false); readonly canSaveDetails = input(false);
  readonly readback = input<ManualReadbackSource | null>(null); readonly canDiscard = input(false);
  readonly discard = output<void>(); readonly changeOpened = output<void>();
  readonly busy = input(false); readonly resumeRequired = input(false);
  readonly detailsChange = output<ManualEditableDetails>(); readonly saveDetails = output<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private lastErrorKey = ''; private lastVersion: number | undefined;
  private readonly changing = signal(false);
  readonly editable = computed(() => !this.busy() && !this.resumeRequired() && this.projection().reviewDetails?.editable === true && !this.projection().order);
  readonly errors = computed<readonly FieldError[]>(() => {
    const errors = new Map<string, string[]>();
    for (const error of this.projection().failure?.reasons ?? []) {
      const controlId = (error.field === 'expectedReturnMileage' && this.projection().reviewDetails?.mode !== 'replacement'
        ? null : detailControls[error.field]) ?? 'manual-details-form';
      errors.set(controlId, [...(errors.get(controlId) ?? []), error.reason]);
    }
    return Array.from(errors, ([controlId, messages]) => ({ controlId, message: messages.join(' ') }));
  });
  readonly incomplete = computed(() => {
    const d = this.projection().reviewDetails; const draft = this.detailsDraft();
    return !!d && !!draft && d.reviewDetailsVersion === 0 && !completeManualDetails(draft, d.mode, d.constraints);
  });
  readonly forced = computed(() => this.detailsDirty() || this.errors().length > 0 || this.incomplete());
  readonly open = computed(() => !this.projection().reviewDetails?.frozen && (this.changing() || this.forced()));
  readonly mileageHint = computed(() => `From 0 to ${this.projection().reviewDetails?.constraints.maximumReturnMileage} miles.`);
  readonly requirementsHint = computed(() => `Maximum ${this.projection().reviewDetails?.constraints.maximumSpecialRequirements} characters. Requests do not change released stock.`);
  readonly contextRows = computed(() => manualContextRows(this.projection(), this.readback()));
  readonly savedRows = computed<readonly FactRow[]>(() => {
    const snapshot = this.projection().reviewDetails; if (!snapshot) return [];
    return [
      { label: 'Contact telephone', value: snapshot.details.contact.phone ?? null },
      { label: 'Contact email', value: snapshot.details.contact.email ?? null },
      ...(snapshot.mode === 'replacement' ? [{ label: 'Expected return mileage', value: snapshot.details.expectedReturnMileage == null ? null : `${snapshot.details.expectedReturnMileage} mi` }] : []),
      { label: 'Special requirements', value: snapshot.details.specialRequirements === '' ? 'None' : snapshot.details.specialRequirements ?? null }];
  });
  constructor() {
    effect(() => {
      const errors = this.errors(); const key = JSON.stringify(errors);
      if (errors.length && key !== this.lastErrorKey) afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.gcsp-error-summary')?.focus(), { injector: this.injector });
      this.lastErrorKey = key;
    });
    effect(() => {
      const version = this.projection().reviewDetails?.reviewDetailsVersion;
      untracked(() => {
        if (this.lastVersion !== undefined && version !== this.lastVersion && this.changing()) {
          this.changing.set(false); afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.manual-details-change button')?.focus(), { injector: this.injector });
        }
        this.lastVersion = version;
      });
    });
  }
  toggle(): void {
    const next = !this.changing(); this.changing.set(next);
    if (next && this.onSummary()) this.changeOpened.emit();
    if (next) afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#manual-contact-phone')?.focus(), { injector: this.injector });
  }
  fieldError(field: string): string { return (this.projection().failure?.reasons ?? []).filter((error) => error.field === field).map((error) => error.reason).join(' '); }
  describedBy(field: string, hint = false): string | null {
    const id = detailControls[field]; const ids = [hint ? `${id}-hint` : '', this.fieldError(field) ? `${id}-error` : ''].filter(Boolean);
    return ids.join(' ') || null;
  }
  changeText(field: 'phone' | 'email' | 'specialRequirements', event: Event): void {
    const draft = this.detailsDraft(); if (!draft || !this.editable()) return;
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.detailsChange.emit(field === 'specialRequirements' ? { ...draft, specialRequirements: value } : { ...draft, contact: { ...draft.contact, [field]: value } });
  }
  changeMileage(event: Event): void {
    const draft = this.detailsDraft(); if (!draft || !this.editable() || this.projection().reviewDetails?.mode !== 'replacement') return;
    const control = event.target as HTMLInputElement;
    this.detailsChange.emit({ ...draft, expectedReturnMileage: control.value === '' || !Number.isFinite(control.valueAsNumber) ? null : control.valueAsNumber });
  }
  save(event: Event): void {
    event.preventDefault();
    if (this.editable() && this.canSaveDetails() && (event.target as HTMLFormElement).reportValidity()) this.saveDetails.emit();
  }
}

@Component({
  selector: 'gcsp-manual-review',
  imports: [ButtonDirective, CarSummaryComponent, FactListComponent, MediaGalleryComponent, ScreenIntroComponent, ManualReviewDetailsComponent],
  templateUrl: './manual-review.component.html', styleUrl: './manual-review.component.css',
})
export class ManualReviewComponent {
  readonly projection = input.required<ManualProjection>();
  readonly selection = input<ManualHandoff | null>(null);
  readonly busy = input(false);
  readonly detailsDraft = input<ManualEditableDetails | null>(null);
  readonly detailsDirty = input(false); readonly canSaveDetails = input(false);
  readonly readback = input<ManualReadbackSource | null>(null); readonly canDiscard = input(false);
  readonly discard = output<void>();
  readonly detailsChange = output<ManualEditableDetails>(); readonly saveDetails = output<void>();
  readonly continue = output<void>(); readonly resume = output<void>();
  readonly edit = output<void>(); readonly browse = output<void>(); readonly check = output<void>();
  readonly back = output<void>(); readonly cancel = output<void>(); readonly announcement = input('');
  readonly countdown = computed(() => manualCountdown(this.projection()));
  readonly contextRows = computed(() => manualContextRows(this.projection(), this.readback()));
  readonly vehicle = computed(() => manualVehicle(this.projection().claim?.quote ?? null, this.projection().claim ? null : this.selection()));
  readonly carFacts = computed(() => manualCarFacts(this.vehicle(), this.projection().reviewDetails?.orderNumber));
  readonly quoted = computed(() => !!this.projection().claim);
  readonly hasVehicle = computed(() => this.quoted() || !!this.selection());
}
