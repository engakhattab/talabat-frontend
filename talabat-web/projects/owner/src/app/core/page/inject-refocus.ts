import { DOCUMENT, DestroyRef, ElementRef, Injector, afterNextRender, inject } from '@angular/core';

interface RefocusOptions {
  /** Takes the keyboard focus also from something that still has it. */
  readonly always?: boolean;
  /** Scrolls there. Otherwise nothing moves, because the next tap may already be on its way. */
  readonly scroll?: boolean;
}

/**
 * For a button that was off while it waited, or that is no longer there, because the keyboard focus is gone with it. The returned function
 * gives it to a part of this component after the next render, or to the page when that part isn't there.
 */
export function injectRefocus(): (selector: string, options?: RefocusOptions) => void {
  const document = inject(DOCUMENT);
  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  return (selector, { always = false, scroll = always } = {}) => {
    // The answer may come after the person has left.
    if (destroyRef.destroyed) return;
    afterNextRender(
      () => {
        const { activeElement, body } = document;
        if (!always && activeElement && activeElement !== body) return;
        const target = host.querySelector<HTMLElement>(selector) ?? document.getElementById('main-content');
        target?.focus({ preventScroll: !scroll });
      },
      { injector },
    );
  };
}
