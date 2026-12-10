import { AuthAppOptions } from '@talabat/core-auth';

/** The Delivery's auth settings for core-auth (design D5): only `/api/agent` gets the token; the queue is the fallback. */
export const DELIVERY_AUTH_OPTIONS: AuthAppOptions = {
  protectedPathPrefix: '/api/agent',
  fallbackUrl: '/queue',
};
