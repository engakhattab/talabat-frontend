import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { OrderFulfillmentStatus, OwnerActiveOrderResponse } from '@talabat/api-owner';
import { ButtonComponent } from '@talabat/shared-ui';

import { ActiveOrdersStore } from '../../core/orders/active-orders.store';
import { OrderStep } from '../../core/orders/order-step';
import { RefusalStep } from '../../core/orders/refusal-step';
import { TicketRequest } from '../../core/orders/ticket-request';
import { WaitingOrders } from '../../core/orders/waiting-orders';
import { keepScreenOn } from '../../core/screen/keep-screen-on';
import { AdaptiveDialog } from '../../core/windows/adaptive-dialog';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { BoardSkeletonComponent } from './board-skeleton.component';
import { isAgentHere } from './is-agent-here';
import { OrderTicketComponent } from './order-ticket.component';
import { OvertakenDialogComponent } from './overtaken-dialog.component';
import { QuietBoardComponent } from './quiet-board.component';
import { RefusalDialogComponent } from './refusal-dialog.component';
import { RefusalRequest } from './refusal-request';

/** The columns of the board (specs/009 D13). `short` is the name in the switcher of a phone. */
const COLUMNS = [
  { key: 'new', name: 'New', short: 'New', statuses: ['AwaitingRestaurant'] },
  { key: 'kitchen', name: 'In the kitchen', short: 'Kitchen', statuses: ['Accepted', 'Preparing'] },
  { key: 'counter', name: 'On the counter', short: 'Counter', statuses: ['ReadyForPickup'] },
] as const satisfies readonly {
  readonly key: string;
  readonly name: string;
  readonly short: string;
  readonly statuses: readonly OrderFulfillmentStatus[];
}[];
/** The one button of a message that fills the page: Try again, or Start taking orders. */
const MESSAGE_BUTTON = 'tal-state-panel button';
/** How long the line stands around the ticket after "Show" (board 46). */
const POINTED_MS = 2000;

type ColumnKey = (typeof COLUMNS)[number]['key'];

/**
 * The order board (boards 30, 31, 34, 38 and 46, specs/009 D13 to D18). From 1024px it has three columns; below that one, with a
 * switcher. All three are always in the page and the stylesheet hides two, so turning a tablet keeps everything.
 */
@Component({
  selector: 'tal-orders-page',
  imports: [
    BoardSkeletonComponent,
    ButtonComponent,
    OrderTicketComponent,
    QuietBoardComponent,
    StateDiscComponent,
    StatePanelComponent,
  ],
  template: `
    <h1 class="sr-only" tabindex="-1">Orders</h1>
    @if (store.unreadable()) {
      <div class="flex flex-1 flex-col" role="alert">
        <tal-state-panel heading="We couldn’t load your orders" detail="Check your connection and try again.">
          <tal-state-disc panel-picture icon="receipt" />
          <tal-button class="mt-2" size="lg" [busy]="retrying()" (pressed)="retry()">Try again</tal-button>
        </tal-state-panel>
      </div>
    } @else if (store.orders() === null) {
      <tal-board-skeleton />
    } @else if (store.orders()?.length === 0) {
      <tal-quiet-board [off]="store.staleSince() !== null" (tried)="focusOn(messageButton)" />
    } @else {
      <div class="switcher" role="group" aria-label="Columns">
        @for (column of columns(); track column.key) {
          <button
            type="button"
            class="switcher__choice"
            [attr.data-column]="column.key"
            [attr.aria-pressed]="column.key === shown()"
            (click)="shown.set(column.key)"
          >
            <span class="switcher__short">{{ column.short }}</span>
            <span class="switcher__name">{{ column.name }}</span>
            {{ column.orders.length }}
          </button>
        }
      </div>
      <div class="board">
        @for (column of columns(); track column.key) {
          <section
            class="column"
            [class.column--shown]="column.key === shown()"
            [attr.data-column]="column.key"
            [attr.aria-labelledby]="'column-' + column.key"
          >
            <div class="column__head">
              <h2 [id]="'column-' + column.key" class="tal-display m-0 text-[1.4375rem]">{{ column.name }}</h2>
              <span class="text-xl font-bold">{{ column.orders.length }}</span>
            </div>
            <ul class="column__tickets">
              @for (order of column.orders; track order.id) {
                <li>
                  <tal-order-ticket
                    [order]="order"
                    [now]="now()"
                    [filled]="column.key === 'new' || order.id === filledId()"
                    [busy]="store.running().has(order.id)"
                    [failed]="store.failedOrders().has(order.id)"
                    [off]="store.staleSince() !== null"
                    [pointed]="column.key === 'new' && order.id === pointedId()"
                    (step)="take(order, $event)"
                    (refusal)="refuse(order, $event)"
                  />
                </li>
              }
            </ul>
          </section>
        }
      </div>
    }
  `,
  styles: `
    .switcher {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.25rem;
      margin-block-end: 0.75rem;
      border-radius: var(--radius-tal-lg);
      background: var(--color-soft);
      padding: 0.3125rem;
    }

    .switcher__choice {
      min-block-size: var(--tal-touch-target);
      border-radius: var(--radius-tal-md);
      font-weight: 600;
      cursor: pointer;
    }

    .switcher__choice[aria-pressed='true'] {
      background: var(--color-aubergine);
      color: var(--color-canvas);
    }

    .switcher__choice[aria-pressed='true'][data-column='kitchen'] {
      background: var(--color-saffron);
      color: var(--color-ink);
    }

    .switcher__choice[aria-pressed='true'][data-column='counter'] {
      background: var(--color-nile);
    }

    .switcher__name {
      display: none;
    }

    .board {
      display: grid;
      flex: 1;
      gap: 1rem;
    }

    /* The colour of the column is the canvas of its tickets, so their notches show it. */
    .column {
      --tal-color-canvas: var(--color-aubergine-tint);
      display: none;
      min-inline-size: 0;
      border-radius: var(--radius-tal-xl);
      background: var(--tal-color-canvas);
      padding: 0.625rem;
    }

    .column[data-column='kitchen'] {
      --tal-color-canvas: var(--color-saffron-tint);
    }

    .column[data-column='counter'] {
      --tal-color-canvas: var(--color-nile-tint);
    }

    .column--shown {
      display: block;
    }

    /* Below 1024px the switcher says the name and the number. */
    .column__head {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.25rem 0.625rem 0.75rem;
    }

    .column__tickets {
      display: grid;
      align-items: start;
      gap: 1rem;
    }

    @media (min-width: 48rem) {
      .switcher__short {
        display: none;
      }

      .switcher__name {
        display: inline;
      }

      .column__tickets {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (min-width: 64rem) {
      .switcher {
        display: none;
      }

      .board {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .column {
        display: block;
      }

      .column__head {
        display: flex;
      }

      .column__tickets {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class OrdersPage {
  protected readonly store = inject(ActiveOrdersStore);
  private readonly ticketRequest = inject(TicketRequest);
  private readonly dialogs = inject(AdaptiveDialog);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly messageButton = MESSAGE_BUTTON;
  protected readonly now = inject(WaitingOrders).now;
  protected readonly retrying = signal(false);
  /** The column a narrow screen shows. */
  protected readonly shown = signal<ColumnKey>('new');
  /** The ticket that "Show" points at now. */
  protected readonly pointedId = signal<number | null>(null);
  private pointedTimer: ReturnType<typeof setTimeout> | undefined;

  /** The server sends the oldest first, and the board keeps that order. */
  protected readonly columns = computed(() => {
    const orders = this.store.orders() ?? [];
    return COLUMNS.map(({ statuses, ...column }) => ({
      ...column,
      orders: orders.filter((order) => statuses.some((status) => status === order.fulfillmentStatus)),
    }));
  });

  /** The ticket of the kitchen that comes first: its agent waits, or it has been cooking the longest (D17). */
  protected readonly filledId = computed(() => {
    const kitchen = this.columns().find((column) => column.key === 'kitchen')?.orders ?? [];
    const first = kitchen.find(isAgentHere) ?? kitchen.find((order) => order.fulfillmentStatus === 'Preparing');
    return first?.id ?? null;
  });

  constructor() {
    keepScreenOn();
    this.destroyRef.onDestroy(() => clearTimeout(this.pointedTimer));
    effect(() => {
      const orderId = this.ticketRequest.orderId();
      if (orderId === null || this.store.orders() === null) return;
      untracked(() => this.showTicket(orderId));
    });
  }

  protected async take(order: OwnerActiveOrderResponse, step: OrderStep): Promise<void> {
    const overtaken = await this.store.take(order, step);
    // Also when the person has left the page: they still believe that the step worked.
    if (overtaken) this.dialogs.open(OvertakenDialogComponent, { ariaLabel: 'Someone was faster', data: overtaken });
    else this.focusOn(`#order-${order.id}`);
  }

  protected refuse(order: OwnerActiveOrderResponse, step: RefusalStep): void {
    const data: RefusalRequest = { order, step };
    this.dialogs
      .open(RefusalDialogComponent, { ariaLabel: `Order ${order.id}`, data })
      .closed.subscribe(() => this.focusOn(`#order-${order.id}`));
  }

  /** "Show" on the order bar (D19): New, at this ticket, with a line around it (board 46). */
  private showTicket(orderId: number): void {
    this.ticketRequest.done();
    this.shown.set('new');
    afterNextRender(
      () => {
        const heading = this.host.nativeElement.querySelector<HTMLElement>(`#order-${orderId}`);
        heading?.focus({ preventScroll: true });
        heading?.closest('article')?.scrollIntoView?.({ block: 'center' });
        if (heading) this.pointAt(orderId);
      },
      { injector: this.injector },
    );
  }

  /** Another tap starts the time again. The stylesheet of the ticket fades the line. */
  private pointAt(orderId: number): void {
    clearTimeout(this.pointedTimer);
    this.pointedId.set(orderId);
    this.pointedTimer = setTimeout(() => this.pointedId.set(null), POINTED_MS);
  }

  protected async retry(): Promise<void> {
    this.retrying.set(true);
    await this.store.read();
    this.retrying.set(false);
    this.focusOn(MESSAGE_BUTTON);
  }

  /**
   * The pressed button was busy or left with its ticket or its message, and the keyboard focus with it. Nothing scrolls,
   * because the next tap may already be on its way. What is gone or in a hidden column can't take it, so the page does.
   */
  protected focusOn(selector: string): void {
    // A step may end after the person has left the page.
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        const { activeElement, body } = document;
        if (activeElement && activeElement !== body) return;
        const page = this.host.nativeElement;
        page.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
        if (document.activeElement === body) page.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
}
