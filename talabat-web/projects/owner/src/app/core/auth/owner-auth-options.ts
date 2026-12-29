import { AuthAppOptions } from '@talabat/core-auth';

/**
 * The Owner app's auth settings for core-auth (specs/009 D7): only `/api/owner` gets the token; the orders are the fallback.
 * The orders are behind `authGuard`, so a sign-in that cannot start goes to a screen of its own that is not (#61).
 */
export const OWNER_AUTH_OPTIONS: AuthAppOptions = {
  protectedPathPrefix: '/api/owner',
  fallbackUrl: '/orders',
  signInUnavailableUrl: '/signin-unavailable',
};
