import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent } from '@talabat/shared-ui';

/**
 * The frame for the screens a person sees before they are an agent at work: the sign-in and sign-out callbacks and
 * the Delivery Agent Application. Same handset column and brand bar as the Delivery shell, but no bottom
 * navigation, because none of the agent's screens is open to them yet. A route that holds a session (`/application`)
 * sets `data.signOut`, so Sign out is in the bar in every state of that page (user story 3); the sign-in and sign-out
 * callbacks have no session to end, so they show none.
 */
@Component({
  selector: 'tal-access-shell',
  imports: [ButtonComponent, LogoComponent, RouterOutlet],
  template: `
    <div class="tal-ops-shell">
      <header class="tal-ops-header tal-on-night">
        <tal-logo class="text-3xl" />
        <span class="rounded-tal-xs bg-saffron px-2 py-0.5 text-sm font-semibold text-ink">Agent</span>
        @if (showSignOut) {
          <tal-button class="ms-auto" variant="ghost" (pressed)="signOut()">Sign out</tal-button>
        }
      </header>
      <main id="main-content" class="tal-ops-main tal-ops-body">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AccessShellComponent {
  private readonly auth = inject(AuthStore);
  protected readonly showSignOut = inject(ActivatedRoute).snapshot.data['signOut'] === true;

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
