import { Component, computed, input } from '@angular/core';

/** The line icons of boards 30, 32, 34, 38, 39 and 45, on a 24 × 24 grid. */
const ICONS = {
  back: 'M14.5 5.5 8 12l6.5 6.5',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10.5 21h3',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7v5.3l3.3 2',
  cross: 'm6 6 12 12M18 6 6 18',
  dots: 'M5 12h.1M12 12h.1M19 12h.1',
  flame: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .8-3.5 2-4.5.2 1.5.8 2.3 1.7 2.7C9.8 8.5 10.5 5.5 12 3z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
  plus: 'M12 5v14M5 12h14',
  receipt: 'M5.5 3.5h13v17l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6zM9 8.5h6M9 12.5h6',
  scooter:
    'M9.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM21.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM6 16.5 9.5 9H15l3 7.5M9 12.5h6.5M8 9h3',
  search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4.5 4.5',
  store: 'M4.5 10.5V20h15v-9.5M5 4h14l1.5 5a2.8 2.8 0 0 1-5.6 0 2.9 2.9 0 0 1-5.8 0 2.8 2.8 0 0 1-5.6 0z',
  tick: 'm5 12.5 4.5 4.5L19 7.5',
  warning: 'M12 4 21 20H3zM12 10v4.5M12 17v.3',
} as const;

export type IconName = keyof typeof ICONS;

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
  readonly name = input.required<IconName>();
  readonly size = input(24);

  protected readonly path = computed(() => ICONS[this.name()]);
}
