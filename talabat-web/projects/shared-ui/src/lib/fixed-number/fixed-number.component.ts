import { Component, computed, input } from '@angular/core';

/** A decimal digit of any script, so Arabic digits get their cells too. */
const DIGIT = /\p{Nd}/u;

/**
 * A number whose digits all have the same width (DESIGN.md §3.1), for a timer or a column. The font has no such digits,
 * so each one gets its own cell. Separate cells would swap places in a right-to-left text and be read one by one, so
 * the number is always left-to-right, and screen readers get it as one hidden text.
 *
 * Pass it ready to show, such as "9:52": it formats nothing.
 */
@Component({
  selector: 'tal-fixed-number',
  host: { dir: 'ltr' },
  template: `
    <span class="tal-visually-hidden">{{ value() }}</span>
    <span aria-hidden="true">@for (sign of signs(); track $index) {@if (sign.isDigit) {<span class="tal-fixed-number__digit" data-digit>{{ sign.text }}</span>} @else {{{ sign.text }}}}</span>
  `,
})
export class FixedNumberComponent {
  readonly value = input.required<string | number>();

  protected readonly signs = computed(() =>
    Array.from(String(this.value()), (text) => ({ text, isDigit: DIGIT.test(text) })),
  );
}
