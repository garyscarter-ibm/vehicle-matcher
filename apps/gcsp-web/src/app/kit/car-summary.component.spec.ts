import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { CarSummaryComponent, pointsPhrase, pointsPhraseText } from './car-summary.component';

const image = { src: '/assets/brand-hero/bmw.jpg', alt: 'BMW Touring', caption: 'BMW' };
async function summary(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(CarSummaryComponent);
  fixture.componentRef.setInput('name', 'BMW Touring');
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  await fixture.whenStable(); fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

@Component({
  imports: [CarSummaryComponent],
  template: `<gcsp-car-summary name="BMW Touring" size="full" [points]="1200" [allowance]="1000" status="Order placed">
    <p carSummaryMedia class="own-media">Own gallery</p><dl><dt>Car order number</dt><dd>0123456</dd></dl></gcsp-car-summary>`,
})
class ProjectionHarness {}

describe('CarSummaryComponent', () => {
  afterEach(() => TestBed.resetTestingModule());
  it('shows the name, image and card stack in the compact size with a level 3 heading', async () => {
    const { fixture, root } = await summary({ image, line: 'Touring' });
    expect(root.classList.contains('is-full')).toBe(false);
    expect(root.querySelector('h3.vm-card-name')?.textContent).toBe('BMW Touring');
    expect(root.querySelector('gcsp-media-well > img.vm-card-photo')?.getAttribute('alt')).toBe('BMW Touring');
    expect(root.querySelector('.vm-card-line')?.textContent).toBe('Touring'); fixture.destroy();
  });
  it('uses the full size with a level 2 heading and honours an explicit level and heading id', async () => {
    const { fixture, root } = await summary({ size: 'full', headingId: 'car-title-0' });
    expect(root.classList.contains('is-full')).toBe(true); expect(root.querySelector('h3')).toBeNull();
    expect(root.querySelector('h2.gcsp-h2')?.id).toBe('car-title-0');
    fixture.componentRef.setInput('level', 3); fixture.detectChanges();
    expect(root.querySelector('h2')).toBeNull(); expect(root.querySelector('h3')?.id).toBe('car-title-0'); fixture.destroy();
  });
  it('takes heading levels 2 to 6 and an optional page-title size for the name', async () => {
    const { fixture, root } = await summary({ size: 'full', level: 4 });
    expect(root.querySelector('h4.gcsp-h2')?.textContent).toBe('BMW Touring'); expect(root.querySelector('.gcsp-vehicle-title')).toBeNull();
    fixture.componentRef.setInput('titleSize', 'title'); fixture.detectChanges();
    expect(root.querySelector('h4.gcsp-vehicle-title')).not.toBeNull(); fixture.destroy();
  });
  it('keeps the placeholder when the image is missing or broken', async () => {
    const { fixture, root } = await summary();
    expect(root.querySelector('img')).toBeNull(); expect(root.querySelector('.vm-card-soon')?.textContent).toBe('No image for this car yet');
    fixture.componentRef.setInput('image', image); fixture.detectChanges();
    root.querySelector('img')!.dispatchEvent(new Event('error')); fixture.detectChanges();
    expect(root.querySelector('img')).toBeNull(); expect(root.querySelector('.vm-card-soon')?.textContent).toBe('No image for this car yet');
    fixture.componentRef.setInput('placeholder', 'No image available for your car'); fixture.detectChanges();
    expect(root.querySelector('.vm-card-soon')?.textContent).toBe('No image available for your car'); fixture.destroy();
  });
  it.each([
    [1200, 1500, '1,200', ' points a month', 'Within your allowance, 300 points left', 'is-ok'],
    [1500, 1000, '1,500', ' points a month', '500 points over your allowance', 'is-over'],
    [1000, 1000, '1,000', ' points a month', 'Within your allowance, 0 points left', 'is-ok'],
  ])('shows the one points phrase for %i of %i', async (points, allowance, figure, unit, phrase, tone) => {
    const { fixture, root } = await summary({ points, allowance });
    expect(root.querySelector('.gcsp-points-n')?.textContent).toBe(figure); expect(root.querySelector('.gcsp-points-unit')?.textContent).toBe(unit);
    expect(root.querySelector(`.gcsp-status.${tone}`)?.textContent).toBe(phrase); fixture.destroy();
  });
  it('says what is not supplied, keeps a known allowance and keeps a real zero', async () => {
    const { fixture, root } = await summary({ points: null, allowance: 1000 });
    expect(root.textContent).toContain('Monthly points not supplied'); expect(root.textContent).toContain('1,000 points a month allowance');
    fixture.componentRef.setInput('points', 0); fixture.componentRef.setInput('allowance', null); fixture.detectChanges();
    expect(root.querySelector('.gcsp-points-n')?.textContent).toBe('0'); expect(root.textContent).toContain('Allowance not supplied'); fixture.destroy();
  });
  it('renders no points block when the screen supplies none', async () => {
    const { fixture, root } = await summary();
    expect(root.querySelector('.gcsp-points')).toBeNull(); expect(root.textContent).not.toContain('not supplied'); expect(root.querySelector('.vm-card-terms')).toBeNull(); fixture.destroy();
  });
  it('shows a caller status line only when supplied and a kicker above the name', async () => {
    const { fixture, root } = await summary({ kicker: 'Current car' });
    expect(root.querySelector('.gcsp-status')).toBeNull(); expect(root.querySelector('.gcsp-note')?.textContent).toBe('Current car');
    fixture.componentRef.setInput('status', 'Order placed'); fixture.detectChanges();
    expect(root.querySelector('.vm-card-terms .gcsp-status')?.textContent).toBe('Order placed'); expect(root.querySelector('.gcsp-points')).toBeNull(); fixture.destroy();
  });
  it('marks the heading as the detail focus target only on request', async () => {
    const { fixture, root } = await summary({ size: 'full' });
    expect(root.querySelector('[data-detail-heading]')).toBeNull(); expect(root.querySelector('h2')?.hasAttribute('tabindex')).toBe(false);
    fixture.componentRef.setInput('detailHeading', true); fixture.detectChanges();
    expect(root.querySelector('h2')?.getAttribute('tabindex')).toBe('-1'); expect(root.querySelector('h2')?.hasAttribute('data-detail-heading')).toBe(true); fixture.destroy();
  });
  it('replaces the media well with projected media and shows projected details after the terms', async () => {
    const fixture = TestBed.createComponent(ProjectionHarness); await fixture.whenStable(); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('gcsp-media-well')).toBeNull(); expect(root.querySelector('.own-media')?.textContent).toBe('Own gallery');
    const body = root.querySelector('.vm-card-body')!;
    expect(Array.from(body.children).map(child => child.tagName.toLowerCase())).toEqual(['div', 'div', 'dl']);
    expect(body.querySelector('dl dt')?.textContent).toBe('Car order number'); expect(root.textContent).not.toContain('Order no.');
    expect(Array.from(body.querySelectorAll('.vm-card-terms .gcsp-status')).at(-1)?.textContent).toBe('Order placed'); fixture.destroy();
  });
});

describe('points phrase', () => {
  it.each([
    [1100, 1300, '1,100 points a month · Within your allowance, 200 points left'],
    [1400, 1300, '1,400 points a month · 100 points over your allowance'],
    [0, null, '0 points a month · Allowance not supplied'],
    [null, 1300, 'Monthly points not supplied · 1,300 points a month allowance'],
    [null, null, 'Monthly points not supplied · Allowance not supplied'],
  ] as const)('words %s against %s once for every screen', (points, allowance, expected) => {
    expect(pointsPhraseText(points, allowance)).toBe(expected);
  });
  it('reports the tone so a view can style standing without rewording it', () => {
    expect([pointsPhrase(1, 2).tone, pointsPhrase(3, 2).tone, pointsPhrase(1, undefined).tone]).toEqual(['ok', 'over', 'unknown']);
  });
});
