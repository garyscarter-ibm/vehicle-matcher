import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ChoicePillsComponent } from './choice-pills.component';
import { PairedBarsComponent } from './paired-bars.component';
import { StackedBarsComponent } from './stacked-bars.component';

afterEach(() => TestBed.resetTestingModule());
describe('stacked, paired and pill kit components', () => {
  it('stacks each bar by series with gaps and rounded corners, one hover title per segment, and a hidden table of the same figures', async () => {
    const fixture = TestBed.createComponent(StackedBarsComponent);
    fixture.componentRef.setInput('label', 'Cars per release'); fixture.componentRef.setInput('series', [{ key: 'a', label: 'Placed', colour: '#037493' }, { key: 'b', label: 'Manual', colour: '#e76624' }, { key: 'c', label: 'Not taken', colour: '#c4c9cf' }]);
    fixture.componentRef.setInput('bars', [{ id: '1', label: '2 Oct', values: [10, 6, 6] }, { id: '2', label: '9 Oct', values: [13, 0, 5], live: true, marker: 'Today' }]); await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement; const rects = Array.from(root.querySelectorAll('rect'));
    expect(rects).toHaveLength(5); expect(rects.every(r => r.getAttribute('rx') === '2')).toBe(true);
    expect(rects[0].querySelector('title')!.textContent).toBe('2 Oct: 10 Placed');
    const first = rects.slice(0, 3).map(r => [Number(r.getAttribute('y')), Number(r.getAttribute('height'))]);
    expect(first[0][0] + first[0][1]).toBeCloseTo(204, 5); expect(first[1][0] + first[1][1]).toBeCloseTo(first[0][0] - 2, 5);
    expect(rects[0].style.fill).toBe('#037493');
    expect(root.querySelector('.gcsp-stacked-marker')!.textContent).toBe('Today');
    expect(Array.from(root.querySelectorAll('tbody tr'), r => Array.from(r.children, c => c.textContent))).toEqual([['2 Oct', '10', '6', '6'], ['9 Oct', '13', '0', '5']]);
    expect(root.querySelector('figure')!.getAttribute('aria-labelledby')).toBe(root.querySelector('figcaption')!.id);
  });
  it('skips alternate date labels when there are too many bars to read, always keeping the last', async () => {
    const fixture = TestBed.createComponent(StackedBarsComponent);
    fixture.componentRef.setInput('series', [{ key: 'a', label: 'A', colour: '#000' }]);
    fixture.componentRef.setInput('bars', Array.from({ length: 20 }, (_, i) => ({ id: String(i), label: `d${i}`, values: [i + 1] }))); await fixture.whenStable();
    const labels = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('svg text.gcsp-stacked-tick')).map(t => t.textContent).filter(t => t!.startsWith('d'));
    expect(labels).toHaveLength(10); expect(labels.at(-1)).toBe('d19');
  });
  it('draws two bars per row on one scale with the shortfall or covered wording', async () => {
    const fixture = TestBed.createComponent(PairedBarsComponent);
    fixture.componentRef.setInput('firstLabel', 'Wanting'); fixture.componentRef.setInput('secondLabel', 'Released');
    fixture.componentRef.setInput('rows', [{ label: 'Touring', first: 40, second: 20, note: '20 short', tone: 'bad' }, { label: 'Saloon', first: 10, second: 20, note: 'Covered', tone: 'good' }]); await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement; const bars = Array.from(root.querySelectorAll<HTMLElement>('.gcsp-paired-track span'));
    expect(bars.map(b => b.style.width)).toEqual(['100%', '50%', '25%', '50%']);
    expect(root.querySelector('.gcsp-paired-note.is-bad')!.textContent).toBe('20 short'); expect(root.querySelector('.gcsp-paired-note.is-good')!.textContent).toBe('Covered');
    expect(root.querySelector('.gcsp-vh')).not.toBeNull();
  });
  it('marks one pill pressed and only emits a different choice', async () => {
    const fixture = TestBed.createComponent(ChoicePillsComponent); const chosen: string[] = [];
    fixture.componentInstance.valueChange.subscribe(v => chosen.push(v));
    fixture.componentRef.setInput('label', 'Period'); fixture.componentRef.setInput('options', [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]); fixture.componentRef.setInput('value', 'a'); await fixture.whenStable();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']); buttons[0].click(); buttons[1].click(); expect(chosen).toEqual(['b']);
  });
});
