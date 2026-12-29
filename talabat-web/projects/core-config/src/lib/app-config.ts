import { InjectionToken } from '@angular/core';

/** The app-neutral runtime config every app supplies (design D5). App-specific keys never live here. */
export interface AppConfig {
  readonly identityAuthority: string;
  /** Base URL of the one API this app calls (the generated client's `BASE_PATH`). */
  readonly apiBaseUrl: string;
  readonly clientId: string;
  readonly scopes: string;
}

/** Polling intervals in milliseconds, keyed by names the app owns (for example `queuePollMs`). */
export type PollIntervals<K extends string> = { readonly [P in K]: number };

/** Absolute http(s) addresses besides the API, keyed by names the app owns (for example `photosBaseUrl`). */
export type AppUrls<U extends string> = { readonly [P in U]: string };

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');
export const APP_CONFIG_READY = new InjectionToken<Promise<void>>('APP_CONFIG_READY');
