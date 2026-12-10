import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthStore } from './auth.store';
import { AUTH_APP_OPTIONS } from './auth-app-options';
import { safeReturnUrl } from './return-url';

const CALLBACK_ROUTES = new Set(['/signin-callback', '/signout-callback']);

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const { fallbackUrl } = inject(AUTH_APP_OPTIONS);
  const requestedPath = state.url.split(/[?#]/u, 1)[0] ?? '';

  if (CALLBACK_ROUTES.has(requestedPath)) {
    return router.parseUrl(fallbackUrl);
  }

  const target = safeReturnUrl(state.url, fallbackUrl);

  await auth.initialize();
  if (auth.isAuthenticated()) return true;
  if (auth.error()?.code === 'initialization_failed') return router.parseUrl(fallbackUrl);

  try {
    await auth.signIn(target);
  } catch {
    return router.parseUrl(fallbackUrl);
  }
  return false;
};
