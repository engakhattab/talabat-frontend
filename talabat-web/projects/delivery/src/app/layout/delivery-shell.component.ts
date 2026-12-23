import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent } from '@talabat/shared-ui';

import { BottomNavComponent } from './bottom-nav.component';

/**
 * The Delivery shell (DESIGN.md section 8.1): a handset-width column, centred on wide screens, with a slim brand
 * bar holding Sign out (user story 3: from any screen), the routed page and the bottom navigation. The safe-area
 * insets are padded by the skin's classes.
 */
@Component({
  selector: 'tal-delivery-shell',
  imports: [BottomNavComponent, ButtonComponent, LogoComponent, RouterOutlet],
  template: `
    <div class="tal-ops-shell">
      <a
        href="#main-content"
        class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:start-2 focus:top-2 focus:rounded-tal-sm focus:bg-action focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>
      <header class="tal-ops-header tal-on-night">
        <tal-logo class="text-3xl" />
        <span class="rounded-tal-xs bg-saffron px-2 py-0.5 text-sm font-semibold text-ink">Agent</span>
        <tal-button class="ms-auto" variant="ghost" (pressed)="signOut()">Sign out</tal-button>
      </header>
      <main id="main-content" class="tal-ops-main">
        <router-outlet />
      </main>
      <tal-bottom-nav />
    </div>
  `,
})
export class DeliveryShellComponent {
  private readonly auth = inject(AuthStore);

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
