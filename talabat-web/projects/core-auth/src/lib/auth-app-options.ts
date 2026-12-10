import { InjectionToken } from '@angular/core';

/**
 * What each app tells core-auth about itself (design D5). core-auth knows no app's routes or API paths.
 *
 * - `protectedPathPrefix`: the one API path prefix that receives the bearer token, under `apiBaseUrl`
 *   (for example `/api/agent`). It must start with `/` and must not end with `/`.
 * - `fallbackUrl`: the in-app route used when a return URL is unsafe or sign-in cannot start.
 */
export interface AuthAppOptions {
  readonly protectedPathPrefix: string;
  readonly fallbackUrl: string;
}

export const AUTH_APP_OPTIONS = new InjectionToken<AuthAppOptions>('AUTH_APP_OPTIONS');
