import { Component } from '@angular/core';

/** The agent on the scooter, with the food (board 67). Only a drawing, in the Delivery app's own colours for the rider's skin (DESIGN.md §10). */
@Component({
  selector: 'tal-scooter-drawing',
  host: { class: 'pointer-events-none', 'aria-hidden': 'true' },
  template: `
    <svg class="w-full" viewBox="0 0 200 172" focusable="false" stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="102" cy="163" rx="88" ry="7" fill="var(--color-night)" opacity="0.16"></ellipse>
      <g fill="var(--color-ink)">
        <circle cx="46" cy="140" r="22"></circle>
        <circle cx="160" cy="140" r="22"></circle>
      </g>
      <g fill="var(--color-line)">
        <circle cx="46" cy="140" r="9"></circle>
        <circle cx="160" cy="140" r="9"></circle>
      </g>
      <path d="M22 126c0-24 18-34 42-34h30l10 32h26l14-66 12-4 14 76-14 8H66c-2-14-12-20-22-20-12 0-18 6-22 8z" fill="var(--color-hibiscus)"></path>
      <path d="M22 126c0-24 18-34 42-34h10c-24 4-34 14-38 28-8 0-10 4-14 6z" fill="var(--color-hibiscus-deep)"></path>
      <path d="M56 84h48q6 0 6 6v4H56z" fill="var(--color-ink)"></path>
      <path d="m142 60-10-14 16-4" fill="none" stroke="var(--color-ink)" stroke-width="6"></path>
      <circle cx="153" cy="68" r="7" fill="var(--color-saffron)"></circle>
      <rect x="6" y="38" width="54" height="50" rx="7" fill="var(--color-saffron)"></rect>
      <path d="M6 50h54v-5q0-7-7-7H13q-7 0-7 7z" fill="var(--color-saffron-chart)"></path>
      <circle cx="33" cy="68" r="11" fill="none" stroke="var(--color-ink)" stroke-width="6"></circle>
      <path d="M78 88c0-30 4-46 20-46 12 0 18 10 18 24l-2 22z" fill="var(--color-mint)"></path>
      <path d="M84 86h34l8 34h-16l-6-16H88z" fill="var(--color-night-card)"></path>
      <path d="M110 118h22v8h-22z" fill="var(--color-night)"></path>
      <path d="M104 54c8 8 18 6 30-4" fill="none" stroke="var(--color-mint)" stroke-width="11"></path>
      <circle cx="136" cy="49" r="6" fill="var(--tal-rider-skin)"></circle>
      <path d="M98 40h14V30H98z" fill="var(--tal-rider-skin-shade)"></path>
      <circle cx="107" cy="22" r="13" fill="var(--tal-rider-skin)"></circle>
      <path d="M90 24c-2-18 10-24 20-23 10 1 15 9 14 17l-18-2-4 10z" fill="var(--color-hibiscus)"></path>
      <path d="m118 17 12 4-3 4-10-2z" fill="var(--color-ink)"></path>
    </svg>
  `,
})
export class ScooterDrawingComponent {}
