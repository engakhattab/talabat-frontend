import { PollIntervals } from '@talabat/core-config';

import { OWNER_POLL_KEYS } from './owner-poll-keys';

/** The Owner's polling intervals, one per key in `OWNER_POLL_KEYS`. */
export type OwnerPollIntervals = PollIntervals<(typeof OWNER_POLL_KEYS)[number]>;
