import { Component, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { OWNER_AUTH_OPTIONS } from '../../core/auth/owner-auth-options';

/**
 * Where `authGuard` leaves for when sign-in cannot start, usually because Identity cannot be reached (#61). The Owner
 * app has no public screen to fall back to, so this one says what happened and waits. Only the person starts another
 * attempt: a retry that fails stays here and can be pressed again.
 */
@Component({
  selector: 'tal-signin-unavailable-page',
  imports: [ButtonComponent],
  template: `
    <section class="text-center">
      <h1 class="tal-display m-0 text-[2.125rem]">Sign-in is not available</h1>
      <p class="text-muted-ink">We could not start sign-in. Check your connection and try again.</p>
      <tal-button class="tal-button--fluid mt-6" size="lg" [busy]="auth.busy()" (pressed)="retry()">Try again</tal-button>
    </section>
  `,
})
export class SigninUnavailablePage {
  protected readonly auth = inject(AuthStore);

  protected retry(): void {
    void this.auth.signIn(OWNER_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }
}
