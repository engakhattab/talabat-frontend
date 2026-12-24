import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent } from '@talabat/shared-ui';

import { BottomNavComponent } from './bottom-nav.component';

/**
 * The Delivery shell (DESIGN.md section 8.1): a handset-width column, centred on wide screens, with the routed
 * page, which brings its own dark header (boards 66 and 67), then a quiet foot with Sign out (specs/007 user story 3:
 * from any screen), and the bottom navigation. The safe-area insets are padded by the skin's classes.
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
      <main id="main-content" class="tal-ops-main">
        <router-outlet />
      </main>
      <footer class="tal-ops-foot">
        <tal-logo class="text-2xl" />
        <tal-button variant="ghost" (pressed)="signOut()">Sign out</tal-button>
      </footer>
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
