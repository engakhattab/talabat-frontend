import { Component, input, output } from '@angular/core';

import { ButtonComponent } from '../button/button.component';

/**
 * Nothing to show: a drawing, one sentence and one action (DESIGN.md §5.3). The drawing is an empty dish cover; a
 * screen with a better picture projects its own: `<svg state-drawing aria-hidden="true">…</svg>`.
 */
@Component({
  selector: 'tal-empty-state',
  imports: [ButtonComponent],
  template: `
    <section class="tal-state tal-state--empty">
      <div class="tal-state__drawing">
        <ng-content select="[state-drawing]">
          <svg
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
            <path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 11V8.5M10 8h4"></path>
          </svg>
        </ng-content>
      </div>
      <h2 class="tal-display">{{ title() }}</h2>
      @if (description()) {
        <p>{{ description() }}</p>
      }
      @if (actionLabel()) {
        <tal-button variant="secondary" (pressed)="action.emit()">{{ actionLabel() }}</tal-button>
      }
    </section>
  `,
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly actionLabel = input<string | null>(null);

  readonly action = output<void>();
}
