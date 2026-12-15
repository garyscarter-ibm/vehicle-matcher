import { RangeSliderComponent } from '../kit/range-slider.component';
import { ChoicePillsComponent } from '../kit/choice-pills.component';
import { CountBarsComponent } from '../kit/count-bars.component';
import { PairedBarsComponent } from '../kit/paired-bars.component';
import { StackedBarsComponent } from '../kit/stacked-bars.component';
import { ReleaseGridComponent } from '../kit/release-grid.component';
import { MailDetailComponent } from '../kit/mail-detail.component';
import { friendlyTime } from '../kit/friendly-time';
import { BriefPreviewCardComponent, BriefPreviewCardView } from '../kit/brief-preview-card.component';
import { CarSummaryComponent } from '../kit/car-summary.component';
import { MediaWellComponent } from '../kit/media-well.component';
import { Component, signal } from '@angular/core';
import { PreferenceModeComponent } from '../kit/preference-mode.component';
import { UnderstandingMeterComponent } from '../kit/understanding-meter.component';
import { PreferenceCategoryComponent } from '../kit/preference-category.component';
import { StarRatingComponent } from '../kit/star-rating.component';
import { GregNavigationComponent } from '../kit/greg-navigation.component';
import { ButtonDirective } from '../kit/button.directive';
import { ScreenIntroComponent } from '../kit/screen-intro.component';
import { StatusScreenComponent } from '../kit/status-screen.component';
import { LoadingSkeletonComponent } from '../kit/loading-skeleton.component';
import { LabelledFieldComponent } from '../kit/labelled-field.component';
import { ErrorSummaryComponent } from '../kit/error-summary.component';
import { BuddyControlsComponent } from '../preferences/buddy-controls.component';
import { DataTableComponent, DataTableColumn, DataTableRow, DataTableRowAction } from '../kit/data-table.component';
import { BuddyStatusComponent } from '../kit/buddy-status.component';
import { BuddyTileComponent } from '../kit/buddy-tile.component';
import { ActivityTimelineComponent } from '../kit/activity-timeline.component';
import { ActivityOfferComponent } from '../kit/activity-offer.component';
import { ActivityOffer, ActivityProjection, ActivityResult } from '../activity/activity.types';
import { VehicleCardComponent } from '../kit/vehicle-card.component';
import { FactListComponent } from '../kit/fact-list.component';
import { StageListComponent } from '../kit/stage-list.component';
import { StageTrackerComponent } from '../kit/stage-tracker.component';
import { orderIdentityRows } from '../kit/order-identity';
import { FinishLabelComponent } from '../kit/finish-label.component';
import { DecisionHighlightsComponent } from '../kit/decision-highlights.component';
import { VehicleDecisionComponent } from '../kit/vehicle-decision.component';
import { TabsComponent } from '../kit/tabs.component';
import { SideDrawerComponent } from '../kit/side-drawer.component';
import { VehicleDetailsComponent } from '../kit/vehicle-details.component';
import { MediaGalleryComponent, MediaGalleryImage } from '../kit/media-gallery.component';
import { CheckboxFieldComponent } from '../kit/checkbox-field.component';
import { OptionListComponent } from '../kit/option-list.component';
import { MailStatusChipComponent } from '../kit/mail-status-chip.component';
import { NotificationBellComponent } from '../kit/notification-bell.component';
import { NotificationModel } from '../kit/notification-bell.types';
import { TaskGroup, TaskListComponent } from '../kit/task-list.component';
import { SlotPickerComponent, SlotPickerSlot } from '../kit/slot-picker.component';
import { formatActivityTime } from '../activity/activity.copy';
const buddyPreview = (patch: Partial<ActivityProjection> = {}): ActivityProjection => ({ runId: 'gallery', employeeId: 'gallery', asOf: '2026-11-22T10:00:00Z', clockVersion: 'gallery', briefVersion: 4,
  permission: { searchConsent: true, holdConsent: true, paused: false, permissionVersion: 1, canSearch: true, canHold: true }, state: 'searching', sourceStatus: 'ok', lastSuccessfulCheck: null,
  searchEvidence: { status: 'recorded', checks: 1 }, currentOffer: null, offers: [], stateChanges: [], stateChangesEvidence: { status: 'recorded', rejectedReceipts: 0 }, ...patch });
const galleryOffer: ActivityOffer = { offerRef: { offerId: 'gallery-held' }, state: 'active', displayState: 'active', version: 1, briefVersion: 4, createdAt: '2026-11-22T09:00:00Z', expiresAt: '2026-11-23T12:00:00Z' };
const readyBuddy = (value: ActivityProjection): ActivityResult<ActivityProjection> => ({ status: 'ok', value });
@Component({ selector: 'gcsp-gallery', imports: [RangeSliderComponent, ChoicePillsComponent, PairedBarsComponent, StackedBarsComponent, CountBarsComponent, ReleaseGridComponent, MailDetailComponent, BriefPreviewCardComponent, NotificationBellComponent, MailStatusChipComponent, GregNavigationComponent, MediaWellComponent, CarSummaryComponent, PreferenceCategoryComponent, PreferenceModeComponent, UnderstandingMeterComponent, StarRatingComponent, ButtonDirective, ScreenIntroComponent, StatusScreenComponent, LoadingSkeletonComponent, LabelledFieldComponent, ErrorSummaryComponent, BuddyControlsComponent, DataTableComponent, VehicleCardComponent, FactListComponent, StageListComponent, StageTrackerComponent, FinishLabelComponent, DecisionHighlightsComponent, VehicleDecisionComponent, TabsComponent, SideDrawerComponent, VehicleDetailsComponent, MediaGalleryComponent, CheckboxFieldComponent, OptionListComponent, TaskListComponent, SlotPickerComponent, BuddyStatusComponent, BuddyTileComponent, ActivityTimelineComponent, ActivityOfferComponent], styleUrl: './gallery.component.css', template: `
  <gcsp-screen-intro title="Angular components" lede="Shared portal components and states." />
  <section class="gcsp-panel"><h2>GCSP notification bell</h2><div class="notification-gallery">
    @for (example of bells; track example.label) { <div class="notification-example" [class.has-panel]="example.open"><h3>{{ example.label }}</h3>
      <div gcspNotificationBell [model]="example.model" [previewOpen]="example.open" [pinned]="true" [noteMs]="2147483647"></div>
    </div> }
  </div></section>
  <section class="gcsp-panel"><h2>Actions and fields</h2><div class="gcsp-actions"><button gcspButton type="button">Continue</button><button gcspButton variant="ghost" type="button">Back</button><button gcspButton type="button" disabled>Unavailable</button></div>
  <gcsp-error-summary [errors]="[{ controlId: 'gallery-email', message: 'Enter an email address.' }]" />
  <gcsp-labelled-field controlId="gallery-email" label="Email address" hint="Your notification address." error="Enter an email address."><input id="gallery-email" type="email" aria-describedby="gallery-email-hint gallery-email-error" aria-invalid="true" /></gcsp-labelled-field></section>
  <section class="gcsp-panel"><h2>Source checkboxes and switches</h2>
    <div gcspCheckboxField controlId="gallery-driver-confirmed" label="The nominated driver and licence details are correct." [checked]="declarationChecked()" (checkedChange)="declarationChecked.set($event)"></div>
    <div gcspCheckboxField controlId="gallery-importance" label="This is really important" [switch]="true" [checked]="importantChecked()" (checkedChange)="importantChecked.set($event)"></div>
    <div gcspCheckboxField controlId="gallery-disabled-declaration" label="Declaration unavailable" [disabled]="true" describedBy="gallery-declaration-disabled-reason"></div>
    <p class="gcsp-note" id="gallery-declaration-disabled-reason">This example is disabled until the record is supplied.</p>
    <p role="status">Example choices only. No changes have been saved.</p>
  </section>
  <section class="gcsp-panel"><h2>Source single range slider</h2>
    <div class="gcsp-plan-slider"><gcsp-range-slider [question]="planLimitQuestion" [value]="planLimit()" ariaLabel="3 Series 320i maximum slider" (valueChange)="planLimit.set($event)" /></div>
    <button gcspButton variant="ghost" type="button" (click)="planLimit.set(null)">Project unknown limit</button>
    <button gcspButton variant="ghost" type="button" (click)="planLimit.set(0)">Project confirmed zero</button>
    <div class="gcsp-plan-slider"><gcsp-range-slider [question]="planLimitQuestion" [value]="4" [disabled]="true" ariaLabel="Unavailable maximum slider" /></div>
  </section>
  <section class="gcsp-panel"><h2>Source radio rows</h2>
    <gcsp-option-list groupId="gallery-decline-reason" label="Example reason for declining" variant="rows" [required]="true" [invalid]="!selectedReason()" [options]="exampleReasons" [value]="selectedReason()" (valueChange)="selectedReason.set($event)" />
    <p role="status">Example choice only. Nothing has been submitted.</p>
    <gcsp-option-list groupId="gallery-decline-reason-disabled" label="Example unavailable reasons" variant="rows" [required]="true" [invalid]="false" [options]="exampleReasons" [value]="selectedReason()" [disabled]="true" />
  </section>
  <section class="gcsp-panel"><h2>Source validation summary</h2>
    <gcsp-error-summary #sourceSummary presentation="source" summaryId="gallery-source-summary" title="Check before continuing" [errors]="[{ controlId: 'gallery-summary-email', message: 'Enter an email address.' }]" />
    <gcsp-labelled-field controlId="gallery-summary-email" label="Example email address" error="Enter an email address."><input id="gallery-summary-email" type="email" aria-invalid="true" aria-describedby="gallery-summary-email-error" /></gcsp-labelled-field>
    <button gcspButton type="button" variant="ghost" (click)="sourceSummary.focus()">Focus example errors</button>
    <gcsp-error-summary presentation="source" summaryId="gallery-source-empty" [errors]="[]" />
    <p class="gcsp-note">Example validation only. No form is submitted.</p>
  </section>
  <gcsp-status-screen title="Loading your account" message="Please wait." [busy]="true" [level]="2" />
  <gcsp-status-screen title="Account unavailable" message="Please try again." [level]="2"><button gcspButton type="button">Try again</button></gcsp-status-screen>
  <gcsp-status-screen title="Access not available" message="Your account does not have access to this page." [level]="2" />
  <section class="gcsp-panel"><h2>Presenter source components</h2>
    <p>{{ presenterTime }}</p>
    <gcsp-activity-timeline heading="What happened" [headingHidden]="true" [events]="[{label: 'Scheme started', occurredAt: '2026-11-16T09:00:00Z'}]" />
    <gcsp-count-bars label="Colour" [rows]="[{label: 'Blue', count: 8}, {label: 'White', count: 4}, {label: 'Red', count: 2}]" [limit]="2" otherLabel="Other colours" />
    <gcsp-count-bars label="Empty release" [rows]="[]" />
    <gcsp-choice-pills label="Period" [options]="[{id: 'a', label: 'Last 12 releases'}, {id: 'b', label: 'Last 4'}]" value="a" />
    <gcsp-stacked-bars label="Cars per release by outcome" [series]="[{key: 'a', label: 'Placed by Buddy', colour: '#037493'}, {key: 'b', label: 'Chosen manually', colour: '#e76624'}, {key: 'c', label: 'Not taken', colour: '#c4c9cf'}]" [bars]="[{id: '1', label: '2 Oct', values: [10, 6, 6]}, {id: '2', label: '9 Oct', values: [13, 7, 6], live: true, marker: 'Today'}]" />
    <gcsp-paired-bars label="Employees wanting each model against cars released" firstLabel="Employees wanting it" secondLabel="Cars released" [rows]="[{label: '3 Series Touring', first: 41, second: 26, note: '15 short', tone: 'bad'}, {label: '1 Series', first: 28, second: 30, note: 'Covered', tone: 'good'}]" />
    <gcsp-release-grid [columns]="3" [animate]="false" [tiles]="[{id: 'a', imageSrc: '', label: 'BMW 330e Touring in Blue'}, {id: 'b', imageSrc: '', label: 'MINI Cooper Electric'}]" />
    <gcsp-release-grid label="Loading released cars" [columns]="3" [loading]="true" />
    <gcsp-mail-detail [message]="capturedExample" />
    <ng-template #matrixCell let-row let-column="column">@if (column.key === 'car') { {{ row.label }} } @else { <button gcspButton type="button" variant="ghost" (click)="matrixChoice = row.label">Inspect {{ row.label }}</button> }</ng-template>
    <gcsp-data-table caption="Supplied cell content" [columns]="[{key: 'car', label: 'Car'}, {key: 'buddy', label: 'Buddy'}]" [rows]="[{id: 'gallery-car', label: 'BMW 330e Touring', cells: {car: 'BMW 330e Touring'}}]" [cellTemplate]="matrixCell" />
    <p>{{ matrixChoice }}</p>
  </section>
  <section class="gcsp-panel"><h2>Outbox delivery status</h2><div class="gcsp-actions">
    <span gcspMailStatusChip state="sent" transport="captured" label="Captured, not sent"></span>
    <span gcspMailStatusChip state="sent" transport="configured" label="Accepted by email provider"></span>
    <span gcspMailStatusChip state="pending" label="Preparing"></span>
    <span gcspMailStatusChip state="sending" label="Sending"></span>
    <span gcspMailStatusChip state="retrying" label="Retrying"></span>
    <span gcspMailStatusChip state="failed" label="Failed"></span>
    <span gcspMailStatusChip state="sent" label="Delivery status unknown"></span>
    <span gcspMailStatusChip state="unrecognised" label="Delivery status unknown"></span>
  </div></section>
  <section class="gcsp-panel vm gcsp-brief"><h2>Preferences preview cards</h2><div class="gcsp-brief-cards">@for (view of briefPreviewCards; track view.id) { <gcsp-brief-preview-card [view]="view" /> }</div></section>
  <section class="gcsp-panel"><h2>Preference categories and current-car rating</h2>
    <section class="gcsp-prefs gcsp-prefs-choice" [class.is-same-again]="sameAgain()">
      <div class="gcsp-prefs-head"><h3>Category preferences</h3><div class="gcsp-prefs-understanding" data-slot="understanding"><gcsp-understanding-meter id="gallery-understanding" [value]="3" [maximum]="11" /></div></div>
      <gcsp-preference-mode id="gallery-mode" description="BMW 3 Series Touring" [on]="sameAgain()" (toggled)="sameAgain.set($event)" />
      <div [hidden]="sameAgain()"><gcsp-preference-category id="gallery-preference" categoryKey="body" [definition]="category" [state]="{ state: 'considered', value: ['estate'], importance: 'high', exact: true }" [open]="true" [removing]="removing()" (removeRequested)="removing.set(true)" (kept)="removing.set(false)" (removed)="removing.set(false)" /></div>
    </section>
    <section class="gcsp-prefs"><h3>Unset category</h3><gcsp-preference-category id="gallery-preference-unset" categoryKey="body" [definition]="category" /></section>
    <section class="gcsp-prefs"><h3>Open unset slider</h3><gcsp-preference-category id="gallery-preference-unset-slider" categoryKey="economy" [definition]="stoppedCategory" [open]="true" /></section>
    <section class="gcsp-prefs"><h3>Medium importance</h3><gcsp-preference-category id="gallery-preference-medium" categoryKey="economy" [definition]="stoppedCategory" [state]="{ state: 'considered', value: 50, importance: 'medium', exact: true }" [open]="true" /></section>
    <section class="gcsp-prefs is-disabled"><h3>Disabled categories</h3><gcsp-preference-category id="gallery-preference-disabled" categoryKey="body" [definition]="category" [state]="{ state: 'considered', value: ['estate'], importance: 'high', exact: true }" [open]="true" [disabled]="true" /></section>
    <section class="gcsp-prefs gcsp-prefs-choice"><h3>Same again unavailable</h3><gcsp-preference-mode id="gallery-mode-unavailable" [available]="false" reason="no-current-car" /></section>
    <section class="gcsp-prefs"><h3>Saving and failed save</h3><gcsp-understanding-meter id="gallery-meter-pending" [value]="6" [maximum]="11" [pending]="true" /><gcsp-understanding-meter id="gallery-meter-failed" [value]="6" [maximum]="11" [pending]="true" [failed]="true" /><p class="gcsp-prefs-status is-failed" role="status">Your changes are not confirmed as saved. Try again or reload.</p></section>
    <gcsp-star-rating id="gallery-stars" help="How highly do you rate your current car?" [pill]="true" [value]="rating()" (rated)="rating.set($event)" />
    <gcsp-star-rating id="gallery-stars-failed" help="How highly do you rate your current car?" [pill]="true" [value]="4" status="failed" [retryable]="true" />
    <gcsp-star-rating id="gallery-stars-disabled" label="Rating unavailable while saving" [value]="3" [disabled]="true" />
    <p role="status">Your changes are not confirmed as saved. Try again or reload.</p>
  </section>
  <section class="gcsp-panel"><h2>Buddy status and actions</h2><div class="buddy-gallery">
    <gcsp-buddy-controls [buddy]="engaged" disabledReason="Preview only. Actions are not connected." />
    <gcsp-buddy-controls [buddy]="paused" disabledReason="Preview only. Actions are not connected." />
  </div></section>
  <section class="gcsp-panel"><h2>GCSP Buddy status</h2><p class="gcsp-note">Read-only source states; links demonstrate the shared outlined variant.</p>
    @for (state of buddyStates; track state) { <p><gcsp-buddy-status [state]="state" /> <gcsp-buddy-status [state]="state" href="#buddy-gallery" /></p> }
    @for (state of ['engaged', 'disengaged', 'unknown']; track state) { <gcsp-buddy-status [state]="state" [prominent]="true" /> }
  </section>
  <section id="buddy-gallery" class="gcsp-panel"><h2>GCSP Buddy tile</h2><p class="gcsp-note">Eight distinct source outcomes. Example actions are disabled.</p><div class="buddy-gallery">
    @for (tile of buddyTiles; track tile.id) { <gcsp-buddy-tile [id]="tile.id" [phase]="tile.phase" [result]="tile.result" [events]="buddyEvents" [orderHref]="tile.id === 'gallery-finished' ? '#buddy-gallery' : null" [offerTitle]="tile.id === 'gallery-held' ? 'BMW i4' : null" [deadline]="tile.id === 'gallery-held' ? 'Respond by 23 Nov 2026, 12:00' : null" /> }
  </div></section>
  <section class="gcsp-panel"><h2>GCSP activity timeline and offer</h2>
    <gcsp-activity-timeline heading="Activity history" [events]="buddyEvents" [level]="3" />
    <gcsp-activity-timeline heading="No activity yet" [events]="[]" [level]="3" />
    <gcsp-activity-offer [offer]="heldOffer" [display]="heldDisplay" [level]="3" />
  </section>
  <section class="gcsp-panel"><h2>Case queue table</h2>
    <gcsp-data-table caption="Example renewal cases" [rowAction]="tableRowAction" [stack]="true" [columns]="tableColumns" [rows]="tableRows" (opened)="tableOpened.set('Opened example case for Paula')" />
    <p role="status">{{ tableOpened() }}</p>
    <gcsp-data-table caption="Unavailable case actions" [rowAction]="tableRowAction" [stack]="true" [columns]="tableColumns" [rows]="tableRows" [disabled]="true" />
  </section>
  <section class="gcsp-panel"><h2>Canonical comparison table</h2><p class="gcsp-note">Source comparison keeps columns at narrow widths. Numeric values, missing evidence, privacy bands and the supplied winner stay distinct. No row actions are configured.</p>
    <gcsp-data-table caption="Example car comparison" [columns]="compareColumns" [rows]="compareRows" [compare]="true" [equalColumns]="true" [captionHidden]="true" />
  </section>
  <section class="gcsp-panel"><h2>Source primary vehicle media</h2>
    <gcsp-media-well name="BMW Touring" line="Touring" [image]="{ src: '/assets/brand-hero/bmw.jpg', alt: 'BMW Touring', caption: 'BMW' }" />
    <gcsp-media-well name="BMW Touring" line="Order number not supplied" />
  </section>
  <section class="gcsp-panel vm"><h2>Car summary</h2>
    <p class="gcsp-note">One car in two sizes. The car order number stays in the details, never in the summary.</p>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="compact" name="BMW Touring" line="Touring" [image]="{ src: '/assets/brand-hero/bmw.jpg', alt: 'BMW Touring', caption: 'BMW' }" [points]="900" [allowance]="1000" status="Order placed" /></article>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="compact" name="BMW 118i M Sport" [points]="1200" [allowance]="1000" /></article>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="compact" name="BMW 118i with no points supplied" [points]="null" [allowance]="null" /></article>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="compact" name="Car with no points on this screen" /></article>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="full" kicker="Your new car" name="BMW Touring" [image]="{ src: '/assets/brand-hero/bmw.jpg', alt: 'BMW Touring', caption: 'BMW' }" [points]="900" [allowance]="1000" status="Order placed">
      <gcsp-fact-list [rows]="[{ label: 'Car order number', value: '0123456' }, { label: 'Exterior', value: 'Portimao Blue metallic' }]" />
    </gcsp-car-summary></article>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="full" [level]="3" titleSize="title" kicker="Current car" name="BMW Touring at page-title size, level 3" status="Contract ends in 26 days" /></article>
    <article class="vm-card vm-card-explicit gcsp-card"><gcsp-car-summary size="full" name="BMW Touring without an image" [points]="1200" [allowance]="1000">
      <gcsp-fact-list [rows]="[{ label: 'Car order number', value: '0123456' }]" />
    </gcsp-car-summary></article>
  </section>
  <section class="gcsp-panel"><h2>GCSP tabs</h2>
    <gcsp-tabs label="Car details" [items]="[{ id: 'specification', label: 'Specification', content: specification }, { id: 'equipment', label: 'Selected equipment', content: equipment }]" />
    <ng-template #specification>Supplied specification</ng-template><ng-template #equipment>Supplied selected equipment</ng-template>
  </section>
  <section class="gcsp-panel"><h2>Greg dashboard navigation</h2>
    <gcsp-greg-navigation page="dashboard" [panels]="{ dashboard: gregDemand, policy: gregPolicy }" />
    <ng-template #gregDemand>Saved demand and released supply</ng-template><ng-template #gregPolicy>Current policy draft</ng-template>
  </section>
  <section class="gcsp-panel vm"><h2>Released vehicle card</h2>
    <gcsp-vehicle-card memberId="gallery-exact-stock" name="BMW 320i xDrive M Sport Touring with a long supplied specification" line="Touring"
      orderNumber="0000001" [images]="[]" [points]="0" [allowance]="1000"
      eligibility="Needs confirmation" [reviewDisabled]="true"
      disabledReason="Reviewing a car is unavailable in this example."
      [facts]="[{ label: 'Exterior', value: 'Portimao Blue metallic' }, { label: 'CO2', value: 0, unit: 'g/km' }, { label: 'Confirmation supplied', value: false }, { label: 'Interior', value: null }]"
      (action)="cardOpened.set('Vehicle details selected for the example car')" />
    <p role="status">{{ cardOpened() }}</p>
    <gcsp-vehicle-card memberId="gallery-blocked-stock" name="BMW 118i M Sport" line="Hatchback" orderNumber="0000002" [images]="[]" [points]="1200" [allowance]="1000"
      eligibility="Not eligible" [blocked]="true" blockedReason="Not offered under your scheme." [facts]="[{ label: 'Exterior', value: 'Alpine White' }]" />
  </section>
  <section class="gcsp-panel"><h2>Selection and order stages</h2>
    <gcsp-stage-list heading="Your selection" [level]="3" [stages]="selectionStages" />
    <gcsp-fact-list [rows]="orderIdentity" presentation="source" />
    <gcsp-stage-list heading="Selection not sent" [level]="3" [stages]="[{ name: 'Sending to ordering', state: 'pending' }, { name: 'Ordering response', state: 'failed' }]" />
    <gcsp-stage-tracker heading="Order progress" [level]="3" [stages]="orderStages" />
    <gcsp-stage-tracker heading="Ordering not updated" [level]="3" [stages]="[{ label: 'Driver approval', state: 'declined', note: 'The driver record needs review.' }, { label: 'Ordering', state: 'blocked', owner: 'Scheme team', next: 'Check the ordering response' }]" />
  </section>
  <section class="gcsp-panel"><h2>Vehicle finishes and decision highlights</h2>
    <p class="gcsp-note">Source presenters with invented copy. Swatches are decorative colour families; unconfirmed colours stay neutral.</p>
    <div class="gcsp-finishes">
      <gcsp-finish-label label="Paint" value="Portimao Blue metallic" [labelled]="true" />
      <gcsp-finish-label label="Upholstery" value="Black with blue stitching Vernasca leather" [labelled]="true" />
      <gcsp-finish-label label="Upholstery" value="Coral red/black Veganza" [labelled]="true" />
      <gcsp-finish-label label="Paint" value="Alpine White" shade="unsupported" [labelled]="true" />
      <gcsp-finish-label label="Paint" />
    </div>
    <gcsp-decision-highlights [benefits]="decisionBenefits" [tradeoffs]="decisionTradeoffs" />
    <gcsp-decision-highlights [benefits]="decisionBenefits" [tradeoffs]="decisionTradeoffs" layout="list" />
    <gcsp-decision-highlights layout="list" />
  </section>
  <section class="gcsp-panel"><h2>Focused decision layout shell</h2>
    <p class="gcsp-note">The source summary, media and reading-order slots. Complete car details and live offer integration are pending.</p>
    <gcsp-vehicle-decision name="BMW iX1" kicker="Your buddy found a car for you" layout="focused"
      [finishes]="decisionFinishes" [points]="1100" [allowance]="1300" pointsDifference="300 fewer than your current car">
      <div decisionDeadline class="gcsp-decision-deadline"><div><strong>Held until 14:30</strong><p class="gcsp-decision-date">Sunday 22 November 2026</p></div><div class="gcsp-decision-clock"><p class="gcsp-countdown">1h 20m</p><p class="gcsp-decision-date">Static gallery example</p></div></div>
      <div decisionActions class="gcsp-offer-actions"><button gcspButton type="button" disabled>Review &amp; accept</button><button gcspButton type="button" variant="ghost" disabled>Decline offer</button></div>
      <p decisionNote class="gcsp-note">Gallery actions are not connected.</p>
      <gcsp-media-gallery decisionMedia name="BMW iX1" [images]="mediaImages" presentation="picker" fit="contain" />
      <div decisionDetails><p class="gcsp-note">Complete supplied facts, decision and equipment slot</p></div>
    </gcsp-vehicle-decision>
  </section>
  <section class="gcsp-panel" id="gallery-drawer"><h2>Source side drawer</h2>
    <p class="gcsp-note">One modal record with source backdrop, trapped keyboard focus and restored page state. Preview actions are not connected.</p>
    <button #drawerOpener gcspButton type="button" variant="ghost" (click)="recordDrawer.open(drawerOpener)">View example record</button>
    <button #lockedOpener gcspButton type="button" variant="ghost" (click)="lockedDrawer.open(lockedOpener)">Preview a pending command</button>
    <p role="status">{{ drawerClosed() }}</p>
    <gcsp-side-drawer #recordDrawer title="Example car record" context="Your offer" (closed)="drawerClosed.set('Example record closed')">
      <h3>All supplied details stay in the scrolling body</h3><p>This example uses the shared source modal, not an offer command.</p>
      <details><summary>Example scheme terms</summary><p>Expanded details are reachable while collapsed content stays out of the focus cycle.</p></details>
      <button drawer-footer gcspButton type="button" variant="ghost" (click)="recordDrawer.close()">Back to components</button>
    </gcsp-side-drawer>
    <gcsp-side-drawer #lockedDrawer title="Pending command preview" [dismissible]="false">
      <p>Close, Escape and backdrop dismissal are disabled. The caller may still close after terminal readback.</p>
      <button drawer-footer gcspButton type="button" variant="ghost" (click)="lockedDrawer.close()">Finish preview</button>
    </gcsp-side-drawer>
  </section>
  <section class="gcsp-panel"><h2>Source car details</h2>
    <p class="gcsp-note">Long supplied finishes, complete equipment and a supplied decision share the canonical details drawer. The second example has no supplied equipment.</p>
    <ng-template #detailsDecision><p class="gcsp-note">Supplied decision detail: 300 fewer points each month compared with the current car.</p></ng-template>
    <gcsp-vehicle-details name="BMW X2 M35i in Black Sapphire with a long supplied upholstery and model description"
      [finishes]="detailsFinishes" [facts]="detailsFacts" [equipment]="detailsEquipment" [additionalDetails]="detailsDecision" />
    <gcsp-vehicle-details name="Car with equipment not supplied" [finishes]="[{ label: 'Paint', value: null }, { label: 'Upholstery', value: '' }]" [facts]="[{ label: 'Build month', value: null }]" />
    <h3>Exact-card source facts</h3>
    <gcsp-vehicle-details name="Car with bounded source specification" factsPresentation="source-card"
      [finishes]="[{ label: 'Paint', value: 'Alpine White' }]"
      [facts]="[{ label: 'Boot', value: 410, unit: 'litres' }, { label: 'Recorded count', value: 0 }, { label: 'Recorded option', value: false }, { label: 'Unknown fact', value: null }]" />
  </section>
  <section class="gcsp-panel"><h2>Source headings and status</h2>
    <div gcspScreenIntro presentation="source" title="Your offer" kicker="Your selection" lede="Review the car and your next step."></div>
    <div gcspStatusScreen presentation="source" title="No car selected yet" message="Choose a car to see its details here." [announcement]="null"><a href="#top">Back to components</a></div>
  </section>
  <section class="gcsp-panel"><h2>Source loading skeletons</h2>
    <p class="gcsp-note">Decorative placeholders from the shared kit, shown as examples.</p>
    @for (layout of skeletonLayouts; track layout) {
      <h3>{{ layout }}</h3><div gcspLoadingSkeleton [layout]="layout" label="Loading example" [items]="6" [labels]="['Reserved', '', 'Available']" [role]="null"></div>
    }
  </section>
  <section class="gcsp-panel"><h2>Source vehicle images</h2>
    <p class="gcsp-note">Approved supplied views share feature, thumbnails and the enlarged viewer. The focused decision above uses the picker and contain variants.</p>
    <gcsp-media-gallery name="Example BMW" [images]="mediaImages" />
    <h3>Compact stock image</h3><gcsp-media-gallery name="Example BMW" [images]="mediaImages" [compact]="true" />
    <h3>No supplied image</h3><gcsp-media-gallery name="Example car without an image" />
  </section>
  <section class="gcsp-panel"><h2>Source facts and tabs</h2>
    <p class="gcsp-note">Canonical source classes with supplied facts. Default fact-list consumers keep their existing presentation.</p>
    <gcsp-fact-list presentation="source" className="vm-facts-pair gcsp-vehicle-overview" [rows]="sourceOverview" />
    <gcsp-fact-list presentation="source" className="vm-facts-pair" [rows]="[{label: 'Paint', value: 'Portimao Blue metallic'}, {label: 'Unconfirmed fact', value: null}]" hideMissing="More details not supplied" />
    <gcsp-fact-list presentation="source" [rows]="[{label: 'Unconfirmed fact', value: null}]" hideMissing="More details not supplied" />
    <ng-template #sourceFactPanel><gcsp-fact-list presentation="source" [rows]="sourceOverview" /></ng-template>
    <ng-template #sourceEquipmentPanel><p class="gcsp-note">All supplied selected equipment stays in this panel.</p></ng-template>
    <gcsp-tabs label="Source vehicle details" [items]="[{ id: 'specification', label: 'Specification', content: sourceFactPanel }, { id: 'equipment', label: 'Selected equipment', content: sourceEquipmentPanel }]" />
  </section>
  <section class="gcsp-panel"><h2>Owned tasks and other owners</h2>
    <section gcspTaskList heading="Your tasks" [level]="3" [rows]="true" [groups]="yourTasks"></section>
    <section gcspTaskList heading="Being handled by others" [level]="3" [groups]="otherTasks"></section>
    <p role="status">{{ taskSelected() }}</p>
  </section>
  <section class="gcsp-panel"><h2>Offered appointment times</h2>
    <h3>Choose an example time</h3>
    <ul gcspSlotPicker [slots]="offeredTimes" actionLabel="Request handover" [onPick]="pickTime"></ul>
    <p role="status">{{ timeSelected() }}</p>
    <h3>Read-only offered times</h3>
    <ul gcspSlotPicker [slots]="offeredTimes"></ul>
    <h3>Source action styles</h3>
    <div class="gcsp-actions"><button gcspButton presentation="source" type="button" disabled>Example primary action</button><button gcspButton presentation="source" variant="ghost" type="button" disabled>Example secondary action</button></div>
  </section>
` })
export class GalleryComponent {
  readonly planLimit = signal<number | null>(4);
  readonly planLimitQuestion = { id: 'gallery-plan-limit', label: '3 Series 320i maximum', min: 0, max: 10, step: 1, unit: ' vehicles' };
  readonly presenterTime = friendlyTime('2026-11-16T11:30:00Z');
  matrixChoice = '';
  readonly capturedExample = { jobId: 'gallery-email', messageKind: 'offer', state: 'sent', transport: 'captured' as const, attempts: 1, error: null, nextAttemptAt: null, time: '2026-11-16T11:30:00Z', recipient: { employeeId: 'gallery-paula', name: 'Paula Mason' }, subject: 'Your reserved car', htmlBody: '<p>Your BMW 330e Touring is ready to review.</p>', textBody: 'Your BMW 330e Touring is ready to review.', offerLink: null };

  readonly skeletonLayouts = ['page', 'form', 'timeline', 'card', 'feature', 'console', 'section', 'release-grid', 'stats', 'bars', 'offer', 'media'];
  readonly selectedReason = signal('gallery-size');
  readonly exampleReasons = [
    { value: 'gallery-size', label: 'The car is too large' },
    { value: 'gallery-timing', label: 'The timing does not work' },
    { value: 'gallery-unavailable', label: 'Another example reason', sub: 'Unavailable in this example', disabled: true },
  ];
  readonly declarationChecked = signal(false);
  readonly importantChecked = signal(true);
  readonly mediaImages: readonly MediaGalleryImage[] = [
    { src: '/assets/gcsp-vehicle-evidence/000cfa6bd4d71e51611f32283003aacf383c9c9d12f1a29f25b600a98d496490.webp', label: 'Front view', alt: 'Example BMW, front view' },
    { src: '/assets/gcsp-vehicle-evidence/01af2978ba13fd99e11d6477eb706e0648f67d5602bc72e8e20217908b235748.webp', label: 'Second view', alt: 'Example BMW, second view' },
  ];
  readonly detailsFinishes = [{ label: 'Paint', value: 'Black Sapphire' }, { label: 'Upholstery', value: 'M Alcantara Veganza combination Black contrast stitching with extended long text' }];
  readonly detailsFacts = [{ label: 'Body style', value: 'SUV' }, { label: 'Fuel', value: 'Petrol' }, { label: 'Build month', value: null }];
  readonly detailsEquipment = Array.from({ length: 57 }, (_, index) => `Selected equipment item ${index + 1} with retained source wording`);
  readonly drawerClosed = signal('');
  readonly sourceOverview = [{ label: 'Body style', value: 'SUV' }, { label: 'Boot', value: 490, unit: 'litres' },
    { label: 'Extra payment', value: 0 }, { label: 'Unconfirmed fact', value: null }];
  readonly decisionFinishes = [{ label: 'Paint', value: 'Portimao Blue metallic' }, { label: 'Upholstery', value: 'Black with blue stitching Vernasca leather' }];
  readonly decisionBenefits = [
    { number: 300, title: 'fewer points', detail: 'Every month, compared with your current car' },
    { number: 0, title: 'extra payment', detail: 'A supplied zero stays visible' },
    { title: 'A third supplied benefit' }, { title: 'A fourth supplied benefit' }, { title: 'A fifth supplied benefit' },
  ];
  readonly decisionTradeoffs = [{ number: 30, title: 'litres less', detail: 'Boot space compared with your current car' }];
  readonly orderIdentity = orderIdentityRows('GCSP-000123', '0123456');
  readonly selectionStages = [{ name: 'selection received', state: 'complete' }, { name: 'HR approval', state: 'waiting' }, { name: 'sent to ordering', state: 'not-started' }];
  readonly orderStages = [
    { label: 'Selection received', state: 'done', at: '2026-11-22T12:30:00.000Z' },
    { label: 'HR approval', state: 'current', owner: 'HR team', next: 'Review the request' },
    { label: 'Sent to ordering', state: 'upcoming' },
  ];
  private readonly waitingBell: NotificationModel = { status: 'ok', waiting: 1, note: null, rows: [{ key: 'offer:gallery', kind: 'offer', waiting: true,
    title: 'Your buddy found a car', car: 'BMW i5 Touring eDrive40, Sophisto Grey', detail: 'Reserved for you. Respond by 14:00.', image: { src: '/assets/gcsp-vehicle-evidence/00419fa06ad620a42de6311039c7df679f692b7f2af52d5a7daba46cd034dc93.webp' },
    action: { label: 'View your offer', href: '/gcsp/offers/gallery', variant: 'button' } }] };
  readonly bells: readonly { label: string; open: boolean; model: NotificationModel }[] = [
    { label: 'None waiting', open: false, model: { status: 'ok', waiting: 0, rows: [], note: null } },
    { label: 'Waiting', open: false, model: this.waitingBell },
    { label: 'New offer note', open: false, model: { ...this.waitingBell, note: { id: 'gallery-note', title: 'Your buddy found a car', text: 'BMW i5 Touring. Respond by 14:00.' } } },
    { label: 'Open current offer', open: true, model: this.waitingBell },
    { label: 'Open empty', open: true, model: { status: 'ok', waiting: 0, rows: [], note: null } },
    { label: 'Open expired offer', open: true, model: { status: 'ok', waiting: 0, note: null, rows: [{ key: 'offer:expired-gallery', kind: 'offer', title: 'Your offer expired.',
      action: { label: 'View expired offer', href: '/gcsp/offers/expired-gallery', variant: 'link' } }] } },
    { label: 'Open unavailable', open: true, model: { status: 'unavailable', waiting: 0, rows: [], note: null } },
  ];
  readonly buddyStates = ['active', 'inactive', 'unset', 'finished', 'unavailable', 'paused'];
  readonly buddyEvents = [{ id: 'check', occurredAt: '2026-11-22T09:30:00Z', label: 'Cars checked', detail: '3 cars checked, 0 suitable.' }, { id: 'resumed', occurredAt: '2026-11-22T09:00:00Z', label: 'Search resumed' }];
  readonly heldOffer = galleryOffer;
  readonly heldDisplay = { offerRef: galleryOffer.offerRef, state: 'active' as const, version: 1, title: 'BMW i4', images: [{ src: '/assets/gcsp-vehicle-evidence/fb2fe89a07cdc8129d0ff56747671006ce0e72380991af3e81e6c59b23f69afe.webp', alt: 'BMW i4 representative configuration', kind: 'representative-configuration', caption: 'Representative configuration' }] };
  readonly buddyTiles: readonly { id: string; phase: string; result: ActivityResult<ActivityProjection> | null }[] = [
    { id: 'gallery-loading', phase: 'loading', result: null },
    { id: 'gallery-unset', phase: 'ready', result: readyBuddy(buddyPreview({ permission: null, state: 'no-brief' })) },
    { id: 'gallery-inactive', phase: 'ready', result: readyBuddy(buddyPreview({ permission: { searchConsent: false, holdConsent: false, paused: false, permissionVersion: 2, canSearch: false, canHold: false } })) },
    { id: 'gallery-active', phase: 'ready', result: readyBuddy(buddyPreview()) },
    { id: 'gallery-paused', phase: 'ready', result: readyBuddy(buddyPreview({ permission: { searchConsent: true, holdConsent: true, paused: true, permissionVersion: 2, canSearch: false, canHold: false } })) },
    { id: 'gallery-held', phase: 'ready', result: readyBuddy(buddyPreview({ currentOffer: galleryOffer, state: 'offer' })) },
    { id: 'gallery-unavailable', phase: 'unavailable', result: { status: 'unavailable' } },
    { id: 'gallery-finished', phase: 'ready', result: readyBuddy(buddyPreview({ currentOffer: { ...galleryOffer, state: 'accepted', displayState: 'accepted' } })) },
  ];
  readonly taskSelected = signal('Example tasks only. No changes have been saved.');
  readonly timeSelected = signal('Select an example time. No booking will be made.');
  readonly pickTime = (slot: SlotPickerSlot) => this.timeSelected.set(`Example time selected: ${formatActivityTime(slot.start ?? '')}. No booking has been made.`);
  readonly offeredTimes: readonly SlotPickerSlot[] = [
    { slotId: 'gallery-monday-morning', start: '2026-11-23T10:00:00Z' },
    { slotId: 'gallery-monday-afternoon', start: '2026-11-23T14:30:00Z' },
    { slotId: 'gallery-tuesday-morning', start: '2026-11-24T09:00:00Z' },
  ];
  readonly yourTasks: readonly TaskGroup[] = [{ items: [
    { id: 'gallery-acknowledge', label: 'Check your order details', owner: 'You', status: 'Ready', tone: 'todo', due: '2026-11-24T17:00:00Z', detail: 'Acknowledgement, not a signature.', action: { label: 'Acknowledge', onSelect: () => this.taskSelected.set('Example task selected. No acknowledgement has been saved.') } },
    { id: 'gallery-document', label: 'Read your handover documents', owner: 'You', status: 'Waiting', tone: 'todo', action: { label: 'Read documents', disabled: true, reason: 'The documents have not been supplied for this example.' } },
  ] }];
  readonly otherTasks: readonly TaskGroup[] = [{ heading: 'Scheme team', items: [
    { id: 'gallery-team', label: 'Prepare your handover', owner: 'Scheme team', status: 'In progress', tone: 'in-progress', due: '2026-11-25T12:00:00Z' },
  ] }];
  readonly cardOpened = signal('');
  readonly tableOpened = signal('');
  readonly tableRowAction: DataTableRowAction = { header: 'Action', label: 'Open', name: row => `Open case for ${row.label}` };
  readonly compareColumns: readonly DataTableColumn[] = [{ key: 'metric', label: 'Measure' }, { key: 'first', label: 'Car one', numeric: true, detail: 'Current configuration' }, { key: 'second', label: 'Car two', numeric: true, detail: 'Alternative configuration' }];
  readonly compareRows: readonly DataTableRow[] = [
    { id: 'gallery-points', label: 'Points', cells: { metric: 'Points per month', first: 1200, second: { label: '1,100', winner: true } } },
    { id: 'gallery-band', label: 'Privacy band', cells: { metric: 'Matching employees', first: { label: 'Fewer than five', isBand: true, fewerThan: 5 }, second: { label: 'Not recorded', missing: true } } },
    { id: 'gallery-status', label: 'Status', cells: { metric: 'Status', first: { label: 'Current car', emphasis: true, tone: 'success' }, second: null } },
  ];
  readonly tableColumns = [{ key: 'employee', label: 'Employee' }, { key: 'status', label: 'Status' }, { key: 'owner', label: 'Owner' }];
  readonly tableRows = [{ id: 'gallery-paula', label: 'Paula', cells: { employee: 'Paula', status: 'Open', owner: 'Scheme team' } }];
  readonly briefPreviewCards: readonly BriefPreviewCardView[] = [
    { id: 'gallery-brief-eligible', name: 'BMW 3 Series Touring 320i M Sport', line: '3 Series Touring', photo: null, caption: null, terms: '1,200 points per month · Allowance 1,500', facts: [{ label: 'Body style', value: 'Estate' }, { label: 'Fuel', value: 'Petrol' }, { label: 'Seats', value: '5' }], gate: 'eligible', score: 87, scoreLabel: { text: 'Best match', title: 'Best match: this car fits your preferences better than the other eligible cars.' }, groups: [{ label: 'Why it suits you', entries: ['Body style matches your preference.'] }] },
    { id: 'gallery-brief-confirmation', name: 'BMW i5 Touring eDrive40 M Sport', line: 'i5 Touring', photo: null, caption: null, terms: '1,400 points per month · Allowance 1,500', facts: [{ label: 'Body style', value: 'Estate' }, { label: 'Fuel', value: 'Electric' }, { label: 'Seats', value: 'Not supplied' }], gate: 'needs-confirmation', scoreLabel: null, groups: [{ label: 'Needs confirmation', entries: ['Check whether this car meets your practical needs.'] }] },
  ];
  readonly sameAgain = signal(false); readonly removing = signal(false); readonly rating = signal<number | null>(4);
  readonly stoppedCategory = { kind: 'stops' as const, label: 'Economy', question: 'How economical?', openDefault: 50, stops: [{ value: 0, label: 'Less' }, { value: 50, label: 'Medium' }, { value: 100, label: 'More' }] };
  readonly category = { kind: 'multi' as const, label: 'Body style', question: 'What body styles?', options: [{ value: 'saloon', label: 'Saloon' }, { value: 'estate', label: 'Estate' }] };
  readonly engaged = { state: 'engaged' as const, reason: null, permissionVersion: 8, minimumCategories: 3, considered: 3, remaining: 0, sameAgain: false, canEngage: false };
  readonly paused = { state: 'disengaged' as const, reason: 'paused' as const, permissionVersion: 8, minimumCategories: 3, considered: 3, remaining: 0, sameAgain: false, canEngage: false };
}
