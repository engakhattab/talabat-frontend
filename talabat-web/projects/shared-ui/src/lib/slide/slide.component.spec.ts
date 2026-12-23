import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SlideComponent } from './slide.component';

/** Test catalogue 19 (specs/008): drag, Enter, or a tap that asks once. jsdom has no layout, so the test gives it one. */
describe('SlideComponent', () => {
  const TRACK = { left: 0, right: 320, width: 320 };
  const THUMB_WIDTH = 78;
  const GAP = 7;
  /** How far the thumb can go: 320 - 78 - 2 × 7. */
  const TRAVEL = 228;

  let fixture: ComponentFixture<SlideComponent>;
  let confirmed: ReturnType<typeof vi.fn<() => void>>;

  function rect(left: number, width: number): DOMRect {
    return new DOMRect(left, 0, width, 58);
  }

  function layOut(rtl = false): void {
    vi.spyOn(button(), 'getBoundingClientRect').mockReturnValue(rect(TRACK.left, TRACK.width));
    const start = rtl ? TRACK.right - GAP - THUMB_WIDTH : TRACK.left + GAP;
    vi.spyOn(thumb(), 'getBoundingClientRect').mockReturnValue(rect(start, THUMB_WIDTH));
  }

  const button = (): HTMLButtonElement => {
    const element = (fixture.nativeElement as HTMLElement).querySelector('button');
    if (!element) throw new Error('the slide has no button');
    return element;
  };
  const thumb = (): HTMLElement => {
    const element = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-slide-thumb]');
    if (!element) throw new Error('the slide has no thumb');
    return element;
  };
  const words = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function pointer(type: string, clientX: number): void {
    thumb().dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, pointerId: 1, isPrimary: true, button: 0 }));
    fixture.detectChanges();
  }

  /** A drag as a browser reports it: the release is followed by a click on the same button. */
  function drag(from: number, to: number): void {
    pointer('pointerdown', from);
    pointer('pointermove', (from + to) / 2);
    pointer('pointermove', to);
    pointer('pointerup', to);
    tap();
  }

  function tap(detail = 1): void {
    button().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    fixture.detectChanges();
  }

  function key(name: string, repeat = false): void {
    button().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, repeat }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    // jsdom has no pointer capture.
    HTMLElement.prototype.setPointerCapture = vi.fn();
    fixture = TestBed.createComponent(SlideComponent);
    confirmed = vi.fn<() => void>();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.componentRef.setInput('label', 'I have the bag');
    fixture.detectChanges();
    layOut();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('confirms once when the thumb is dragged to the end', () => {
    drag(40, 40 + TRAVEL);

    expect(confirmed).toHaveBeenCalledOnce();
  });

  it('does nothing when the thumb is let go halfway', () => {
    drag(40, 40 + TRAVEL / 2);

    expect(confirmed).not.toHaveBeenCalled();
    expect(words()).not.toContain('Tap again');
  });

  it('does nothing when the browser takes the drag away, for example to scroll', () => {
    pointer('pointerdown', 40);
    pointer('pointermove', 40 + TRAVEL);
    pointer('pointercancel', 40 + TRAVEL);

    expect(confirmed).not.toHaveBeenCalled();
  });

  it('still asks after a tap when the browser took a drag away before', () => {
    pointer('pointerdown', 40);
    pointer('pointermove', 40 + TRAVEL / 2);
    pointer('pointercancel', 40 + TRAVEL / 2);

    tap();
    expect(words()).toContain('Tap again to confirm');
  });

  it('still asks after a tap when a halfway drag ended without a click, as on a touch screen', () => {
    vi.useFakeTimers();
    pointer('pointerdown', 40);
    pointer('pointermove', 40 + TRAVEL / 2);
    pointer('pointerup', 40 + TRAVEL / 2);
    vi.advanceTimersByTime(500);
    vi.useRealTimers();

    tap();
    expect(words()).toContain('Tap again to confirm');
  });

  it('is dragged towards the left in a right-to-left page', () => {
    layOut(true);

    drag(280, 280 + TRAVEL);
    expect(confirmed).not.toHaveBeenCalled();

    drag(280, 280 - TRAVEL);
    expect(confirmed).toHaveBeenCalledOnce();
  });

  it('confirms with Enter, and only once while the key is held', () => {
    key('Enter');
    key('Enter', true);

    expect(confirmed).toHaveBeenCalledOnce();
  });

  it('asks once after a tap, and the second tap confirms', () => {
    tap();
    expect(confirmed).not.toHaveBeenCalled();
    expect(words()).toContain('Tap again to confirm');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="status"]')?.textContent).toContain(
      'Tap again to confirm',
    );

    tap();
    expect(confirmed).toHaveBeenCalledOnce();
    expect(words()).not.toContain('Tap again to confirm');
  });

  it('does not take a double tap as the answer to its question', () => {
    tap(1);
    tap(2);

    expect(confirmed).not.toHaveBeenCalled();
    expect(words()).toContain('Tap again to confirm');
  });

  it.each([
    ['Escape', () => key('Escape')],
    ['leaving the slide', () => button().dispatchEvent(new FocusEvent('blur'))],
    // iOS Safari doesn't focus a button that is tapped, so it sends no blur either.
    ['a press anywhere else', () => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))],
  ])('forgets the question after %s', (_how, leave) => {
    tap();
    leave();
    fixture.detectChanges();
    expect(words()).not.toContain('Tap again to confirm');

    tap();
    expect(confirmed).not.toHaveBeenCalled();
  });

  it('cannot be used while it is busy or disabled, and still says why', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-busy')).toBe('true');
    key('Enter');

    fixture.componentRef.setInput('busy', false);
    fixture.componentRef.setInput('disabled', true);
    fixture.componentRef.setInput('label', 'Wait for the bag');
    fixture.detectChanges();
    expect(button().disabled).toBe(true);
    expect(words()).toContain('Wait for the bag');
    key('Enter');

    expect(confirmed).not.toHaveBeenCalled();
  });
});
