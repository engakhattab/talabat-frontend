import { Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { PickupAddressResponse } from '@talabat/api-owner';
import { ButtonComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { ActiveOrdersStore } from '../../core/orders/active-orders.store';
import { injectRefocus } from '../../core/page/inject-refocus';
import { IconComponent } from '../../ui/icon.component';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { AboutCardComponent } from './about-card.component';
import { HoursCardComponent } from './hours-card.component';
import { KitchenSettingsStore } from './kitchen-settings.store';
import { PauseCardComponent } from './pause-card.component';

/**
 * Hours (boards 33 and 38, specs/009 D27 and D28): the pause, the hours, the description, and the pickup address to read
 * only. On a phone the pause comes first, because it is the urgent one.
 */
@Component({
  selector: 'tal-hours-page',
  imports: [
    AboutCardComponent,
    ButtonComponent,
    HoursCardComponent,
    IconComponent,
    PauseCardComponent,
    StateDiscComponent,
    StatePanelComponent,
  ],
  template: `
    <h1 class="title tal-display" tabindex="-1">Hours</h1>
    @if (kitchens.detailsUnreadable()) {
      <div class="flex flex-1 flex-col" role="alert">
        <tal-state-panel heading="We couldn’t load your hours" detail="Check your connection and try again.">
          <tal-state-disc panel-picture icon="clock" />
          <tal-button class="mt-2" size="lg" (pressed)="retry()">Try again</tal-button>
        </tal-state-panel>
      </div>
    } @else if (kitchens.details(); as kitchen) {
      <div class="hours" [class.hours--old]="stale()">
        @if (settings.missed(); as missed) {
          <p class="missed" role="alert"><tal-icon name="warning" [size]="20" /><span>{{ missed }}</span></p>
        }
        <div class="column column--side">
          <tal-pause-card class="card pause" [stale]="stale()" />
          <section class="card pickup">
            <h2 class="m-0 text-[1.0625rem] font-semibold">Agents collect from</h2>
            <p class="m-0 mt-1.5 wrap-anywhere"><bdi>{{ address(kitchen.pickupAddress) }}</bdi></p>
            <p class="m-0 mt-1 text-[0.8125rem] text-muted-ink">Only the control room can change it.</p>
          </section>
        </div>
        <div class="column">
          <tal-hours-card class="card" [kitchen]="kitchen" [stale]="stale()" />
          <tal-about-card class="card" [kitchen]="kitchen" [stale]="stale()" />
        </div>
      </div>
    } @else {
      <div class="hours" role="status">
        <span class="sr-only">Loading your hours</span>
        @for (column of [1, 2]; track column) {
          <div class="column" [class.column--side]="$first" aria-hidden="true">
            @for (card of [1, 2]; track card) {
              <div class="card grid content-start gap-3">
                <div class="h-5 w-2/5 rounded-tal-xs bg-line"></div>
                <div class="h-14 rounded-tal-md bg-soft"></div>
              </div>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    /* On a phone the tabs say it (board 38). */
    .title {
      position: absolute;
      overflow: hidden;
      inline-size: 1px;
      block-size: 1px;
      margin: 0;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    /* Reaches the edges of a phone. */
    .hours {
      display: grid;
      flex: 1;
      align-content: start;
      gap: 1rem;
      margin: 0 -1rem -1.5rem;
      background: var(--color-soft);
      padding: 1rem;
    }

    .hours--old {
      filter: grayscale(1);
    }

    /* One column: the cards of both, with the pause first and the address, which nobody can change, last. */
    .column {
      display: contents;
    }

    .pause {
      order: -1;
    }

    .pickup {
      order: 1;
    }

    .card {
      min-inline-size: 0;
      border-radius: var(--radius-tal-lg);
      background: var(--color-canvas);
      box-shadow: var(--shadow-tal-sm);
      padding: 1.125rem;
    }

    .missed {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      order: -2;
      margin: 0;
      border-radius: var(--radius-tal-md);
      background: var(--color-hibiscus-tint);
      padding: 0.75rem 1rem;
      color: var(--color-hibiscus);
      font-weight: 600;
    }

    @media (min-width: 48rem) {
      .title {
        position: static;
        overflow: visible;
        inline-size: auto;
        block-size: auto;
        margin-block-end: 1.25rem;
        clip-path: none;
        font-size: 2.125rem;
      }

      .hours {
        margin: 0;
        background: transparent;
        padding: 0;
      }

      .card {
        padding: 1.25rem 1.375rem;
      }
    }

    /* Two columns, each as high as its own cards. */
    @media (min-width: 64rem) {
      .hours {
        grid-template-columns: minmax(0, 1fr) 20.5rem;
        column-gap: 1.25rem;
      }

      .missed {
        grid-column: 1 / -1;
      }

      .column {
        display: grid;
        min-inline-size: 0;
        align-content: start;
        gap: 1rem;
      }

      .column--side {
        order: 1;
      }
    }
  `,
})
export class HoursPage {
  protected readonly kitchens = inject(KitchenStore);
  protected readonly settings = inject(KitchenSettingsStore);
  private readonly orders = inject(ActiveOrdersStore);
  private readonly refocus = injectRefocus();

  /** The connection is lost: what was read last stays, and nothing can be pressed (D31). */
  protected readonly stale = computed(() => this.orders.staleSince() !== null);

  constructor() {
    // On every visit, and for another kitchen.
    effect(() => {
      this.kitchens.activeId();
      untracked(() => void this.kitchens.read());
    });
    inject(DestroyRef).onDestroy(() => {
      this.settings.forgetMissed();
      this.kitchens.forgetFailedSwitch();
    });
  }

  protected async retry(): Promise<void> {
    await this.kitchens.read();
    this.refocus('h1');
  }

  protected address({ buildingNumber, street, city, floor }: PickupAddressResponse): string {
    return [`${buildingNumber} ${street}`, floor && `floor ${floor}`, city].filter(Boolean).join(', ');
  }
}
