import { InjectionToken } from '@angular/core';
import { PollIntervals } from '@talabat/core-config';

/** The Customer's own runtime-config polling keys (spec D13): order details and order list. */
export const CUSTOMER_POLL_KEYS = ['orderStatusPollMs', 'orderListPollMs'] as const;

export type CustomerPollIntervals = PollIntervals<(typeof CUSTOMER_POLL_KEYS)[number]>;

export const CUSTOMER_POLL_INTERVALS = new InjectionToken<CustomerPollIntervals>('CUSTOMER_POLL_INTERVALS');
