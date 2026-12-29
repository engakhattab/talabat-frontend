import { InjectionToken } from '@angular/core';

import { OwnerPollIntervals } from './owner-poll-interval-values';

/** The Owner's polling intervals, read from runtime config by `provideOwnerConfig`. */
export const OWNER_POLL_INTERVALS = new InjectionToken<OwnerPollIntervals>('OWNER_POLL_INTERVALS');
