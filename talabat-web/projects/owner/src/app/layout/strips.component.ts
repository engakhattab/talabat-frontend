import { Component, computed, inject } from '@angular/core';
import { formatStageTime } from '@talabat/shared-util';

import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { IconComponent, IconName } from '../ui/icon.component';

interface OwnerStrip {
  readonly tone: 'lost' | 'back';
  readonly icon: IconName;
  readonly heading: string;
  readonly detail: string;
}

/**
 * The strips that stay on every page (board 39, specs/009 D30): one at a time, the most urgent first. For now they tell
 * about the connection. The paused strip and the sound strip come after it, with their own tickets.
 *
 * The region is always there and only its text changes, because a screen reader doesn't announce a new region.
 */
@Component({
  selector: 'tal-strips',
  imports: [IconComponent],
  host: { role: 'status', class: 'block' },
  template: `
    @if (strip(); as strip) {
      <div class="strip" [class.strip--back]="strip.tone === 'back'">
        <tal-icon [name]="strip.icon" />
        <p class="m-0 min-w-0">
          <span class="block text-[1.0625rem] font-semibold">{{ strip.heading }}</span>
          <span class="block text-[0.8125rem]">{{ strip.detail }}</span>
        </p>
      </div>
    }
  `,
  styles: `
    .strip {
      display: flex;
      min-block-size: 4.25rem;
      align-items: center;
      gap: 0.875rem;
      margin: 0.5rem 1rem;
      border-radius: var(--radius-tal-lg);
      background: var(--color-saffron);
      padding: 0.625rem 1.125rem;
    }

    .strip--back {
      background: var(--color-mint);
      color: var(--color-canvas);
    }

    @media (min-width: 48rem) {
      .strip {
        margin: calc(0.75rem + env(safe-area-inset-top)) 1.5rem 0.5rem;
      }
    }
  `,
})
export class StripsComponent {
  private readonly orders = inject(ActiveOrdersStore);

  protected readonly strip = computed<OwnerStrip | null>(() => {
    const since = this.orders.staleSince();
    if (since) {
      return {
        tone: 'lost',
        icon: 'warning',
        heading: `Not up to date since ${formatStageTime(since.toISOString())}`,
        detail: 'Trying again by itself. Call the control room if this lasts.',
      };
    }
    if (this.orders.backAgain()) {
      return { tone: 'back', icon: 'tick', heading: 'Up to date again', detail: 'The board shows everything again' };
    }
    return null;
  });
}
