import { CdkTrapFocus } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';
import { ProfileStore } from '../core/profile/profile.store';

/** At and above this width the full navigation fits on one row; below it the header shows a menu button (D5). */
const WIDE_LAYOUT_QUERY = '(min-width: 768px)';

@Component({
  selector: 'tal-header',
  imports: [CdkTrapFocus, ButtonComponent, NgTemplateOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="border-b border-line bg-cream">
      <div class="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-4 px-3 py-2 sm:px-6 lg:px-9">
        <a
          class="shrink-0 font-display text-2xl font-medium text-ink no-underline transition-colors hover:text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          routerLink="/restaurants"
        >
          Talabat
        </a>

        @if (isWide()) {
          <nav class="flex min-w-0 items-center gap-2" aria-label="Main navigation">
            <ng-container [ngTemplateOutlet]="links" />
          </nav>
          <div class="flex min-w-0 items-center gap-2">
            <ng-container [ngTemplateOutlet]="session" />
          </div>
        } @else {
          <button
            #menuButton
            type="button"
            class="inline-flex min-h-[42px] items-center gap-2 rounded-tal-md px-3 text-sm font-medium text-ink transition-colors hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            aria-controls="tal-mobile-menu"
            [attr.aria-expanded]="menuOpen()"
            (click)="toggleMenu()"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              @if (menuOpen()) {
                <path d="M6 6l12 12M18 6L6 18"></path>
              } @else {
                <path d="M4 7h16M4 12h16M4 17h16"></path>
              }
            </svg>
            Menu
          </button>
        }
      </div>

      @if (!isWide() && menuOpen()) {
        <div
          id="tal-mobile-menu"
          class="border-t border-line bg-cream px-3 pb-4 pt-2"
          #mobileMenu
          cdkTrapFocus
          (keydown.escape)="closeMenu()"
        >
          <nav class="flex flex-col" aria-label="Main navigation">
            <ng-container [ngTemplateOutlet]="links" />
          </nav>
          <div class="mt-2 flex flex-col items-start gap-2 border-t border-line pt-3">
            <ng-container [ngTemplateOutlet]="session" />
          </div>
        </div>
      }
    </header>

    <ng-template #links>
      <a [class]="linkClass" routerLink="/restaurants" routerLinkActive="text-action font-semibold">Restaurants</a>
      @if (signedIn()) {
        <a [class]="linkClass" routerLink="/profile" routerLinkActive="text-action font-semibold">Profile</a>
        <a [class]="linkClass" routerLink="/orders" routerLinkActive="text-action font-semibold">Orders</a>
      }
    </ng-template>

    <ng-template #session>
      @if (signedIn()) {
        <span class="min-w-0 max-w-44 truncate text-sm text-muted-ink" [title]="greeting()">{{ greeting() }}</span>
        <tal-button variant="ghost" [busy]="auth.busy()" (click)="signOut()">Sign out</tal-button>
      } @else {
        <span class="text-sm text-muted-ink">Browsing as guest</span>
        <tal-button [busy]="auth.busy()" (click)="signIn()">Sign in</tal-button>
      }
    </ng-template>
  `,
})
export class HeaderComponent {
  protected readonly auth = inject(AuthStore);
  private readonly profileStore = inject(ProfileStore);
  private readonly router = inject(Router);

  protected readonly linkClass =
    'inline-flex min-h-[42px] items-center rounded-tal-md px-3 text-sm font-medium text-ink no-underline transition-colors hover:text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2';

  protected readonly isWide = toSignal(
    inject(BreakpointObserver)
      .observe(WIDE_LAYOUT_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly menuOpen = signal(false);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly mobileMenu = viewChild<ElementRef<HTMLElement>>('mobileMenu');
  private readonly injector = inject(Injector);

  protected readonly signedIn = computed(() => this.auth.initialized() && this.auth.isAuthenticated());

  protected readonly greeting = computed(() => {
    const profile = this.profileStore.profile();
    if (profile?.fullName) return profile.fullName;
    const user = this.auth.user();
    if (user?.displayName) return user.displayName;
    return 'Signed in';
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  protected toggleMenu(): void {
    const opening = !this.menuOpen();
    this.menuOpen.set(opening);
    if (opening) {
      // Move focus into the panel once it is rendered; cdkTrapFocus then keeps Tab inside it.
      afterNextRender(() => this.mobileMenu()?.nativeElement.querySelector<HTMLElement>('a, button')?.focus(), {
        injector: this.injector,
      });
    }
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
    this.menuButton()?.nativeElement.focus();
  }

  protected signIn(): void {
    void this.auth.signIn(this.router.url).catch(() => undefined);
  }

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
