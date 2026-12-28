import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { BASE_PATH } from '@talabat/api-owner';
import { APP_CONFIG, provideAppConfig } from '@talabat/core-config';

import { OWNER_POLL_INTERVALS } from './owner-poll-intervals';
import { OWNER_POLL_KEYS } from './owner-poll-keys';

/** Runtime config for the Owner app: the app-neutral keys plus the Owner's polling keys. */
export function provideOwnerConfig(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppConfig({ pollKeys: OWNER_POLL_KEYS, pollIntervals: OWNER_POLL_INTERVALS }),
    { provide: BASE_PATH, useFactory: () => inject(APP_CONFIG).apiBaseUrl },
  ]);
}
