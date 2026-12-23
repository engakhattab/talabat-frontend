import { Component, computed, effect, inject, input, linkedSignal, resource, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CatalogApiService, MenuProductDto, MenuResponse } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { EmptyStateComponent, ErrorStateComponent, PlateComponent, StripComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { CartStore } from '../../../core/cart/cart.store';
import { AppError, AppErrorCode, isAppError } from '../../../core/errors/app-error';
import { MenuProductCardComponent } from '../components/menu-product-card.component';
import { isClosed, openStateWords } from '../copy/open-state-copy';
import { KitchenTrayStore, TrayChange } from '../kitchen-tray.store';
import { loadErrorAdvice, toResourceError } from '../resource-error';

/** The dishes on the first screen: the browser fetches their photos at once. */
const EAGER_PHOTOS = 4;

/**
 * A kitchen (boards 60 and 65): its photo, hours and dishes, with the counters of the tray on them. Whether it is open
 * comes from the menu itself, so a direct link is as right as a tap in the market (#59). The area at the bottom is
 * sticky and in the normal flow: it takes its own room and never covers the last dish.
 */
@Component({
  selector: 'tal-restaurant-menu-page',
  imports: [
    EmptyStateComponent,
    ErrorStateComponent,
    MenuProductCardComponent,
    MoneyPipe,
    PlateComponent,
    RouterLink,
    StripComponent,
  ],
  providers: [KitchenTrayStore],
  host: { class: 'flex flex-1 flex-col' },
  template: `
    @if (menu(); as kitchen) {
      <div class="relative isolate flex-none md:flex md:min-h-68 md:flex-col md:justify-end">
        <div class="relative h-[12.875rem] overflow-hidden bg-night-card md:absolute md:inset-0 md:-z-10 md:h-full">
          @if (photo(); as url) {
            <img
              alt=""
              [src]="url"
              class="size-full object-cover"
              [class]="closed() ? 'brightness-80 grayscale-80' : ''"
              decoding="async"
              loading="eager"
              fetchpriority="high"
              (error)="photo.set(null)"
            />
          }
          <!-- The photo is dark where words or buttons stand on it: at the top on a phone, at the bottom on a wide screen. -->
          <div
            class="absolute inset-0 bg-linear-to-b from-night/80 to-night/0 to-50% md:bg-linear-to-t md:from-night/90 md:via-night/70 md:via-45% md:to-100%"
          ></div>
        </div>
        <div
          class="relative -mt-[1.875rem] rounded-t-tal-xl bg-canvas px-5 pt-[1.125rem] md:mx-auto md:mt-0 md:flex md:w-full md:max-w-6xl md:items-center md:gap-5 md:rounded-none md:bg-transparent md:pt-24 md:pb-6 md:text-canvas"
        >
          @if (words(); as label) {
            <div
              class="absolute end-6 -top-[2.125rem] grid size-19 place-items-center rounded-full bg-canvas text-ink md:static md:size-24 md:flex-none"
              aria-hidden="true"
            >
              <tal-plate [open]="!closed()" [size]="60" [label]="label" labelHidden />
            </div>
          }
          <div class="min-w-0 break-words">
            <!-- The first line of a long name turns before it reaches the plate. -->
            <span class="float-end h-6 w-24 md:hidden" aria-hidden="true"></span>
            <h1 class="tal-display text-[2.125rem] md:text-[2.625rem]">{{ kitchen.restaurantName }}</h1>
            <p class="mt-1 md:mt-2">
              @if (words(); as label) {
                <b class="font-semibold">{{ label }}</b>
                <span class="hidden md:inline" aria-hidden="true">&ngsp;·&ngsp;</span>
              }
              <span class="mt-0.5 block text-muted-ink md:mt-0 md:inline md:text-canvas">{{ kitchen.description }}</span>
            </p>
          </div>
        </div>
      </div>

      <div class="mx-auto w-full max-w-6xl flex-1 px-5 pb-6 md:pt-6 md:pb-10">
        @if (closed()) {
          <div class="mt-3 flex items-center gap-3 rounded-tal-lg bg-soft px-4 py-3 md:mt-0 md:mb-5">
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
              <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5.5l3.5 2"></path>
            </svg>
            <p>
              <b class="block font-semibold">You can look around</b>
              <span class="text-[0.8125rem]">Adding dishes starts when it opens.</span>
            </p>
          </div>
        }

        <h2 class="tal-visually-hidden">Menu</h2>
        @if (kitchen.products.length > 0) {
          <ul class="mt-1.5 grid list-none p-0 md:mt-0 md:grid-cols-2 md:gap-4" role="list">
            @for (dish of kitchen.products; track dish.id) {
              <li>
                <tal-menu-product-card
                  [product]="dish"
                  [restaurantId]="kitchen.restaurantId"
                  [quantity]="tray.quantityOf(dish.id)"
                  [orderable]="!closed()"
                  [eager]="$index < eagerPhotos"
                  (cartEntry)="add(kitchen, dish)"
                  (takeOff)="takeOff(dish)"
                />
              </li>
            }
          </ul>
        } @else {
          <tal-empty-state title="No dishes yet" description="This kitchen hasn’t put anything on its menu." />
        }
      </div>

      <div class="sticky bottom-0 z-20 flex-none">
        <!-- Always on the page, so a screen reader hears what appears in it. -->
        <div role="status" class="mx-auto w-full max-w-xl px-3">
          @if (tray.news(); as news) {
            <tal-strip class="mb-3" [heading]="news.heading" [detail]="news.detail">
              <span
                strip-start
                class="grid size-9 flex-none place-items-center rounded-tal-sm"
                [class]="news.good ? 'bg-mint' : 'bg-night-card'"
              >
                <svg
                  class="size-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="news.good ? 'm5 12.5 4.5 4.5L19 7.5' : 'M12 4 21 20H3zM12 10v4.5M12 17v.3'"></path>
                </svg>
              </span>
            </tal-strip>
          } @else {
            <span class="tal-visually-hidden">{{ tray.spoken() }}</span>
          }
        </div>
        @if (dishesFromHere() || closed()) {
          <div class="border-t border-line bg-canvas pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div class="mx-auto w-full max-w-6xl px-4 md:px-5">
              @if (dishesFromHere(); as count) {
                <a
                  class="flex min-h-15 items-center gap-3 rounded-tal-md bg-action px-4 py-2 text-[1.0625rem] font-semibold text-canvas no-underline hover:bg-action-hover"
                  routerLink="/cart"
                >
                  <span class="grid size-8 flex-none place-items-center rounded-[0.625rem] bg-canvas/20 font-bold">{{ count }}</span>
                  <span class="flex-1">
                    <span class="tal-visually-hidden">{{ count === 1 ? 'dish' : 'dishes' }}.&ngsp;</span>See your tray
                  </span>
                  <span class="flex-none font-bold">{{ cart.total() | talMoney }}</span>
                </a>
              } @else {
                <a
                  class="flex min-h-14 items-center justify-center rounded-tal-md border-[1.5px] border-ink bg-canvas px-4 py-2 text-[1.0625rem] font-semibold text-ink no-underline hover:bg-soft"
                  routerLink="/restaurants"
                  >See who’s open now</a
                >
              }
            </div>
          </div>
        }
      </div>
    } @else if (notFound()) {
      <div class="mx-auto w-full max-w-6xl px-5 pt-24 pb-8">
        <tal-empty-state
          title="We can’t find this kitchen"
          description="The link may be old."
          actionLabel="See who’s open"
          (action)="openMarket()"
        />
      </div>
    } @else if (error()) {
      <div class="mx-auto w-full max-w-6xl px-5 pt-24 pb-8">
        <tal-error-state title="We couldn’t load this kitchen" [description]="errorAdvice()" (retry)="menuResource.reload()" />
      </div>
    } @else {
      <div role="status">
        <span class="tal-visually-hidden">Loading the menu</span>
        <div class="motion-safe:animate-pulse" aria-hidden="true">
          <div class="h-[12.875rem] bg-line md:h-68"></div>
          <div class="relative mx-auto -mt-[1.875rem] w-full max-w-6xl rounded-t-tal-xl bg-canvas px-5 pt-5 md:mt-0">
            <div class="h-8 w-1/2 rounded-tal-xs bg-line md:hidden"></div>
            <div class="mt-3 h-4 w-1/3 rounded-tal-xs bg-line md:hidden"></div>
            <div class="mt-3 grid md:grid-cols-2 md:gap-4">
              @for (shape of [1, 2, 3, 4]; track shape) {
                <div class="flex h-33 gap-3 border-b border-line py-3.5 md:rounded-tal-lg md:border-0 md:p-4 md:shadow-tal-sm">
                  <div class="flex-1">
                    <div class="h-4 w-1/2 rounded-tal-xs bg-line"></div>
                    <div class="mt-2.5 h-3.5 w-4/5 rounded-tal-xs bg-line"></div>
                    <div class="mt-2.5 h-3.5 w-1/4 rounded-tal-xs bg-line"></div>
                  </div>
                  <div class="h-21 w-28 flex-none rounded-[1.125rem] bg-line"></div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class RestaurantMenuPage {
  private readonly api = inject(CatalogApiService);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly cart = inject(CartStore);
  protected readonly tray = inject(KitchenTrayStore);

  protected readonly eagerPhotos = EAGER_PHOTOS;

  readonly restaurantId = input.required<string>();

  private readonly parsedId = computed<number | undefined>(() => parseRestaurantId(this.restaurantId()));

  protected readonly menuResource = resource({
    params: () => this.parsedId(),
    loader: ({ params }) => this.loadMenu(params),
  });

  /**
   * The menu on the screen. It stays there while it is read again, and also when that fails: a menu that is a minute old
   * is worth more than an error page. The menu of another kitchen never stays.
   */
  protected readonly menu = linkedSignal<
    { readonly id: number | undefined; readonly fresh: MenuResponse | undefined },
    MenuResponse | undefined
  >({
    source: () => ({
      id: this.parsedId(),
      fresh: this.menuResource.hasValue() ? this.menuResource.value() : undefined,
    }),
    computation: ({ id, fresh }, previous) => fresh ?? (previous?.source.id === id ? previous?.value : undefined),
  });

  protected readonly error = computed<AppError | undefined>(() => {
    const error = this.menuResource.error();
    if (!error) return undefined;

    return isAppError(error)
      ? error
      : { status: 0, code: AppErrorCode.Unknown, title: 'Something went wrong', isNetworkError: false };
  });
  protected readonly errorAdvice = computed(() => loadErrorAdvice(this.error()));
  protected readonly notFound = computed(
    () =>
      this.parsedId() === undefined ||
      this.error()?.code === AppErrorCode.RestaurantNotFound ||
      this.error()?.status === 404,
  );

  protected readonly closed = computed(() => {
    const menu = this.menu();
    return menu !== undefined && isClosed(menu);
  });
  protected readonly words = computed(() => {
    const menu = this.menu();
    return menu ? openStateWords(menu) : null;
  });
  /** The kitchen's photo, or `null` when it has none or it did not load. */
  protected readonly photo = linkedSignal(() => this.menu()?.imageUrl ?? null);

  /** How many dishes of this kitchen are on the tray. Those of another kitchen are behind the button on top. */
  protected readonly dishesFromHere = computed(() =>
    this.cart.restaurantId() === this.menu()?.restaurantId ? this.cart.totalItemCount() : 0,
  );

  constructor() {
    effect(() => {
      const menu = this.menu();
      if (!menu || !this.auth.initialized() || !this.auth.isAuthenticated()) return;
      untracked(() => void this.tray.receiveRememberedDish(menu).then((change) => this.readAgainIf(change)));
    });
  }

  protected add(menu: MenuResponse, dish: MenuProductDto): void {
    void this.tray.add(menu, dish).then((change) => this.readAgainIf(change));
  }

  protected takeOff(dish: MenuProductDto): void {
    void this.tray.takeOff(dish).then((change) => this.readAgainIf(change));
  }

  protected openMarket(): void {
    void this.router.navigateByUrl('/restaurants');
  }

  /** The server knows something this menu doesn't: a dish ran out, or the kitchen closed. */
  private readAgainIf(change: TrayChange): void {
    if (change === 'refused') this.menuResource.reload();
  }

  private async loadMenu(restaurantId: number): Promise<MenuResponse> {
    try {
      return await firstValueFrom(this.api.getRestaurantMenu({ restaurantId }));
    } catch (error: unknown) {
      throw toResourceError(error);
    }
  }
}

function parseRestaurantId(raw: string): number | undefined {
  if (!/^[1-9]\d*$/.test(raw)) return undefined;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return undefined;
  return parsed;
}
