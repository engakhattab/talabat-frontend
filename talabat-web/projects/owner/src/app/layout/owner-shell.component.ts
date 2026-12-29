import { Dialog } from '@angular/cdk/dialog';
import { Component, ElementRef, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { IsActiveMatchOptions, Router, RouterLink, RouterOutlet, isActive } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent, StatusChipComponent } from '@talabat/shared-ui';

import { OwnerAccessStore } from '../core/access/owner-access.store';
import { SignInStarter } from '../core/auth/sign-in-starter';
import { KitchenStore } from '../core/kitchen/kitchen.store';
import { PageHead } from '../core/page/page-head';
import { KitchenSounds } from '../core/sound/kitchen-sounds';
import { SoundStore } from '../core/sound/sound.store';
import { AdaptiveDialog } from '../core/windows/adaptive-dialog';
import { BusyPanelComponent } from '../ui/busy-panel.component';
import { IconComponent } from '../ui/icon.component';
import { KitchenListComponent } from '../ui/kitchen-list.component';
import { kitchenState } from '../ui/kitchen-state';
import { NoRingNoteComponent } from '../ui/no-ring-note.component';
import { StateDiscComponent } from '../ui/state-disc.component';
import { StatePanelComponent } from '../ui/state-panel.component';
import { AccessFrameComponent } from './access-frame.component';
import { AccountDialogComponent } from './account-dialog.component';
import { NavigationComponent } from './navigation.component';
import { OrderBarComponent } from './order-bar.component';
import { PauseButtonComponent } from './pause-button.component';
import { StripsComponent } from './strips.component';

/** A page and what is behind it, such as `/menu/5`. */
const WHOLE_SECTION: IsActiveMatchOptions = {
  paths: 'subset',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};

/**
 * The Owner shell (specs/009 D9, D11). It opens the pages only when the kitchen of this device is known, so every page
 * may rely on `KitchenStore.chosen()`. Until then it loads the list, explains a failure, or asks which kitchen, and the
 * address stays the one the person opened.
 *
 * The kitchen's name and tag are on every page of a phone, except behind a page (one dish), which has its title and a way
 * back there. From 768px only the orders and the menu have them; the others start with their own title (boards 30, 32, 33
 * and 38).
 */
@Component({
  selector: 'tal-owner-shell',
  imports: [
    AccessFrameComponent,
    BusyPanelComponent,
    ButtonComponent,
    IconComponent,
    KitchenListComponent,
    LogoComponent,
    NavigationComponent,
    NoRingNoteComponent,
    OrderBarComponent,
    PauseButtonComponent,
    RouterLink,
    RouterOutlet,
    StateDiscComponent,
    StatePanelComponent,
    StatusChipComponent,
    StripsComponent,
  ],
  template: `
    @if (sessionEnded()) {
      <tal-access-frame>
        @if (auth.busy()) {
          <tal-busy-panel heading="One moment" />
        } @else {
          <div role="alert">
            <tal-state-panel heading="Your session has ended" detail="Sign in to carry on where you were." [level]="1">
              <tal-state-disc panel-picture icon="clock" />
              <tal-no-ring-note />
              <tal-button class="tal-button--fluid mt-2" size="lg" (pressed)="signIn()">Sign in again</tal-button>
            </tal-state-panel>
          </div>
        }
      </tal-access-frame>
    } @else if (kitchens.chosen(); as kitchen) {
      <div
        class="tal-owner-shell"
        [class.tal-owner-shell--board]="onBoard() || onMenu()"
        [class.tal-owner-shell--long]="!onBoard()"
        [class.tal-owner-shell--menu]="onMenu()"
        [class.tal-owner-shell--inner]="head.inner()"
      >
        <a
          href="#main-content"
          class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:start-2 focus:top-2 focus:rounded-tal-sm focus:bg-action focus:px-3 focus:py-2 focus:text-canvas"
          (click)="skipTo($event, main)"
        >
          Skip to main content
        </a>
        <div class="tal-owner-rail">
          <span class="tal-owner-rail__logo"><tal-logo /></span>
          <tal-navigation class="tal-owner-rail__nav" />
          <button type="button" class="tal-owner-account" aria-label="Your account" aria-haspopup="dialog" (click)="openAccount()">
            <span class="tal-owner-account__disc"><tal-icon name="person" /></span>
          </button>
        </div>
        <header class="tal-owner-header">
          @if (head.inner(); as page) {
            <div class="inner">
              <a class="inner__back" [routerLink]="page.back.path" [attr.aria-label]="page.back.label"><tal-icon name="back" /></a>
              <h2 id="page-title" class="tal-display m-0 min-w-0 text-[1.625rem] wrap-anywhere" tabindex="-1">{{ page.title }}</h2>
            </div>
          }
          <p class="kitchen tal-display m-0 text-[1.625rem] wrap-anywhere">{{ kitchen.name }}</p>
          @if (state(); as state) {
            <tal-status-chip class="kitchen" [label]="state.words" [tone]="state.tone" />
          }
          @if (sound.on()) {
            <p class="tal-owner-header__sound"><tal-icon name="bell" [size]="22" /> Sound on</p>
          }
          @if (head.action(); as action) {
            <a class="action" [routerLink]="action.path"><tal-icon name="plus" />{{ action.label }}</a>
          }
          @if (onBoard()) {
            <tal-pause-button class="pause" />
          }
        </header>
        <tal-order-bar class="tal-owner-bar" [class.tal-owner-bar--reserved]="onBoard()" />
        <tal-strips class="tal-owner-strips" />
        <main id="main-content" class="tal-owner-main" tabindex="-1" #main>
          <router-outlet />
        </main>
      </div>
    } @else {
      <tal-access-frame withSignOut>
        @if (kitchens.loading() || access.refused()) {
          <tal-busy-panel heading="Loading your kitchen" />
        } @else if (kitchens.failed()) {
          <div role="alert">
            <tal-state-panel heading="We couldn’t load your kitchen" detail="Check your connection and try again." [level]="1">
              <tal-state-disc panel-picture icon="store" />
              <tal-no-ring-note />
              <tal-button class="tal-button--fluid mt-2" size="lg" (pressed)="retry()">Try again</tal-button>
            </tal-state-panel>
          </div>
        } @else {
          <h1 class="tal-display mb-4 mt-0 text-[2.125rem]">Which kitchen is this device for?</h1>
          <tal-kitchen-list [kitchens]="kitchens.kitchens()" (chosen)="choose($event)" />
        }
      </tal-access-frame>
    }
  `,
  styles: `
    .inner,
    .action,
    .pause {
      display: none;
    }

    @media (width < 48rem) {
      /* A page behind a page (board 38): its title and a way back, and no tabs. */
      .tal-owner-shell--inner .kitchen,
      .tal-owner-shell--inner .tal-owner-account,
      .tal-owner-shell--inner .tal-owner-rail__nav {
        display: none;
      }

      .inner {
        display: flex;
        min-inline-size: 0;
        align-items: center;
      }

      .inner__back {
        display: grid;
        inline-size: var(--tal-touch-target);
        block-size: var(--tal-touch-target);
        flex: none;
        margin-inline-start: -1rem;
        place-items: center;
        border-radius: var(--radius-tal-md);
        color: inherit;
      }

      .inner__back:dir(rtl) tal-icon {
        transform: scaleX(-1);
      }
    }

    @media (min-width: 48rem) {
      .action {
        display: inline-flex;
        min-block-size: var(--tal-touch-target);
        align-items: center;
        gap: 0.625rem;
        margin-inline-start: auto;
        border-radius: var(--radius-tal-md);
        background: var(--color-action);
        padding-inline: 1.25rem;
        color: var(--color-canvas);
        font-size: 1.0625rem;
        font-weight: 600;
        text-decoration: none;
      }

      .action:hover {
        background: var(--color-action-hover);
      }

      .pause {
        display: block;
        margin-inline-start: auto;
      }

      .tal-owner-header__sound + .action,
      .tal-owner-header__sound + .pause {
        margin-inline-start: 0.5rem;
      }
    }

    /* These pages are long, and an order must not scroll out of sight. */
    .tal-owner-shell--long > .tal-owner-bar {
      position: sticky;
      z-index: 6;
      inset-block-start: env(safe-area-inset-top);
      background: var(--tal-owner-shell-floor, var(--color-canvas));
    }

    /* On a very low screen, such as a tablet at 200% zoom, the tabs make room for the bar and stay at the end of the page. */
    @media (width < 48rem) and (height < 30rem) {
      .tal-owner-shell--long {
        --tal-owner-nav-position: static;
      }
    }

    /* From 1024px the menu is as high as the screen, and its list and its form scroll by themselves (board 32). */
    @media (min-width: 64rem) and (min-height: 40rem) {
      .tal-owner-shell--menu {
        block-size: 100dvh;
        grid-template-rows: auto auto auto minmax(0, 1fr);
      }

      .tal-owner-shell--menu > .tal-owner-main {
        overflow: hidden;
        padding-block-end: 0;
      }
    }
  `,
})
export class OwnerShellComponent {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly signIns = inject(SignInStarter);
  private readonly dialogs = inject(AdaptiveDialog);
  private readonly windows = inject(Dialog);
  protected readonly access = inject(OwnerAccessStore);
  protected readonly kitchens = inject(KitchenStore);
  protected readonly sound = inject(SoundStore);
  protected readonly head = inject(PageHead);

  protected readonly onBoard = isActive('/orders', this.router, WHOLE_SECTION);
  protected readonly onMenu = isActive('/menu', this.router, WHOLE_SECTION);
  protected readonly state = computed(() => {
    const kitchen = this.kitchens.chosen();
    return kitchen && kitchenState(kitchen);
  });
  /**
   * The session ended while the shell was open: it expired, a call got a 401, or a sign-out failed half way. The guards
   * don't run again between the pages, so the shell has to offer the way back. While `busy` the browser is on its way to Identity.
   */
  protected readonly sessionEnded = computed(() => !this.auth.isAuthenticated());

  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  private focusPage = false;

  constructor() {
    // They work by themselves, on every page.
    inject(KitchenSounds);
    // An open window belongs to a kitchen, or a session, that is no longer there.
    let kitchenBefore: number | null = null;
    effect(() => {
      const kitchen = this.kitchens.activeId();
      // Choosing another kitchen keeps the account window, where it is chosen.
      const lost = kitchenBefore !== null && !this.kitchens.kitchens().some(({ id }) => id === kitchenBefore);
      if (lost || this.access.refused() || this.sessionEnded()) untracked(() => this.windows.closeAll());
      kitchenBefore = kitchen;
    });
    // The button the person pressed is gone when the page opens, and the keyboard focus with it.
    effect(() => {
      const main = this.main();
      if (!main || !this.focusPage) return;
      this.focusPage = false;
      main.nativeElement.focus();
    });
    // An empty list, or a 403 on any call, also from a page that is already open (D8).
    effect(() => {
      if (this.access.refused()) void this.router.navigateByUrl('/no-kitchen', { replaceUrl: true });
    });
  }

  protected openAccount(): void {
    this.dialogs.open(AccountDialogComponent, { ariaLabel: 'Your account' });
  }

  protected choose(id: number): void {
    this.focusPage = true;
    this.kitchens.choose(id);
  }

  protected retry(): void {
    this.focusPage = true;
    this.kitchens.reload();
  }

  protected signIn(): void {
    this.signIns.start(this.router.url);
  }

  /** The link's own jump would go to `/#main-content`, because of the base address of the app. */
  protected skipTo(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
  }
}
