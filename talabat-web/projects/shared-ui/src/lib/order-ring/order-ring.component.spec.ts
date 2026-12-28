import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OrderRingComponent, OrderRingSegments, OrderRingState } from './order-ring.component';

/** Test catalogue 17 (specs/008): the ring as DESIGN.md §5.1 and board 51 define it. */
describe('OrderRingComponent', () => {
  let fixture: ComponentFixture<OrderRingComponent>;

  function show(inputs: {
    readonly filled: OrderRingSegments;
    readonly state?: OrderRingState;
    readonly label?: string;
    readonly size?: number;
  }): void {
    fixture = TestBed.createComponent(OrderRingComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const ring = (): SVGElement => {
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    if (!svg) throw new Error('the ring draws nothing');
    return svg;
  };
  const segments = (kind: 'filled' | 'empty' | 'stuck'): Element[] =>
    Array.from(ring().querySelectorAll(`[data-segment="${kind}"]`));
  const centre = (): string | null => ring().querySelector('[data-centre]')?.getAttribute('data-centre') ?? null;

  it.each([
    [0, 'Sent', null],
    [1, 'Accepted', 'var(--tal-ring-1)'],
    [2, 'Cooking', 'var(--tal-ring-2)'],
    [3, 'On the way', 'var(--tal-ring-3)'],
    [4, 'At your door', 'var(--tal-ring-4)'],
  ] as const)('shows %i filled segments named "%s", all in the colour of that stage', (filled, label, colour) => {
    show({ filled, label });

    expect(segments('filled')).toHaveLength(filled);
    expect(segments('empty')).toHaveLength(4 - filled);
    expect(segments('filled').every((segment) => segment.getAttribute('fill') === colour)).toBe(true);
    expect(ring().getAttribute('role')).toBe('img');
    expect(ring().getAttribute('aria-label')).toBe(label);
  });

  it('tells ready from cooking by its solid centre, at every size', () => {
    show({ filled: 2, label: 'Cooking', size: 120 });
    expect(centre()).toBe('flame');

    for (const size of [120, 34, 20]) {
      show({ filled: 2, state: 'ready', label: 'Ready', size });
      expect(segments('filled')).toHaveLength(2);
      expect(centre()).toBe('solid');
      expect(ring().getAttribute('aria-label')).toBe('Ready');
    }
  });

  it('keeps the segments an ended order reached, in one grey, with a cross', () => {
    show({ filled: 3, state: 'ended', label: 'Not delivered' });

    expect(segments('filled')).toHaveLength(3);
    expect(segments('filled').every((segment) => segment.getAttribute('fill') === 'var(--tal-ring-ended)')).toBe(true);
    expect(centre()).toBe('cross');
    expect(ring().getAttribute('aria-label')).toBe('Not delivered');
  });

  it('shows an empty ring with a cross when nobody knows how far an ended order got', () => {
    show({ filled: 0, state: 'ended', label: 'Cancelled', size: 40 });

    expect(segments('empty')).toHaveLength(4);
    expect(centre()).toBe('cross');
  });

  it.each([0, 2, 3] as const)('shows a problem after %i segments: the next one red and slipped out, with "!"', (filled) => {
    show({ filled, state: 'stuck', label: 'Late by 3 minutes', size: 84 });

    expect(segments('filled')).toHaveLength(filled);
    expect(segments('filled').every((segment) => segment.getAttribute('fill') === 'var(--tal-ring-ended)')).toBe(true);
    expect(segments('stuck')).toHaveLength(1);
    expect(segments('stuck')[0]?.getAttribute('fill')).toBe('var(--tal-ring-stuck)');
    expect(segments('empty')).toHaveLength(3 - filled);
    expect(centre()).toBe('problem');
    expect(ring().getAttribute('role')).toBe('img');
    expect(ring().getAttribute('aria-label')).toBe('Late by 3 minutes');
  });

  it('still shows the red segment when all four were filled', () => {
    show({ filled: 4, state: 'stuck' });

    expect(segments('filled')).toHaveLength(3);
    expect(segments('stuck')).toHaveLength(1);
    expect(segments('empty')).toHaveLength(0);
  });

  it('slips the stuck segment outwards, away from the centre', () => {
    // The first quarter is top right on the page and the third bottom left, whatever the reading direction.
    for (const [filled, right, down] of [
      [0, 1, -1],
      [2, -1, 1],
    ] as const) {
      show({ filled, state: 'stuck' });
      const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(segments('stuck')[0]?.getAttribute('transform') ?? '') ?? [];

      expect(Math.sign(Number(x))).toBe(right);
      expect(Math.sign(Number(y))).toBe(down);
    }
  });

  it('keeps the "!" down to 26 pixels, and the red segment at every size', () => {
    show({ filled: 0, state: 'stuck', size: 26 });
    expect(centre()).toBe('problem');

    show({ filled: 0, state: 'stuck', size: 25 });
    expect(centre()).toBeNull();
    expect(segments('stuck')).toHaveLength(1);
  });

  it('draws the centre picture only where it stays readable', () => {
    show({ filled: 1, label: 'Accepted', size: 56 });
    expect(centre()).toBe('tick');

    show({ filled: 1, label: 'Accepted', size: 55 });
    expect(centre()).toBeNull();

    show({ filled: 1, state: 'ended', label: 'Cancelled', size: 29 });
    expect(centre()).toBeNull();
  });

  it('is hidden from screen readers beside a visible word', () => {
    show({ filled: 2 });

    expect(ring().getAttribute('aria-hidden')).toBe('true');
    expect(ring().hasAttribute('role')).toBe(false);
    expect(ring().hasAttribute('aria-label')).toBe(false);
  });

  it('fills clockwise from the top in a right-to-left page too', () => {
    document.documentElement.dir = 'rtl';
    try {
      show({ filled: 3, label: 'On the way' });
      const turns = segments('filled').map((segment) => segment.getAttribute('transform'));

      expect(turns).toEqual(['rotate(0 60 60)', 'rotate(90 60 60)', 'rotate(180 60 60)']);
      expect(ring().getAttribute('transform')).toBeNull();
    } finally {
      document.documentElement.removeAttribute('dir');
    }
  });

  it('marks only the segments that arrive while the person is looking', () => {
    show({ filled: 1, label: 'Accepted' });
    expect(ring().querySelectorAll('[data-arrived]')).toHaveLength(0);

    fixture.componentRef.setInput('filled', 3);
    fixture.detectChanges();

    expect(segments('filled').map((segment) => segment.hasAttribute('data-arrived'))).toEqual([false, true, true]);
  });
});
