import { OpeningHoursResponse } from '@talabat/api-owner';

import { HoursDraft } from './hours-draft';
import { toHoursDraft } from './to-hours-draft';

/** A time nobody touched goes back as it came: the end of the day is "23:59:59.9999999", which the field can't hold. */
export function toOpeningHours(draft: HoursDraft, before: OpeningHoursResponse): OpeningHoursResponse {
  const shown = toHoursDraft(before);
  return {
    opensAt: draft.opens === shown.opens ? before.opensAt : `${draft.opens}:00`,
    closesAt: draft.closes === shown.closes ? before.closesAt : `${draft.closes}:00`,
  };
}
