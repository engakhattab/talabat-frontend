import { Component, input, output } from '@angular/core';

import { ButtonComponent } from '../button/button.component';

@Component({
  selector: 'tal-error-state',
  imports: [ButtonComponent],
  template: `
    <section class="tal-state tal-state--error" role="alert">
      <svg
        class="tal-state__drawing"
        width="48"
        height="48"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 4 21 20H3zM12 10v4.5M12 17v.3"></path>
      </svg>
      <h2 class="tal-display">{{ title() }}</h2>
      @if (description()) {
        <p>{{ description() }}</p>
      }
      @if (retryLabel()) {
        <tal-button variant="secondary" (pressed)="retry.emit()">{{ retryLabel() }}</tal-button>
      }
    </section>
  `,
})
export class ErrorStateComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly retryLabel = input<string | null>('Try again');

  readonly retry = output<void>();
}
