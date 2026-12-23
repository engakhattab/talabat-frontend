import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent } from '@talabat/shared-ui';

import { ProfileStore } from '../core/profile/profile.store';
import { MAIN_LINKS } from './main-links';
import { injectWideLayout } from './wide-layout';

/**
 * The top row of every Customer page (DESIGN.md §5.4). A wide screen has the links here; a phone has them as tabs
 * (`TabBarComponent`). The customer's name and "Sign out" stay here until the "You" page has them (T6).
 */
@Component({
  selector: 'tal-header',
  imports: [ButtonComponent, LogoComponent, RouterLink, RouterLinkActive],
  template: `
    <header class="border-b border-line bg-canvas pt-[env(safe-area-inset-top)]">
      <div class="mx-auto flex min-h-16 w-full max-w-6xl items-center gap-4 px-5 py-2 md:gap-6">
        <a class="flex min-h-[42px] shrink-0 items-center rounded-tal-xs text-hibiscus no-underline" routerLink="/restaurants">
          <tal-logo class="text-[2.125rem]" />
        </a>

        @if (isWide()) {
          <nav class="ms-auto" aria-label="Main navigation">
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

        <div class="flex min-w-0 items-center gap-2" [class.ms-auto]="!isWide()">
          @if (signedIn()) {
            @if (isWide()) {
              <span class="min-w-0 max-w-44 truncate text-sm text-muted-ink" [title]="customerName()">{{ customerName() }}</span>
            }
            <tal-button variant="ghost" [busy]="auth.busy()" (pressed)="signOut()">Sign out</tal-button>
          } @else {
            <tal-button [busy]="auth.busy()" (pressed)="signIn()">Sign in</tal-button>
          }
        </div>
      </div>
    </header>
  `,
})
export class HeaderComponent {
  protected readonly auth = inject(AuthStore);
  private readonly profileStore = inject(ProfileStore);
  private readonly router = inject(Router);

  protected readonly links = MAIN_LINKS;
  protected readonly isWide = injectWideLayout();
  protected readonly signedIn = computed(() => this.auth.initialized() && this.auth.isAuthenticated());
  protected readonly customerName = computed(
    () => this.profileStore.profile()?.fullName || this.auth.user()?.displayName || 'Signed in',
  );

  protected signIn(): void {
    void this.auth.signIn(this.router.url).catch(() => undefined);
  }

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
