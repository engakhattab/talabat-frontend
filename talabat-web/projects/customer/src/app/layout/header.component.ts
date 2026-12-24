import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent } from '@talabat/shared-ui';

import { RememberedDishStore } from '../core/cart-entry/remembered-dish.store';
import { doorOf } from '../core/delivery-address/address-copy';
import { AddressSheetService } from '../core/delivery-address/address-sheet.service';
import { DeliveryAddressStore } from '../core/delivery-address/delivery-address.store';
import { ProfileStore } from '../core/profile/profile.store';
import { injectWideLayout } from '../core/viewport/wide-layout';
import { MAIN_LINKS } from './main-links';
import { PageScene } from './page-scene';
import { TrayButtonComponent } from './tray-button.component';

/**
 * The top row of every Customer page (DESIGN.md §5.4). A wide screen has the links here; a phone has them as tabs
 * (`TabBarComponent`). A guest sees the logo and "Sign in", a customer where the next order goes and the tray,
 * unless the tray already stands beside the page.
 *
 * On a phone the row lies on the picture of a market or kitchen page. The customer's name and "Sign out" stay here until
 * the "You" page has them (T6).
 */
@Component({
  selector: 'tal-header',
  imports: [ButtonComponent, LogoComponent, RouterLink, RouterLinkActive, TrayButtonComponent],
  template: `
    <header
      class="pt-[env(safe-area-inset-top)]"
      [class]="onPicture() ? 'absolute inset-x-0 top-0 z-30' : 'border-b border-line bg-canvas'"
    >
      <div
        class="flex w-full items-center"
        [class]="
          onPicture()
            ? 'gap-2.5 px-4 pt-3'
            : besideTray()
              ? 'min-h-16 gap-4 px-8.5 py-2'
              : 'mx-auto min-h-16 max-w-6xl gap-3 px-5 py-2 md:gap-4'
        "
      >
        @if (onPicture() && scene() === 'kitchen') {
          <a
            class="grid size-11.5 flex-none place-items-center rounded-tal-md bg-canvas text-ink no-underline ring-[1.5px] ring-line hover:bg-soft"
            routerLink="/restaurants"
            aria-label="Back to the market"
          >
            <svg
              class="tal-icon-directional size-5.5"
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
        } @else if (!onPicture() || !address()) {
          <a
            class="flex min-h-[42px] shrink-0 items-center rounded-tal-xs no-underline"
            [class]="onPicture() ? 'text-canvas' : 'text-hibiscus'"
            routerLink="/restaurants"
          >
            <tal-logo class="text-[2.125rem]" />
          </a>
        }

        @if (address(); as deliverTo) {
          @if (isWide() || scene() === 'market') {
            <button
              type="button"
              class="flex min-h-11.5 min-w-0 items-center gap-2 rounded-tal-md px-3 text-start"
              [class]="onPicture() ? 'flex-1 bg-night/90 text-canvas hover:bg-night-card' : 'bg-soft text-ink hover:bg-line'"
              aria-haspopup="dialog"
              (click)="sheet.open()"
            >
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
                <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"></path>
              </svg>
              <span class="flex min-w-0 flex-col leading-tight" [class]="onPicture() ? '' : 'lg:flex-row lg:items-baseline lg:gap-2'">
                <span class="flex-none text-xs" [class]="onPicture() ? 'text-(--tal-color-on-night-muted)' : 'text-muted-ink'"
                  >Deliver to&ngsp;</span
                >
                <span class="truncate font-semibold" [title]="deliverTo"><bdi>{{ deliverTo }}</bdi></span>
              </span>
              <svg
                class="ms-auto size-5 flex-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6"></path>
              </svg>
            </button>
          }
        }

        @if (isWide()) {
          <nav class="ms-auto flex-none" aria-label="Main navigation">
            <ul class="m-0 flex list-none items-center gap-1 p-0" role="list">
              @for (link of links; track link.path) {
                <li>
                  <a
                    class="inline-flex min-h-[42px] items-center rounded-tal-sm px-3 text-base text-ink no-underline hover:bg-soft"
                    [routerLink]="link.path"
                    routerLinkActive="font-bold"
                    ariaCurrentWhenActive="page"
                    >{{ link.label }}</a
                  >
                </li>
              }
            </ul>
          </nav>
        }

        <div class="flex flex-none items-center gap-2.5" [class.ms-auto]="!isWide()">
          @if (signedIn()) {
            @if (isWide()) {
              <span class="hidden max-w-36 truncate text-sm text-muted-ink lg:block" [title]="customerName()">{{ customerName() }}</span>
            }
            @if (!besideTray()) {
              <tal-tray-button />
            }
            @if (!onPicture()) {
              <tal-button variant="ghost" [busy]="auth.busy()" (pressed)="signOut()">Sign out</tal-button>
            } @else if (scene() === 'market') {
              <button
                type="button"
                class="grid size-11.5 flex-none place-items-center rounded-tal-md bg-night/90 text-canvas hover:bg-night-card"
                aria-label="Sign out"
                [disabled]="auth.busy()"
                (click)="signOut()"
              >
                <svg
                  class="tal-icon-directional size-5.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"></path>
                </svg>
              </button>
            }
          } @else {
            <tal-button [variant]="onPicture() ? 'secondary' : 'primary'" [busy]="auth.busy()" (pressed)="signIn()"
              >Sign in</tal-button
            >
          }
        </div>
      </div>
    </header>
  `,
})
export class HeaderComponent {
  protected readonly auth = inject(AuthStore);
  private readonly deliveryAddress = inject(DeliveryAddressStore);
  private readonly profileStore = inject(ProfileStore);
  protected readonly sheet = inject(AddressSheetService);
  private readonly rememberedDish = inject(RememberedDishStore);
  private readonly router = inject(Router);

  /** The picture the page starts with, if it has one. */
  readonly scene = input<PageScene | null>(null);
  /** Whether the tray stands beside the page, so nobody needs a way to it. */
  readonly besideTray = input(false);

  protected readonly links = MAIN_LINKS;
  protected readonly isWide = injectWideLayout();
  protected readonly onPicture = computed(() => !this.isWide() && this.scene() !== null);
  protected readonly signedIn = computed(() => this.auth.initialized() && this.auth.isAuthenticated());
  protected readonly customerName = computed(
    () => this.profileStore.profile()?.fullName || this.auth.user()?.displayName || 'Signed in',
  );
  /** Where the next order goes, as in "14, 26 July Street". */
  protected readonly address = computed(() => {
    const address = this.signedIn() ? this.deliveryAddress.selected() : null;
    return address && doorOf(address);
  });

  protected signIn(): void {
    // Whoever signs in with this button isn't asking for the dish they tapped earlier.
    this.rememberedDish.forget();
    void this.auth.signIn(this.router.url).catch(() => undefined);
  }

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
