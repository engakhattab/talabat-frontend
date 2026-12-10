import { Component, inject, OnInit, signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, SpinnerComponent } from '@talabat/shared-ui';

import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';

/**
 * Identity redirects here after sign-out. The agent app has no public screen to land on, and sending a signed-out
 * person to the queue would start a new sign-in at once, so the page stays here until the agent signs in again.
 */
@Component({
  selector: 'tal-signout-callback-page',
  imports: [ButtonComponent, SpinnerComponent],
  template: `
    <section class="text-center" aria-live="polite">
      @if (completed()) {
        <h1 class="tal-ops-page-title">You are signed out</h1>
        <p class="text-muted-ink">Nobody can act as you on this phone until you sign in again.</p>
        <tal-button class="mt-6 w-full" size="lg" (pressed)="signIn()">Sign in</tal-button>
      } @else {
        <tal-spinner label="Completing sign-out" />
        <h1 class="tal-ops-page-title mt-3">Signing you out</h1>
      }
    </section>
  `,
})
export class SignoutCallbackPage implements OnInit {
  private readonly auth = inject(AuthStore);
  protected readonly completed = signal(false);

  ngOnInit(): void {
    void this.processCallback();
  }

  protected signIn(): void {
    void this.auth.signIn(DELIVERY_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }

  private async processCallback(): Promise<void> {
    await this.auth.completeSignOutCallback(window.location.href);
    window.history.replaceState(null, '', '/signout-callback');
    this.completed.set(true);
  }
}
