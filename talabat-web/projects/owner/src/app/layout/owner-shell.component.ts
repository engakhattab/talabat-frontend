import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { Router, RouterOutlet, isActive } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, DialogService, LogoComponent, StatusChipComponent } from '@talabat/shared-ui';

import { OwnerAccessStore } from '../core/access/owner-access.store';
import { SignInStarter } from '../core/auth/sign-in-starter';
import { KitchenStore } from '../core/kitchen/kitchen.store';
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

/** Where the stylesheet turns the tabs into the rail (specs/009 D11). */
const RAIL_WIDTH = '(min-width: 48rem)';

/**
 * The Owner shell (specs/009 D9, D11). It opens the pages only when the kitchen of this device is known, so every page
 * may rely on `KitchenStore.chosen()`. Until then it loads the list, explains a failure, or asks which kitchen, and the
 * address stays the one the person opened.
 *
 * The kitchen's name and tag are on every page of a phone. From 768px only the orders page has them; the others start
 * with their own title (boards 30, 33 and 38).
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
    RouterOutlet,
    StateDiscComponent,
    StatePanelComponent,
    StatusChipComponent,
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
      <div class="tal-owner-shell" [class.tal-owner-shell--board]="onBoard()">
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
          <p class="tal-display m-0 text-[1.625rem] wrap-anywhere">{{ kitchen.name }}</p>
          @if (state(); as state) {
            <tal-status-chip [label]="state.words" [tone]="state.tone" />
          }
        </header>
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
})
export class OwnerShellComponent {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly signIns = inject(SignInStarter);
  private readonly dialogs = inject(DialogService);
  private readonly windows = inject(Dialog);
  private readonly breakpoints = inject(BreakpointObserver);
  protected readonly access = inject(OwnerAccessStore);
  protected readonly kitchens = inject(KitchenStore);

  protected readonly onBoard = isActive('/orders', this.router, {
    paths: 'subset',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  });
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
    // An open window belongs to a page that is no longer there.
    effect(() => {
      if (this.access.refused() || this.sessionEnded()) this.windows.closeAll();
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

  /** A sheet on a phone, a window in the middle on a wider screen (DESIGN.md §5.3). */
  protected openAccount(): void {
    const config = { ariaLabel: 'Your account' };
    if (this.breakpoints.isMatched(RAIL_WIDTH)) this.dialogs.openModal(AccountDialogComponent, config);
    else this.dialogs.openSheet(AccountDialogComponent, config);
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
