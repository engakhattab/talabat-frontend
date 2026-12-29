import { OpeningHoursResponse } from '@talabat/api-owner';

import { HoursDraft } from './hours-draft';

const MINUTES = /^\d{2}:\d{2}/;

/** The hours of the API as the fields show them, without the seconds. */
export function toHoursDraft({ opensAt, closesAt }: OpeningHoursResponse): HoursDraft {
  return { opens: MINUTES.exec(opensAt)?.[0] ?? '', closes: MINUTES.exec(closesAt)?.[0] ?? '' };
}
