import { Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, SpinnerComponent } from '@talabat/shared-ui';

import { OWNER_AUTH_OPTIONS } from '../../core/auth/owner-auth-options';

/**
 * Identity redirects here after sign-in (code + PKCE). The route has no guard: a guard here would start another
 * sign-in before this one finished. A failed callback waits for the person to start again, so it can never loop.
 */
@Component({
  selector: 'tal-signin-callback-page',
  imports: [ButtonComponent, SpinnerComponent],
  template: `
    <section class="text-center" aria-live="polite">
      @if (failed()) {
        <h1 class="tal-display m-0 text-[2.125rem]">Sign-in was not completed</h1>
        <p class="text-muted-ink">The response could not be verified. Start sign-in again safely.</p>
        <tal-button class="tal-button--fluid mt-6" size="lg" (pressed)="retry()">Try sign-in again</tal-button>
      } @else {
        <tal-spinner label="Completing sign-in" />
        <h1 class="tal-display mb-0 mt-3 text-[2.125rem]">Completing sign-in</h1>
      }
    </section>
  `,
})
export class SigninCallbackPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly failed = () => this.auth.error()?.code === 'callback_failed';

  ngOnInit(): void {
    void this.processCallback();
  }

  protected retry(): void {
    void this.auth.signIn(OWNER_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }

  private async processCallback(): Promise<void> {
    try {
      const destination = await this.auth.completeSignInCallback(window.location.href);
      this.clearCallbackParameters();
      await this.router.navigateByUrl(destination, { replaceUrl: true });
    } catch {
      this.clearCallbackParameters();
    }
  }

  private clearCallbackParameters(): void {
    window.history.replaceState(null, '', '/signin-callback');
  }
}
