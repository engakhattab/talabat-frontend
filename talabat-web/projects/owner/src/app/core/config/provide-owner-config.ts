import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { BASE_PATH } from '@talabat/api-owner';
import { APP_CONFIG, provideAppConfig } from '@talabat/core-config';

import { OWNER_POLL_INTERVALS } from './owner-poll-intervals';
import { OWNER_POLL_KEYS } from './owner-poll-keys';
import { OWNER_URL_KEYS } from './owner-url-keys';
import { OWNER_URLS } from './owner-urls';

/** Runtime config for the Owner app: the app-neutral keys plus the Owner's polling keys and the address of the photos. */
export function provideOwnerConfig(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppConfig({
      pollKeys: OWNER_POLL_KEYS,
      pollIntervals: OWNER_POLL_INTERVALS,
      urls: { keys: OWNER_URL_KEYS, token: OWNER_URLS },
    }),
    { provide: BASE_PATH, useFactory: () => inject(APP_CONFIG).apiBaseUrl },
  ]);
}
