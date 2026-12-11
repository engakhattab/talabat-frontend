import { PollIntervals } from '@talabat/core-config';

import { DELIVERY_POLL_KEYS } from './delivery-poll-keys';

/** The Delivery's polling intervals, one per key in `DELIVERY_POLL_KEYS`. */
export type DeliveryPollIntervals = PollIntervals<(typeof DELIVERY_POLL_KEYS)[number]>;
