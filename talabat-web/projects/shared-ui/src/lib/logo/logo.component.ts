import { Component } from '@angular/core';

/**
 * The mark (board 50): the ring is the O of "Otlob". It takes the colour and size of the text around it, so set them on
 * the host: `<tal-logo class="text-3xl text-hibiscus" />`. The dish in the middle is always saffron.
 */
@Component({
  selector: 'tal-logo',
  template: `
    <span class="tal-visually-hidden">Otlob</span>
    <span class="tal-logo" aria-hidden="true">
      <svg class="tal-logo__ring" viewBox="0 0 120 120" fill="currentColor">
        <!-- One segment, turned four times. The gap between them is the cut, so the mark works on any background. -->
        @for (turn of [0, 90, 180, 270]; track turn) {
          <path
            [attr.transform]="'rotate(' + turn + ' 60 60)'"
            d="M63.82 2.13A58 58 0 0 1 117.87 56.05L87.16 41.25A33 33 0 0 0 51.27 28.18Z"
          ></path>
        }
        <circle cx="60" cy="60" r="22" fill="var(--tal-color-dish)"></circle>
      </svg>
      <span class="tal-logo__rest">tlob</span>
    </span>
  `,
})
export class LogoComponent {}
