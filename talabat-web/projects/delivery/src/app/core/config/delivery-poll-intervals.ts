import { InjectionToken } from '@angular/core';
import { PollIntervals } from '@talabat/core-config';

/** The Delivery's own runtime-config polling keys (design D15): the queue and the active delivery. */
export const DELIVERY_POLL_KEYS = ['queuePollMs', 'activeDeliveryPollMs'] as const;

export type DeliveryPollIntervals = PollIntervals<(typeof DELIVERY_POLL_KEYS)[number]>;

export const DELIVERY_POLL_INTERVALS = new InjectionToken<DeliveryPollIntervals>('DELIVERY_POLL_INTERVALS');
