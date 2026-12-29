import {
  EnvironmentProviders,
  InjectionToken,
  inject,
  makeEnvironmentProviders,
  Provider,
  provideAppInitializer,
} from '@angular/core';

import { APP_CONFIG, APP_CONFIG_READY, AppConfig, AppUrls, PollIntervals } from './app-config';

const NEUTRAL_CONFIG_KEYS = ['identityAuthority', 'apiBaseUrl', 'clientId', 'scopes'] as const;

/** The parsed runtime config: the app-neutral part, and the app's own poll intervals and addresses. */
export interface ParsedAppConfig<K extends string, U extends string = never> {
  readonly config: AppConfig;
  readonly pollIntervals: PollIntervals<K>;
  readonly urls: AppUrls<U>;
}

/** The keys an app owns, and the tokens through which the app reads their values. */
export interface AppConfigOptions<K extends string, U extends string = never> {
  readonly pollKeys: readonly K[];
  readonly pollIntervals: InjectionToken<PollIntervals<K>>;
  /** Addresses besides the API's. An app without any leaves this out. */
  readonly urls?: { readonly keys: readonly U[]; readonly token: InjectionToken<AppUrls<U>> };
}

export class AppConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AppConfigError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertOnlyPublicKeys(value: Record<string, unknown>, publicKeys: readonly string[]): void {
  for (const key of Object.keys(value)) {
    if (!publicKeys.includes(key)) {
      throw new AppConfigError(`Invalid runtime config: unexpected key "${key}"`);
    }
  }
  for (const key of publicKeys) {
    if (!(key in value)) {
      throw new AppConfigError(`Invalid runtime config: missing key "${key}"`);
    }
  }
}

function assertNonEmptyString(value: unknown, key: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppConfigError(`Invalid runtime config: "${key}" must be a non-empty string`);
  }
}

function assertAbsoluteHttpUrl(value: unknown, key: string): asserts value is string {
  assertNonEmptyString(value, key);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new AppConfigError(`Invalid runtime config: "${key}" must be an absolute URL`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AppConfigError(`Invalid runtime config: "${key}" must use http or https`);
  }
}

function assertPositiveInteger(value: unknown, key: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new AppConfigError(`Invalid runtime config: "${key}" must be a positive integer`);
  }
}

/**
 * Validates the runtime config strictly: exactly the app-neutral keys plus the poll and address keys the app owns.
 * Any other key (a secret, a typo, a key named for one app) is rejected.
 */
export function parseAppConfig<K extends string = never, U extends string = never>(
  value: unknown,
  pollKeys: readonly K[] = [],
  urlKeys: readonly U[] = [],
): ParsedAppConfig<K, U> {
  if (!isRecord(value)) {
    throw new AppConfigError('Invalid runtime config: expected a JSON object');
  }
  for (const key of [...pollKeys, ...urlKeys]) {
    if ((NEUTRAL_CONFIG_KEYS as readonly string[]).includes(key)) {
      throw new AppConfigError(`Invalid runtime config: app key "${key}" shadows an app-neutral key`);
    }
  }
  assertOnlyPublicKeys(value, [...NEUTRAL_CONFIG_KEYS, ...pollKeys, ...urlKeys]);
  const identityAuthority = value['identityAuthority'];
  const apiBaseUrl = value['apiBaseUrl'];
  const clientId = value['clientId'];
  const scopes = value['scopes'];
  assertAbsoluteHttpUrl(identityAuthority, 'identityAuthority');
  assertAbsoluteHttpUrl(apiBaseUrl, 'apiBaseUrl');
  assertNonEmptyString(clientId, 'clientId');
  assertNonEmptyString(scopes, 'scopes');

  const intervals: Partial<Record<K, number>> = {};
  for (const key of pollKeys) {
    const interval = value[key];
    assertPositiveInteger(interval, key);
    intervals[key] = interval;
  }

  const urls: Partial<Record<U, string>> = {};
  for (const key of urlKeys) {
    const url = value[key];
    assertAbsoluteHttpUrl(url, key);
    urls[key] = url;
  }

  return {
    config: { identityAuthority, apiBaseUrl, clientId, scopes },
    // Every key was assigned above, so the partial records are complete.
    pollIntervals: intervals as PollIntervals<K>,
    urls: urls as AppUrls<U>,
  };
}

/**
 * Loads `/assets/config.json` before the app starts and exposes the app-neutral part as `APP_CONFIG`.
 * An app with keys of its own names them in `options` and reads their values from its own tokens.
 */
export function provideAppConfig<K extends string = never, U extends string = never>(
  options?: AppConfigOptions<K, U>,
): EnvironmentProviders {
  let parsed: ParsedAppConfig<K, U> | undefined;
  const loaded = (): ParsedAppConfig<K, U> => {
    if (!parsed) throw new AppConfigError('APP_CONFIG read before initialisation');
    return parsed;
  };
  const ownProviders: Provider[] = options
    ? [{ provide: options.pollIntervals, useFactory: () => loaded().pollIntervals }]
    : [];
  if (options?.urls) ownProviders.push({ provide: options.urls.token, useFactory: () => loaded().urls });

  return makeEnvironmentProviders([
    {
      provide: APP_CONFIG_READY,
      useFactory: () =>
        (async () => {
          let res: Response;
          try {
            res = await fetch('/assets/config.json');
          } catch {
            throw new AppConfigError('Invalid runtime config: config fetch was rejected');
          }
          if (!res.ok) {
            throw new AppConfigError(`Invalid runtime config: load failed with status ${res.status}`);
          }
          let body: unknown;
          try {
            body = await res.json();
          } catch {
            throw new AppConfigError('Invalid runtime config: response is not valid JSON');
          }
          parsed = parseAppConfig(body, options?.pollKeys ?? [], options?.urls?.keys ?? []);
        })(),
    },
    provideAppInitializer(() => inject(APP_CONFIG_READY)),
    { provide: APP_CONFIG, useFactory: () => loaded().config },
    ...ownProviders,
  ]);
}
