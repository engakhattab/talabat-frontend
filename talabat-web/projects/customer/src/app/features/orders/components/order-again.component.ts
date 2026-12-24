import { DOCUMENT, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { CatalogApiService } from '@talabat/api-customer';
import { firstValueFrom } from 'rxjs';

import { closedSentence } from '../../../core/kitchen/closed-sentence';
import { OrderAgainStore, OrderToRepeat } from '../../../core/order-again/order-again.store';

/**
 * "Order this again" on the page of an order (board 63). It asks once whether the kitchen is open, and is off with the
 * reason while it isn't. The tap itself reads today's menu again.
 */
@Component({
  selector: 'tal-order-again',
  host: { class: 'block' },
  template: `
    <button
      type="button"
      class="tal-button tal-button--size-lg w-full gap-2.5"
      [class]="closed() ? 'cursor-not-allowed border-line bg-soft text-muted-ink' : 'tal-button--primary'"
      [attr.aria-disabled]="closed() || isRunning() ? 'true' : null"
      [attr.aria-describedby]="closed() ? 'order-again-note' : null"
      (click)="start()"
    >
      @if (isRunning()) {
        <span class="tal-button__spinner" aria-hidden="true"></span>
      } @else {
        <svg
          class="size-5.5 flex-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"></path>
        </svg>
      }
      Order this again
    </button>
    <div class="mt-2.5 text-center text-[0.8125rem] break-words" role="status">
      @if (closed(); as why) {
        <p id="order-again-note" class="m-0 text-muted-ink">{{ why }}</p>
      } @else if (problem(); as news) {
        <p class="m-0">
          <b class="block font-semibold">{{ news.title }}</b>
          {{ news.detail }}
        </p>
      } @else {
        <p class="m-0 text-muted-ink">We check today’s menu and prices first.</p>
      }
    </div>
  `,
})
export class OrderAgainComponent {
  private readonly catalog = inject(CatalogApiService);
  private readonly document = inject(DOCUMENT);
  private readonly store = inject(OrderAgainStore);

  readonly order = input.required<OrderToRepeat>();

  private readonly restaurantId = computed(() => this.order().restaurantId);
  /** The reason, or `null` while the kitchen is open or nobody knows. */
  protected readonly closed = signal<string | null>(null);
  protected readonly isRunning = computed(() => this.store.running() !== null);
  protected readonly problem = computed(() => {
    const problem = this.store.problem();
    return problem?.orderId === this.order().id ? problem : null;
  });
  private question = 0;

  constructor() {
    effect(() => {
      const restaurantId = this.restaurantId();
      untracked(() => void this.look(restaurantId));
    });
    // The kitchen may have opened or closed while the page was in the background.
    const lookAgain = (): void => {
      if (!this.document.hidden) void this.look(this.restaurantId());
    };
    this.document.addEventListener('visibilitychange', lookAgain);
    inject(DestroyRef).onDestroy(() => {
      this.question += 1;
      this.document.removeEventListener('visibilitychange', lookAgain);
    });
  }

  protected async start(): Promise<void> {
    if (this.isRunning()) return;
    // It may have opened since.
    if (this.closed()) await this.look(this.restaurantId());
    if (this.closed()) return;
    await this.store.start(this.order());
    // The tap may have found out that the kitchen has closed.
    if (this.problem()) await this.look(this.restaurantId());
  }

  private async look(restaurantId: number): Promise<void> {
    const question = ++this.question;
    try {
      const menu = await firstValueFrom(this.catalog.getRestaurantMenu({ restaurantId }));
      if (question === this.question) this.closed.set(closedSentence(menu));
    } catch {
      // Without an answer the button stays on: the tap asks again and says what is wrong.
      if (question === this.question) this.closed.set(null);
    }
  }
}
