import { Component } from '@angular/core';

/** The first load (board 34): grey tickets where the columns will be. */
@Component({
  selector: 'tal-board-skeleton',
  host: { role: 'status' },
  template: `
    <span class="sr-only">Loading the orders</span>
    <div class="skeleton" aria-hidden="true">
      @for (ticket of [1, 2, 3]; track ticket) {
        <div class="skeleton__ticket">
          <div class="skeleton__line h-9 w-2/5"></div>
          <div class="skeleton__line h-5 w-4/5"></div>
          <div class="skeleton__line h-5 w-3/5"></div>
          <div class="skeleton__line mt-8 h-16"></div>
        </div>
      }
    </div>
  `,
  styles: `
    .skeleton {
      display: grid;
      gap: 1rem;
    }

    .skeleton__ticket {
      display: grid;
      gap: 0.875rem;
      border-radius: var(--radius-tal-lg);
      background: var(--color-soft);
      padding: 1.25rem;
    }

    .skeleton__line {
      border-radius: var(--radius-tal-xs);
      background: var(--color-line);
    }

    @media (min-width: 48rem) {
      .skeleton {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (min-width: 64rem) {
      .skeleton {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
  `,
})
export class BoardSkeletonComponent {}
