import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { BASE_PATH } from '@talabat/api-customer';
import { APP_CONFIG, provideAppConfig } from '@talabat/core-config';

import { CUSTOMER_POLL_INTERVALS, CUSTOMER_POLL_KEYS } from './customer-poll-intervals';

/** Runtime config for the Customer app: the app-neutral keys plus the Customer's polling keys. */
export function provideCustomerConfig(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppConfig({ pollKeys: CUSTOMER_POLL_KEYS, pollIntervals: CUSTOMER_POLL_INTERVALS }),
    { provide: BASE_PATH, useFactory: () => inject(APP_CONFIG).apiBaseUrl },
  ]);
}
