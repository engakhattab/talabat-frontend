import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { OwnerOrderHistoryResponse, OwnerOrderResponse, RestaurantsApiService } from '@talabat/api-owner';
import { ButtonComponent, StatusChipComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { ActiveOrdersStore } from '../../core/orders/active-orders.store';
import { WaitingOrders } from '../../core/orders/waiting-orders';
import { injectRefocus } from '../../core/page/inject-refocus';
import { createLatestRead } from '../../core/reading/latest-read';
import { AdaptiveDialog } from '../../core/windows/adaptive-dialog';
import { IconComponent } from '../../ui/icon.component';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { PastOrderDialogComponent } from './past-order-dialog.component';
import { pastOrderWords } from './past-order-words';
import { placedAt } from './placed-at';

const PAGE_SIZE = 20;

type Direction = 'newer' | 'older';

/**
 * Past orders (boards 33, 38 and 39, specs/009 D29): twenty a page, the newest first, as the server sends them. A page that
 * is on the screen stays until the next one has arrived. An order opens in a window, from what the page already knows.
 */
@Component({
  selector: 'tal-history-page',
  imports: [ButtonComponent, IconComponent, MoneyPipe, StateDiscComponent, StatePanelComponent, StatusChipComponent],
  template: `
    <h1 class="title tal-display" tabindex="-1">Past orders</h1>
    @if (shown(); as shown) {
      @if (shown.totalCount === 0) {
        <tal-state-panel heading="No past orders yet" detail="An order comes here when it leaves the board.">
          <tal-state-disc panel-picture icon="list" tone="quiet" />
        </tal-state-panel>
      } @else {
        <ul class="orders" [class.orders--old]="stale()">
          @for (row of rows(); track row.order.id) {
            <li>
              <button type="button" class="order" aria-haspopup="dialog" (click)="open(row.order)">
                <span class="order__number"><span class="sr-only">Order </span>{{ row.order.id }}</span>
                <span class="order__who">
                  <span class="block text-[1.0625rem] font-semibold">{{ row.order.customerFirstName }}</span>
                  <span class="block text-[0.8125rem] text-muted-ink">{{ row.placed }}</span>
                </span>
                <tal-status-chip class="order__tag" [label]="row.words.tag" [tone]="row.words.tone" />
                <span class="order__detail">{{ row.words.detail }}</span>
                <span class="order__total">{{ { amount: row.order.total, currency: 'EGP' } | talMoney }}</span>
                <tal-icon class="order__more" name="back" [size]="20" />
              </button>
            </li>
          }
        </ul>
        <div class="pages">
          <p class="m-0 text-muted-ink" role="status"><bdi>{{ range() }}</bdi></p>
          @if (failed()) {
            <p class="pages__problem" role="alert">That didn’t go through. Try again.</p>
          }
          <div class="flex gap-2">
            <tal-button
              data-turn="newer"
              variant="secondary"
              [busy]="turning() === 'newer'"
              [disabled]="stale() || turning() !== null || shown.page <= 1"
              (pressed)="turn('newer')"
              >Newer</tal-button
            >
            <tal-button
              data-turn="older"
              variant="secondary"
              [busy]="turning() === 'older'"
              [disabled]="stale() || turning() !== null || shown.page * shown.pageSize >= shown.totalCount"
              (pressed)="turn('older')"
              >Older</tal-button
            >
          </div>
        </div>
      }
    } @else if (failed()) {
      <div class="flex flex-1 flex-col" role="alert">
        <tal-state-panel heading="We couldn’t load the past orders" detail="Check your connection and try again.">
          <tal-state-disc panel-picture icon="list" />
          <tal-button class="mt-2" size="lg" (pressed)="retry()">Try again</tal-button>
        </tal-state-panel>
      </div>
    } @else {
      <div role="status">
        <span class="sr-only">Loading the past orders</span>
        <div class="orders" aria-hidden="true">
          @for (row of [1, 2, 3, 4, 5, 6]; track row) {
            <div class="my-3 h-14 rounded-tal-md bg-soft"></div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .title {
      margin: 0;
      font-size: 2.125rem;
    }

    .orders--old {
      filter: grayscale(1);
    }

    .orders > li {
      border-block-end: 1px solid var(--color-line);
    }

    .order {
      display: grid;
      inline-size: 100%;
      min-block-size: 5.75rem;
      grid-template: 'number who total' auto 'number tag more' auto / minmax(2.125rem, auto) minmax(0, 1fr) auto;
      align-content: center;
      align-items: center;
      gap: 0.375rem 0.75rem;
      border-radius: var(--radius-tal-sm);
      padding-block: 0.5rem;
      text-align: start;
      overflow-wrap: anywhere;
      cursor: pointer;
    }

    .order:hover {
      background: var(--color-soft);
    }

    .order__number {
      grid-area: number;
      font-size: 1.1875rem;
      font-weight: 700;
    }

    .order__who {
      grid-area: who;
    }

    .order__tag {
      grid-area: tag;
    }

    /* A phone has no room for it. The window says it. */
    .order__detail {
      display: none;
      grid-area: detail;
      font-size: 0.8125rem;
    }

    .order__total {
      grid-area: total;
      font-weight: 700;
      text-align: end;
      white-space: nowrap;
    }

    /* The arrow of the way back, turned: this one points at what opens. */
    .order__more {
      grid-area: more;
      justify-self: end;
      color: var(--color-muted-ink);
    }

    .order__more:dir(ltr) {
      transform: scaleX(-1);
    }

    /* Above the tabs, so the pages are in reach of the thumb (board 38). */
    .pages {
      position: sticky;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.25rem 0.75rem;
      inset-block-end: calc(var(--tal-touch-target) + 0.75rem + 1px + env(safe-area-inset-bottom));
      margin: auto -1rem -1.5rem;
      border-block-start: 1px solid var(--color-line);
      background: var(--color-canvas);
      padding: 0.625rem 1rem;
    }

    .pages__problem {
      order: 1;
      flex: 1 0 100%;
      margin: 0;
      color: var(--color-hibiscus);
      font-weight: 600;
    }

    /* On a very low screen the orders need the room. */
    @media (height < 30rem) {
      .pages {
        position: static;
      }
    }

    @media (min-width: 48rem) {
      .title {
        margin-block-end: 1.125rem;
      }

      .orders {
        border-radius: var(--radius-tal-lg);
        background: var(--color-canvas);
        box-shadow: var(--shadow-tal-sm);
        padding-inline: 1.25rem;
      }

      .orders > li:last-child {
        border: 0;
      }

      .order {
        min-block-size: 4.5rem;
        grid-template: 'number who tag detail total' auto / 2.75rem minmax(0, 1.2fr) minmax(0, 1.1fr) minmax(0, 1.1fr) minmax(6.5rem, auto);
        column-gap: 1rem;
      }

      .order__detail {
        display: block;
      }

      .order__more {
        display: none;
      }

      .pages {
        position: static;
        margin: 0;
        border: 0;
        background: transparent;
        padding: 1rem 0.25rem 0;
      }

      .pages__problem {
        order: 0;
        flex: 1;
        text-align: end;
      }
    }
  `,
})
export class HistoryPage {
  private readonly api = inject(RestaurantsApiService);
  private readonly kitchens = inject(KitchenStore);
  private readonly dialogs = inject(AdaptiveDialog);
  private readonly reads = createLatestRead();
  private readonly refocus = injectRefocus();

  /** The page on the screen. Null until the first one of this kitchen has arrived. */
  protected readonly shown = signal<OwnerOrderHistoryResponse | null>(null);
  protected readonly failed = signal(false);
  /** The button that waits for its page. */
  protected readonly turning = signal<Direction | null>(null);
  /** The connection is lost: the page stays and can't be turned (D31). */
  private readonly orders = inject(ActiveOrdersStore);
  protected readonly stale = this.orders.stale;

  /** Midnight, when it comes, turns "Today" into "Yesterday" on a page that stays open. */
  private readonly clock = inject(WaitingOrders).now;
  private readonly today = computed(() => new Date(this.clock()).toDateString());
  protected readonly rows = computed(() => {
    const now = new Date(this.today());
    return (this.shown()?.items ?? []).map((order) => ({
      order,
      words: pastOrderWords(order),
      placed: placedAt(order.placedAt, now),
    }));
  });
  protected readonly range = computed(() => {
    const shown = this.shown();
    if (!shown) return '';
    const before = (shown.page - 1) * shown.pageSize;
    return `${before + 1} to ${before + shown.items.length} of ${shown.totalCount}`;
  });

  constructor() {
    // Another kitchen starts at its own first page.
    effect((onCleanup) => {
      this.kitchens.activeId();
      untracked(() => {
        this.shown.set(null);
        this.turning.set(null);
        void this.read(1);
      });
      onCleanup(() => this.reads.stop());
    });
    // The connection is back. A page that is just being turned reads itself.
    let reconnectsBefore = untracked(this.orders.reconnects);
    effect(() => {
      const reconnects = this.orders.reconnects();
      if (reconnects === reconnectsBefore) return;
      reconnectsBefore = reconnects;
      untracked(() => {
        if (this.turning() === null) void this.read(this.shown()?.page ?? 1);
      });
    });
  }

  protected async turn(direction: Direction): Promise<void> {
    const page = this.shown()?.page;
    if (page === undefined || this.turning() !== null) return;
    this.turning.set(direction);
    await this.read(direction === 'older' ? page + 1 : page - 1);
    this.turning.set(null);
    // The new page starts at its top. After a failure the button is still the next thing to press.
    if (this.failed()) this.refocus(`[data-turn="${direction}"] button`);
    else this.refocus('h1', { scroll: true });
  }

  protected async retry(): Promise<void> {
    await this.read(1);
    this.refocus('h1');
  }

  protected open(order: OwnerOrderResponse): void {
    this.dialogs.open(PastOrderDialogComponent, { ariaLabel: `Order ${order.id}`, data: order });
  }

  private read(page: number): Promise<void> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null) return Promise.resolve();
    this.failed.set(false);
    return this.reads.start(this.api.getOrderHistory({ restaurantId, page, pageSize: PAGE_SIZE }), {
      next: (history) => this.shown.set(history),
      error: () => this.failed.set(true),
    });
  }
}
