import { Component, computed, inject, resource } from '@angular/core';
import { CatalogApiService, RestaurantListResponse } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { EmptyStateComponent, ErrorStateComponent, PlateComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { AppError, AppErrorCode, isAppError } from '../../../core/errors/app-error';
import { firstNameOf } from '../../../core/profile/first-name';
import { ProfileStore } from '../../../core/profile/profile.store';
import { NightSkyComponent } from '../components/night-sky.component';
import { RestaurantCardComponent } from '../components/restaurant-card.component';
import { isClosed } from '../copy/open-state-copy';
import { loadErrorAdvice, toResourceError } from '../resource-error';

/** The most the API gives at once. Every kitchen has to be here, because the page itself puts the open ones first. */
const PAGE_SIZE = 50;
/** More than fit on the first screen at any width: two on a phone, two rows of three on a wide one. */
const EAGER_PHOTOS = 6;

/** The market (boards 60 and 65): who is cooking now, and below them who is not, with the time they open. */
@Component({
  selector: 'tal-restaurant-list-page',
  imports: [EmptyStateComponent, ErrorStateComponent, NightSkyComponent, PlateComponent, RestaurantCardComponent],
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <div class="relative isolate flex-none overflow-hidden bg-night text-canvas">
      <tal-night-sky class="-z-10" />
      <div
        class="mx-auto w-full max-w-6xl px-5 pt-[calc(env(safe-area-inset-top)+5.25rem)] pb-11 md:pt-20 md:pb-9"
      >
        <h1 class="tal-display text-[2.125rem] text-shadow-[0_2px_14px_var(--color-night)] md:text-[3.5625rem]">
          <span class="block">{{ greeting()[0] }}&ngsp;</span>
          <span class="block">{{ greeting()[1] }}</span>
        </h1>
      </div>
    </div>

    <div class="relative -mt-6 flex-1 rounded-t-tal-xl bg-canvas md:mt-0 md:rounded-none">
      <div class="mx-auto w-full max-w-6xl px-4 pt-5 pb-8 md:px-5 md:pt-7 md:pb-12">
        @if (restaurants.isLoading()) {
          <div role="status">
            <span class="tal-visually-hidden">Loading the kitchens</span>
            <div class="grid gap-3 motion-safe:animate-pulse md:grid-cols-3 md:gap-4" aria-hidden="true">
              @for (shape of [1, 2, 3]; track shape) {
                <div class="rounded-tal-lg pb-4 shadow-tal-sm">
                  <div class="h-34 rounded-t-tal-lg bg-line md:h-40"></div>
                  <div class="mx-3.5 mt-3 h-5 w-1/2 rounded-tal-xs bg-line"></div>
                  <div class="mx-3.5 mt-2 h-3.5 w-3/4 rounded-tal-xs bg-line"></div>
                </div>
              }
            </div>
          </div>
        } @else if (restaurantError()) {
          <tal-error-state
            title="We couldn’t load the kitchens"
            [description]="restaurantErrorDescription()"
            (retry)="restaurants.reload()"
          />
        } @else if (open().length + closed().length === 0) {
          <tal-empty-state title="No kitchens here yet" description="Please look again a little later." />
        } @else {
          @if (open().length > 0) {
            <section aria-labelledby="open-now">
              <h2 id="open-now" class="tal-display text-[1.4375rem] md:text-[1.8125rem]">Open now</h2>
              <ul class="mt-2.5 grid list-none gap-3 p-0 sm:grid-cols-2 md:grid-cols-3 md:gap-4" role="list">
                @for (restaurant of open(); track restaurant.id) {
                  <li><tal-restaurant-card [restaurant]="restaurant" [eager]="$index < eagerPhotos" /></li>
                }
              </ul>
            </section>
          } @else {
            <tal-empty-state title="Nobody is cooking right now" description="You can still read the menus.">
              <tal-plate state-drawing [open]="false" [size]="64" label="Closed" labelHidden aria-hidden="true" />
            </tal-empty-state>
          }

          @if (closed().length > 0) {
            <section class="mt-6 md:mt-8" aria-labelledby="closed-now">
              <h2 id="closed-now" class="tal-display text-[1.4375rem] md:text-[1.8125rem]">Closed now</h2>
              <ul class="mt-2.5 grid list-none gap-3 p-0 sm:grid-cols-2 md:gap-x-6 lg:grid-cols-3" role="list">
                @for (restaurant of closed(); track restaurant.id) {
                  <li><tal-restaurant-card [restaurant]="restaurant" [eager]="open().length + $index < eagerPhotos" /></li>
                }
              </ul>
            </section>
          }
        }
      </div>
    </div>
  `,
})
export class RestaurantListPage {
  private readonly api = inject(CatalogApiService);
  private readonly auth = inject(AuthStore);
  private readonly profileStore = inject(ProfileStore);

  protected readonly eagerPhotos = EAGER_PHOTOS;

  readonly restaurants = resource({
    loader: () => this.loadRestaurants(),
  });

  readonly restaurantError = computed<AppError | undefined>(() => {
    const error = this.restaurants.error();
    if (!error) return undefined;

    return isAppError(error)
      ? error
      : { status: 0, code: AppErrorCode.Unknown, title: 'Something went wrong', isNetworkError: false };
  });
  protected readonly restaurantErrorDescription = computed(() => loadErrorAdvice(this.restaurantError()));

  private readonly kitchens = computed(() => (this.restaurants.hasValue() ? this.restaurants.value().items : []));
  protected readonly open = computed(() => this.kitchens().filter((kitchen) => !isClosed(kitchen)));
  protected readonly closed = computed(() => this.kitchens().filter(isClosed));

  /** Two lines. Until the name has loaded a customer reads the guest's promise, so the words change only once. */
  protected readonly greeting = computed<readonly [string, string]>(() => {
    const profile = this.profileStore.profile();
    const isPromise = !this.auth.isAuthenticated() || (!profile && ['idle', 'loading'].includes(this.profileStore.state()));
    return isPromise
      ? ['Just order.', 'We’ve got the rest.']
      : [`Hi ${firstNameOf(profile?.fullName) ?? 'there'}.`, 'Who’s cooking?'];
  });

  private async loadRestaurants(): Promise<RestaurantListResponse> {
    try {
      return await firstValueFrom(this.api.getRestaurants({ pageSize: PAGE_SIZE }));
    } catch (error: unknown) {
      throw toResourceError(error);
    }
  }
}
