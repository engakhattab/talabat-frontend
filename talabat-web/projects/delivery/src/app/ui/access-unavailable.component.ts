import { Component, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

/**
 * The access-unavailable view (design D23, catalogue #32): the server refused this account (403 `AccessDenied`).
 * Sign out is the only action. There is no retry, because asking again gets the same answer, and no automatic
 * sign-in, because the same account would come back. Shared by `/application` and the agent's three screens.
 */
@Component({
  selector: 'tal-access-unavailable',
  imports: [ButtonComponent],
  template: `
    <h1 class="tal-ops-page-title">Access unavailable</h1>
    <p class="text-muted-ink">This account cannot use the agent app. Sign out to switch accounts.</p>
    <tal-button class="mt-6 w-full" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
  `,
})
export class AccessUnavailableComponent {
  private readonly auth = inject(AuthStore);

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
