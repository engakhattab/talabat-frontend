import { Component, computed, input } from '@angular/core';

/** The line icons of boards 66 and 67, on a 24 × 24 grid. */
const ICONS = {
  back: 'm15 5-7 7 7 7',
  bag: 'M5 8h14l1 12.5H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1',
  bike: 'M9.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM21.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM6 16.5 9.5 9H15l3 7.5M9 12.5h6.5M8 9h3',
  cash: 'M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM6 9.5v5M18 9.5v5',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7v5.3l3.3 2',
  cross: 'm6 6 12 12M18 6 6 18',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1',
  lock: 'M6.5 10.5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 10.5V8a4 4 0 0 1 8 0v2.5',
  map: 'M12 3.5 19 20l-7-3.5L5 20z',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
  phone:
    'M6 3.5h3.2l1.5 4.3-2 1.7a12 12 0 0 0 5.8 5.8l1.7-2 4.3 1.5V18a2.5 2.5 0 0 1-2.7 2.5C10.5 20 4 13.5 3.5 6.2A2.5 2.5 0 0 1 6 3.5z',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  plus: 'M12 5v14M5 12h14',
  tick: 'm5 12.5 4.5 4.5L19 7.5',
  warning: 'M12 4 21 20H3zM12 10v4.5M12 17v.3',
} as const;

/** A line icon beside a word. It says nothing itself, so screen readers never hear it. */
@Component({
  selector: 'tal-icon',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
    >
      <path [attr.d]="path()"></path>
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<keyof typeof ICONS>();
  readonly size = input(24);

  protected readonly path = computed(() => ICONS[this.name()]);
}
