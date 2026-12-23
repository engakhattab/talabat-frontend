import { TestBed } from '@angular/core/testing';

import { StageLineComponent } from './stage-line.component';

const STAGES = [
  { label: 'Accepted', time: '8:14' },
  { label: 'Cooking', time: null },
  { label: 'On the way', time: '8:35' },
  { label: 'At your door' },
];

/** DESIGN.md §5.1, "the stage line": the ring as four straight bars with words. */
describe('StageLineComponent', () => {
  function show(filled: number, ended = false): HTMLElement {
    const fixture = TestBed.createComponent(StageLineComponent);
    fixture.componentRef.setInput('stages', STAGES);
    fixture.componentRef.setInput('filled', filled);
    fixture.componentRef.setInput('ended', ended);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const steps = (host: HTMLElement): HTMLElement[] => Array.from(host.querySelectorAll('li'));

  it('names every stage in order and shows a time only where one is known', () => {
    const items = steps(show(3));

    expect(items.map((item) => item.querySelector('[data-stage-label]')?.textContent?.trim())).toEqual([
      'Accepted',
      'Cooking',
      'On the way',
      'At your door',
    ]);
    expect(items.map((item) => item.querySelector('[data-stage-time]')?.textContent?.trim() ?? null)).toEqual([
      '8:14',
      null,
      '8:35',
      null,
    ]);
  });

  it('marks the current stage for screen readers and says which ones are still to come', () => {
    const items = steps(show(3));

    expect(items.map((item) => item.getAttribute('aria-current'))).toEqual([null, null, 'step', null]);
    expect(items.map((item) => item.textContent?.includes('not yet'))).toEqual([false, false, false, true]);
  });

  it('has no current stage before the first one and after an early end', () => {
    expect(steps(show(0)).some((item) => item.hasAttribute('aria-current'))).toBe(false);
    expect(steps(show(2, true)).some((item) => item.hasAttribute('aria-current'))).toBe(false);
  });

  it('does not promise the later stages of an order that ended early', () => {
    const items = steps(show(2, true));

    expect(items.map((item) => item.textContent?.includes('not reached'))).toEqual([false, false, true, true]);
    expect(items.some((item) => item.textContent?.includes('not yet'))).toBe(false);
  });
});
