import { AuthAppOptions } from '@talabat/core-auth';

/**
 * The Delivery's auth settings for core-auth (design D5): only `/api/agent` gets the token; the queue is the fallback.
 * The queue is behind `authGuard`, so a sign-in that cannot start goes to a screen of its own without a guard (#61).
 */
export const DELIVERY_AUTH_OPTIONS: AuthAppOptions = {
  protectedPathPrefix: '/api/agent',
  fallbackUrl: '/queue',
  signInUnavailableUrl: '/signin-unavailable',
};
