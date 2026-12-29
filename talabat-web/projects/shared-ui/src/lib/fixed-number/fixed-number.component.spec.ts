import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FixedNumberComponent } from './fixed-number.component';

/** Test catalogue 6 (specs/009): the fixed-width digits of DESIGN.md §3.1. */
describe('FixedNumberComponent', () => {
  let fixture: ComponentFixture<FixedNumberComponent>;

  function show(value: string | number): void {
    fixture = TestBed.createComponent(FixedNumberComponent);
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  /** What a screen reader reads: the text without the parts that are hidden from it. */
  const spoken = (): string => {
    const copy = host().cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    return copy.textContent.trim();
  };
  const drawn = (): HTMLElement => {
    const cells = host().querySelector<HTMLElement>('[aria-hidden="true"]');
    if (!cells) throw new Error('no number is drawn');
    return cells;
  };
  const digits = (): (string | null)[] =>
    Array.from(drawn().querySelectorAll('[data-digit]')).map((cell) => cell.textContent);

  it('is read as one number', () => {
    show('9:52');

    expect(spoken()).toBe('9:52');
  });

  it('gives each digit its own cell and leaves the other signs as they are', () => {
    show('9:52');
    expect(digits()).toEqual(['9', '5', '2']);
    expect(drawn().textContent).toBe('9:52');

    show(1250);
    expect(digits()).toEqual(['1', '2', '5', '0']);
    expect(spoken()).toBe('1250');

    show('٩:٥٢');
    expect(digits()).toEqual(['٩', '٥', '٢']);
  });

  it('stays left-to-right inside a right-to-left page', () => {
    document.documentElement.dir = 'rtl';
    try {
      show('0:08');

      expect(drawn().closest('[dir]')?.getAttribute('dir')).toBe('ltr');
      expect(drawn().textContent).toBe('0:08');
    } finally {
      document.documentElement.removeAttribute('dir');
    }
  });

  it('follows its value', () => {
    show('0:10');
    fixture.componentRef.setInput('value', '0:09');
    fixture.detectChanges();

    expect(spoken()).toBe('0:09');
    expect(drawn().textContent).toBe('0:09');
  });
});
