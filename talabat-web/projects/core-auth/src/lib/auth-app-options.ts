import { InjectionToken } from '@angular/core';

/**
 * What each app tells core-auth about itself (design D5). core-auth knows no app's routes or API paths.
 *
 * - `protectedPathPrefix`: the one API path prefix that receives the bearer token, under `apiBaseUrl`
 *   (for example `/api/agent`). It must start with `/` and must not end with `/`.
 * - `fallbackUrl`: the in-app route used when a return URL is unsafe. It may be behind `authGuard`.
 * - `signInUnavailableUrl`: the in-app route `authGuard` leaves for when sign-in cannot start, for example because
 *   Identity cannot be reached. It must not be behind `authGuard`, or the guard would start a sign-in again, for ever
 *   (#61). It is required, so every app has to choose; an app with a public fallback route can name that one.
 */
export interface AuthAppOptions {
  readonly protectedPathPrefix: string;
  readonly fallbackUrl: string;
  readonly signInUnavailableUrl: string;
}

export const AUTH_APP_OPTIONS = new InjectionToken<AuthAppOptions>('AUTH_APP_OPTIONS');
