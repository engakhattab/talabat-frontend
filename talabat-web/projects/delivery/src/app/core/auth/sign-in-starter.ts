import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

import { DELIVERY_AUTH_OPTIONS } from './delivery-auth-options';

/**
 * Starts a sign-in from a button. When it cannot start, the agent gets `/signin-unavailable`, as they do from
 * `authGuard`, so the same problem always has the same screen.
 */
@Injectable({ providedIn: 'root' })
export class SignInStarter {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  start(): void {
    void this.auth
      .signIn(DELIVERY_AUTH_OPTIONS.fallbackUrl)
      .catch(() => this.router.navigateByUrl(DELIVERY_AUTH_OPTIONS.signInUnavailableUrl));
  }
}
