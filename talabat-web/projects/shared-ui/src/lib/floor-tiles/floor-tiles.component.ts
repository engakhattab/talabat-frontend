import { Component } from '@angular/core';

let nextId = 0;

/**
 * The cement floor tiles of old Cairo flats (DESIGN.md §10): quarter circles that meet to make rings. It fills the
 * positioned box around it, in the text colour that is set on it, and it is hidden from screen readers. Set
 * `--tal-tiles-dot` to give the dots a colour of their own.
 */
@Component({
  selector: 'tal-floor-tiles',
  host: { class: 'tal-floor-tiles', 'aria-hidden': 'true' },
  template: `
    <svg focusable="false">
      <defs>
        <pattern [attr.id]="id" width="78" height="78" patternUnits="userSpaceOnUse" viewBox="0 0 100 100">
          <g fill="none" stroke="currentColor" stroke-width="13.5">
            <circle cx="0" cy="0" r="40"></circle>
            <circle cx="100" cy="0" r="40"></circle>
            <circle cx="0" cy="100" r="40"></circle>
            <circle cx="100" cy="100" r="40"></circle>
          </g>
          <g fill="var(--tal-tiles-dot, currentColor)" opacity="0.6">
            <circle cx="0" cy="0" r="17"></circle>
            <circle cx="100" cy="0" r="17"></circle>
            <circle cx="0" cy="100" r="17"></circle>
            <circle cx="100" cy="100" r="17"></circle>
            <path d="M50 20Q57.5 42.5 80 50 57.5 57.5 50 80 42.5 57.5 20 50 42.5 42.5 50 20z"></path>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" [attr.fill]="'url(#' + id + ')'"></rect>
    </svg>
  `,
})
export class FloorTilesComponent {
  protected readonly id = `tal-floor-tiles-${nextId++}`;
}
