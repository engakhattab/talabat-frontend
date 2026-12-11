import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { BASE_PATH } from '@talabat/api-delivery';
import { APP_CONFIG, provideAppConfig } from '@talabat/core-config';

import { DELIVERY_POLL_INTERVALS } from './delivery-poll-intervals';
import { DELIVERY_POLL_KEYS } from './delivery-poll-keys';

/** Runtime config for the Delivery app: the app-neutral keys plus the Delivery's polling keys. */
export function provideDeliveryConfig(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppConfig({ pollKeys: DELIVERY_POLL_KEYS, pollIntervals: DELIVERY_POLL_INTERVALS }),
    { provide: BASE_PATH, useFactory: () => inject(APP_CONFIG).apiBaseUrl },
  ]);
}
