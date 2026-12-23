import { RestaurantOpenState } from '@talabat/api-customer';
import { formatClockTime } from '@talabat/shared-util';

/** The part of a kitchen that says whether it cooks now. The market's list and the menu both send it. */
export interface OpenHours {
  readonly openState: RestaurantOpenState;
  readonly opensAt: string;
  readonly closesAt: string;
}

/** Closed is only what the API calls closed. An answer without a state isn't one, so nobody is turned away by a guess. */
export function isClosed({ openState }: Pick<OpenHours, 'openState'>): boolean {
  return openState === RestaurantOpenState.OutsideOpeningHours || openState === RestaurantOpenState.ClosedForNow;
}

/** "Open till 11:00 PM", "Opens at 10:00 AM", or "Closed for now" for a kitchen whose owner paused it (D4). */
export function openStateWords({ openState, opensAt, closesAt }: OpenHours): string | null {
  switch (openState) {
    case RestaurantOpenState.Open: {
      const till = formatClockTime(closesAt);
      return till ? `Open till ${till}` : 'Open now';
    }
    case RestaurantOpenState.OutsideOpeningHours: {
      const from = formatClockTime(opensAt);
      return from ? `Opens at ${from}` : 'Closed now';
    }
    case RestaurantOpenState.ClosedForNow:
      // Its hours say nothing about when the owner starts again, so there is no time to show.
      return 'Closed for now';
    default:
      return null;
  }
}
