import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { BottomNavComponent } from './bottom-nav.component';

/**
 * The Delivery shell (DESIGN.md section 8.1): a handset-width column, centred on wide screens, with a slim brand
 * bar holding Sign out (user story 3: from any screen), the routed page and the bottom navigation. The safe-area
 * insets are padded by the skin's classes.
 */
@Component({
  selector: 'tal-delivery-shell',
  imports: [BottomNavComponent, ButtonComponent, RouterOutlet],
  template: `
    <div class="tal-ops-shell">
      <a
        href="#main-content"
        class="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:rounded-tal-sm focus:bg-action focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>
      <header class="tal-ops-header">
        <span class="font-display text-2xl font-medium">Talabat</span>
        <span class="rounded-tal-sm bg-ink px-2 text-sm font-semibold text-cream">Agent</span>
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
