import { AuthAppOptions } from '@talabat/core-auth';

/** The Customer's auth settings for core-auth: only `/api/me` gets the token; the catalog is the fallback route. */
export const CUSTOMER_AUTH_OPTIONS: AuthAppOptions = {
  protectedPathPrefix: '/api/me',
  fallbackUrl: '/restaurants',
};
