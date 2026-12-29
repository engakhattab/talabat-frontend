import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

import { OWNER_AUTH_OPTIONS } from './owner-auth-options';

/**
 * Starts a sign-in from a button. When it cannot start, the person gets `/signin-unavailable`, as they do from
 * `authGuard`; without this, the button would come back and nobody would know why.
 */
@Injectable({ providedIn: 'root' })
export class SignInStarter {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  start(returnUrl: string = OWNER_AUTH_OPTIONS.fallbackUrl): void {
    void this.auth.signIn(returnUrl).catch(() => this.router.navigateByUrl(OWNER_AUTH_OPTIONS.signInUnavailableUrl));
  }
}
