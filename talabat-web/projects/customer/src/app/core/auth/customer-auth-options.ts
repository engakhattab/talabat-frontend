import { AuthAppOptions } from '@talabat/core-auth';

/**
 * The Customer's auth settings for core-auth: only `/api/me` gets the token. The catalog is the fallback route, and
 * because it is public it is also where a person lands when sign-in cannot start.
 */
export const CUSTOMER_AUTH_OPTIONS: AuthAppOptions = {
  protectedPathPrefix: '/api/me',
  fallbackUrl: '/restaurants',
  signInUnavailableUrl: '/restaurants',
};
