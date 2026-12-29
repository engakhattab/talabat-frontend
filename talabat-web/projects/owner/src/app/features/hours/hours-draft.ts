import { OpeningHoursResponse } from '@talabat/api-owner';

/** What the two time fields hold: "13:30", or nothing. */
export interface HoursDraft {
  readonly opens: string;
  readonly closes: string;
}

const MINUTES = /^\d{2}:\d{2}/;

export function draftOf({ opensAt, closesAt }: OpeningHoursResponse): HoursDraft {
  return { opens: MINUTES.exec(opensAt)?.[0] ?? '', closes: MINUTES.exec(closesAt)?.[0] ?? '' };
}

/** A time nobody touched goes back as it came: the end of the day is "23:59:59.9999999", which the field can't hold. */
export function hoursOf(draft: HoursDraft, before: OpeningHoursResponse): OpeningHoursResponse {
  const shown = draftOf(before);
  return {
    opensAt: draft.opens === shown.opens ? before.opensAt : `${draft.opens}:00`,
    closesAt: draft.closes === shown.closes ? before.closesAt : `${draft.closes}:00`,
  };
}
