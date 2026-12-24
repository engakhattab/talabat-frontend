import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, computed, effect, inject, input, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { EmptyStateComponent, ErrorStateComponent, PlateComponent, TicketComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';

import { CartStore } from '../../../core/cart/cart.store';
import { doorOf, placeOf } from '../../../core/delivery-address/address-copy';
import { AddressSheetService } from '../../../core/delivery-address/address-sheet.service';
import { DeliveryAddressStore } from '../../../core/delivery-address/delivery-address.store';
import { AppErrorCode } from '../../../core/errors/app-error';
import { adviceFor } from '../../../core/errors/error-advice';
import { closedHeading } from '../../../core/kitchen/closed-heading';
import { OrderAgainStore } from '../../../core/order-again/order-again.store';
import { TrayStore } from '../tray.store';
import { TrayLineComponent } from './tray-line.component';
import { TrayShapesComponent } from './tray-shapes.component';

/**
 * "Your tray" (boards 61, 64 and 65): the dishes, the door and the money on one ticket, and below them the one thing to
 * do next. It is the page on `/cart` and the column beside a kitchen; both show the same store.
 */
@Component({
  selector: 'tal-tray',
  imports: [
    EmptyStateComponent,
    ErrorStateComponent,
    MoneyPipe,
    PlateComponent,
    RouterLink,
    TicketComponent,
    TrayLineComponent,
    TrayShapesComponent,
  ],
  host: {
    class: 'flex flex-1 flex-col',
    '(focusin)': 'remember($event)',
    '(document:visibilitychange)': 'comeBack()',
  },
  template: `
    @let isPage = place() === 'page';
    <div class="flex w-full flex-1 flex-col px-4" [class]="isPage ? 'mx-auto max-w-2xl pt-[calc(env(safe-area-inset-top)+0.75rem)] md:pt-6' : 'pt-5'">
      <div class="flex min-h-(--tal-touch-target) items-center gap-x-3">
        @if (isPage) {
          <a
            class="-ms-1.5 grid size-(--tal-touch-target) flex-none place-items-center rounded-tal-sm text-ink no-underline hover:bg-line md:hidden"
            [routerLink]="kitchenLink()"
            [attr.aria-label]="'Back to ' + (kitchen() ?? 'the market')"
          >
            <svg
              class="tal-icon-directional size-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m15 5-7 7 7 7"></path>
            </svg>
          </a>
          <h1 #title tabindex="-1" class="tal-display flex-none text-[1.8125rem] outline-none">Your tray</h1>
        } @else {
          <h2 #title tabindex="-1" class="tal-display flex-none text-[1.625rem] outline-none">Your tray</h2>
        }
        @if (hasDishes() && kitchen(); as name) {
          <p class="ms-auto flex min-w-0 items-center gap-2 text-[0.8125rem] font-semibold">
            <tal-plate [open]="closedWords() === null" [label]="closedWords() ?? 'Open'" labelHidden />
            <span class="min-w-0 break-words">{{ name }}</span>
          </p>
        }
      </div>

      <!-- Always here, so a screen reader hears what appears in it. -->
      <div role="status">
        @if (view() !== 'unanswered' && tray.news(); as news) {
          <div class="mt-3 flex items-center gap-3 rounded-tal-lg bg-canvas px-4 py-3 shadow-tal-sm">
            <svg
              class="size-6 flex-none"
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
            <p class="min-w-0">
              <b class="block font-semibold">{{ news.title }}</b>
              @if (news.detail) {
                <span class="text-[0.8125rem]">{{ news.detail }}</span>
              }
            </p>
          </div>
        }
        @if (orderAgainNews(); as news) {
          <div class="mt-3 flex items-center gap-3 rounded-tal-lg bg-saffron-tint px-4 py-3">
            <svg
              class="size-6 flex-none"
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
            <p class="min-w-0 break-words">
              <b class="block font-semibold">{{ news.title }}</b>
              <span class="text-[0.8125rem]">{{ news.detail }}</span>
            </p>
          </div>
        }
        @if (hasDishes() && closedWords(); as words) {
          <div class="mt-3 flex items-center gap-3 rounded-tal-lg bg-canvas px-4 py-3 shadow-tal-sm">
            <tal-plate [open]="false" [size]="36" [label]="words" labelHidden aria-hidden="true" />
            <p class="min-w-0">
              <b class="block font-semibold">{{ closedHeading() }}</b>
              <span class="text-[0.8125rem]">Your tray will be here when it opens.</span>
            </p>
          </div>
        }
        @if (tray.isSending()) {
          <span class="tal-visually-hidden">Sending your tray</span>
        }
      </div>

      <div class="mt-3 pb-5">
        @switch (view()) {
          @case ('unanswered') {
            <section class="tal-state tal-state--error">
              <svg
                class="tal-state__drawing size-12"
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
              <h2 #answer tabindex="-1" class="tal-display outline-none">We don’t know if it was sent</h2>
              <p>Look in your orders before you send it again.</p>
              <a [class]="ordersLink" routerLink="/orders">See your orders</a>
            </section>
          }
          @case ('sent') {
            <section class="tal-state tal-state--empty">
              <h2 #answer tabindex="-1" class="tal-display outline-none">Your order was sent</h2>
              <p>Its page didn’t open. You can find it in your orders.</p>
              <a [class]="ordersLink" routerLink="/orders">See your orders</a>
            </section>
          }
          @case ('failed') {
            <tal-error-state title="We couldn’t load your tray" [description]="loadAdvice()" (retry)="tray.open()" />
          }
          @case ('loading') {
            <tal-tray-shapes />
          }
          @case ('empty') {
            <tal-empty-state
              title="Your tray is empty"
              description="Pick a kitchen and add a dish."
              actionLabel="See who’s open"
              (action)="openMarket()"
            />
          }
          @case ('dishes') {
            <tal-ticket behind="soft">
              <ul #dishes class="m-0 list-none p-0" role="list" aria-label="Dishes on your tray">
                @for (line of tray.lines(); track line.item.productId) {
                  <li class="py-2 first:pt-0">
                    <tal-tray-line
                      [line]="line"
                      [canAdd]="closedWords() === null && !tray.isSending()"
                      (changeBy)="tray.changeBy(line, $event)"
                      (takeOff)="tray.takeOff(line)"
                    />
                  </li>
                }
              </ul>
              @if (isPage && closedWords() === null) {
                <a
                  class="mt-1 inline-flex min-h-(--tal-touch-target) items-center gap-2 rounded-tal-sm font-semibold text-hibiscus no-underline hover:underline"
                  [routerLink]="kitchenLink()"
                >
                  <svg class="size-5 flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14"></path>
                  </svg>
                  Add more from {{ kitchen() ?? 'this kitchen' }}
                </a>
              }
              <div ticket-stub>
                @if (door(); as to) {
                  <div class="mb-3 flex items-center gap-3 border-b border-line pb-3">
                    <svg
                      class="size-6 flex-none"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"></path>
                    </svg>
                    <p class="min-w-0 flex-1 break-words">
                      <span class="tal-visually-hidden">Deliver to&ngsp;</span>
                      <b class="block font-semibold"><bdi>{{ doorOf(to) }}</bdi></b>
                      <span class="text-[0.8125rem] text-muted-ink"><bdi>{{ placeOf(to) }}</bdi></span>
                    </p>
                    <button
                      type="button"
                      class="min-h-(--tal-touch-target) flex-none rounded-tal-sm px-1 font-semibold text-hibiscus hover:underline disabled:cursor-not-allowed disabled:text-muted-ink disabled:no-underline"
                      aria-haspopup="dialog"
                      [disabled]="tray.isSending()"
                      (click)="askWhere()"
                    >
                      Change<span class="tal-visually-hidden">&ngsp;the address</span>
                    </button>
                  </div>
                } @else if (tray.addressFailed()) {
                  <p class="mb-3 border-b border-line pb-3 font-semibold" role="alert">We couldn’t load your address</p>
                }
                <div class="flex flex-wrap items-center justify-between gap-x-3">
                  <p>
                    <b class="block text-[1.0625rem] font-semibold">You pay</b>
                    <span class="text-[0.8125rem] text-muted-ink">{{ tray.totalWords() }}</span>
                  </p>
                  <p class="ms-auto text-[1.625rem] font-bold" [class.text-muted-ink]="tray.isBusy()">{{ cart.total() | talMoney }}</p>
                </div>
              </div>
            </tal-ticket>
          }
        }
      </div>
    </div>

    @if (view() === 'dishes') {
      @let next = tray.step();
      <div
        class="sticky bottom-0 z-20 flex-none pt-3"
        [class]="isPage ? 'border-t border-line bg-canvas pb-[calc(0.75rem+env(safe-area-inset-bottom))]' : 'bg-soft pb-4'"
      >
        <div class="w-full px-4" [class]="isPage ? 'mx-auto max-w-2xl' : ''">
          <!-- One button for every step, so the keyboard stays on it when a step is done. -->
          <button
            #action
            type="button"
            class="flex min-h-15 w-full items-center gap-3 rounded-tal-md border-[1.5px] px-5 py-2 text-[1.0625rem] font-semibold"
            [class]="actionLook()"
            [attr.aria-disabled]="canAct() ? null : 'true'"
            [attr.aria-haspopup]="next.kind === 'add-address' ? 'dialog' : null"
            (click)="act()"
          >
            @switch (next.kind) {
              @case ('sending') {
                <span class="tal-button__spinner flex-none" aria-hidden="true"></span>
                <span>Sending to the kitchen</span>
              }
              @case ('blocked') {
                <span class="min-w-0 break-words">{{ next.words }}</span>
              }
              @case ('try-again') {
                <span>Try again</span>
              }
              @case ('add-address') {
                <span>Add your address</span>
              }
              @case ('send') {
                <span class="flex-1 text-start">Send to the kitchen&ngsp;</span>
                @if (next.ready) {
                  <span class="flex-none font-bold">{{ cart.total() | talMoney }}</span>
                } @else {
                  <span class="tal-button__spinner flex-none" aria-hidden="true"></span>
                }
              }
            }
          </button>
          @if (next.kind === 'send' || next.kind === 'sending') {
            <p class="mt-2.5 text-center text-[0.8125rem] text-muted-ink">
              You can cancel until {{ kitchen() ?? 'the kitchen' }} says yes.
            </p>
          }
        </div>
      </div>
    }
  `,
})
export class TrayComponent {
  protected readonly tray = inject(TrayStore);
  protected readonly cart = inject(CartStore);
  private readonly address = inject(DeliveryAddressStore);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly sheet = inject(AddressSheetService);
  private readonly document = inject(DOCUMENT);

  readonly place = input.required<'page' | 'column'>();

  protected readonly doorOf = doorOf;
  protected readonly placeOf = placeOf;
  protected readonly ordersLink = 'tal-button tal-button--secondary mt-2';

  private readonly again = inject(OrderAgainStore);
  /** What "Order again" had to leave out, or why it stopped. */
  protected readonly orderAgainNews = computed(() => this.again.problem() ?? (this.hasDishes() ? this.again.missing() : null));
  protected readonly door = this.address.selected;
  protected readonly closedWords = this.tray.closedWords;
  protected readonly closedHeading = computed(() => {
    const closed = this.tray.closed();
    return closed && closedHeading(this.kitchen() ?? 'The kitchen', closed.openState);
  });
  protected readonly kitchen = computed(() => this.cart.cart()?.restaurantName ?? null);
  protected readonly kitchenLink = computed(() => {
    const id = this.cart.restaurantId();
    return id === null ? '/restaurants' : `/restaurants/${id}`;
  });
  protected readonly loadAdvice = computed(() => adviceFor(this.cart.error()));

  protected readonly view = computed(() => {
    // A guest and a customer who has no name yet have no tray either.
    if (this.auth.initialized() && !this.auth.isAuthenticated()) return 'empty';
    if (this.tray.isUnanswered()) return 'unanswered';
    if (this.tray.isSent()) return 'sent';
    if (this.cart.status() === 'error') {
      return this.cart.error()?.code === AppErrorCode.ProfileNotCreated ? 'empty' : 'failed';
    }
    if (this.cart.status() !== 'loaded') return 'loading';
    return this.cart.isEmpty() ? 'empty' : 'dishes';
  });
  protected readonly hasDishes = computed(() => this.view() === 'dishes');

  protected readonly canAct = computed(() => {
    const step = this.tray.step();
    return step.kind === 'send' ? step.ready : step.kind === 'try-again' || step.kind === 'add-address';
  });
  protected readonly actionLook = computed(() => {
    switch (this.tray.step().kind) {
      case 'send':
      case 'sending':
        return 'border-transparent bg-action text-canvas hover:bg-action-hover aria-disabled:cursor-progress aria-disabled:hover:bg-action';
      case 'add-address':
        return 'justify-center border-transparent bg-action text-canvas hover:bg-action-hover';
      case 'try-again':
        return 'justify-center border-ink bg-canvas text-ink hover:bg-soft';
      case 'blocked':
        return 'cursor-not-allowed justify-center border-line bg-soft text-center text-muted-ink';
    }
  });

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly answer = viewChild<ElementRef<HTMLElement>>('answer');
  private readonly dishes = viewChild<ElementRef<HTMLElement>>('dishes');
  /** The last control the keyboard was on in here, and the dish it belonged to. */
  private lastFocus: { readonly element: Element; readonly dish: number } | null = null;

  constructor() {
    void this.tray.open();
    effect(() => {
      const kitchen = this.cart.isEmpty() ? null : this.cart.restaurantId();
      untracked(() => (kitchen === null ? this.tray.leaveKitchen() : this.tray.meetKitchen(kitchen)));
    });
    afterRenderEffect(() => {
      this.view();
      this.tray.lines();
      this.tray.step();
      untracked(() => this.keepFocus());
    });
  }

  /** The tray may have changed in another tab, and the kitchen may have closed: the amount to send has to be today's. */
  protected comeBack(): void {
    if (!this.document.hidden) void this.tray.open();
  }

  protected remember(event: FocusEvent): void {
    if (!(event.target instanceof Element)) return;
    const row = event.target.closest('li');
    this.lastFocus = { element: event.target, dish: row ? Array.from(row.parentElement?.children ?? []).indexOf(row) : -1 };
  }

  protected act(): void {
    if (!this.canAct()) return;
    switch (this.tray.step().kind) {
      case 'send':
        void this.tray.send();
        break;
      case 'add-address':
        void this.askWhere();
        break;
      case 'try-again':
        void this.tray.tryAgain();
        break;
    }
  }

  protected async askWhere(): Promise<void> {
    await this.sheet.open();
    this.keepFocus();
  }

  protected openMarket(): void {
    void this.router.navigateByUrl('/restaurants');
  }

  /**
   * When the control under the keyboard left the page (the last of a dish was taken off, or the ticket gave way to an
   * answer), the focus goes to what took its place. It never falls back to the top of the page, and it is never taken
   * from something else.
   */
  private keepFocus(): void {
    const last = this.lastFocus;
    if (!last || last.element.isConnected || this.document.activeElement !== this.document.body) return;

    const rows = Array.from(this.dishes()?.nativeElement.children ?? []);
    const row = last.dish >= 0 ? (rows[last.dish] ?? rows.at(-1)) : undefined;
    const next = row?.querySelector<HTMLElement>('button:enabled') ?? this.answer()?.nativeElement ?? this.title().nativeElement;
    next.focus();
  }
}
