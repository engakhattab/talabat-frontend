import { InjectionToken } from '@angular/core';

import { DeliveryPollIntervals } from './delivery-poll-interval-values';

/** The Delivery's polling intervals, read from runtime config by `provideDeliveryConfig`. */
export const DELIVERY_POLL_INTERVALS = new InjectionToken<DeliveryPollIntervals>('DELIVERY_POLL_INTERVALS');
