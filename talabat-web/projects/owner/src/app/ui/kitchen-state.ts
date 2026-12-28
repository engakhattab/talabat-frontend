import { OwnedRestaurantResponse } from '@talabat/api-owner';
import { StatusChipTone } from '@talabat/shared-ui';
import { formatClockTime } from '@talabat/shared-util';

/** How a kitchen is described everywhere: the tag beside its name, and the line and the plate in the list. */
export interface KitchenState {
  readonly open: boolean;
  readonly words: string;
  readonly tone: StatusChipTone;
}

/**
 * Words the state the server sent. `isOpen` is the server's answer and is never worked out from the hours. The order
 * matters: customers don't see an unlisted kitchen at all, and a pause wins over the hours.
 */
export function kitchenState(kitchen: OwnedRestaurantResponse): KitchenState {
  if (!kitchen.isListed) return { open: false, words: 'Not on the market yet', tone: 'neutral' };
  if (kitchen.isPaused) return { open: false, words: 'Paused', tone: 'neutral' };
  if (kitchen.isOpen) {
    const closes = formatClockTime(kitchen.openingHours.closesAt);
    return { open: true, words: closes ? `Open till ${closes}` : 'Open', tone: 'success' };
  }
  const opens = formatClockTime(kitchen.openingHours.opensAt);
  return { open: false, words: opens ? `Opens at ${opens}` : 'Closed', tone: 'neutral' };
}
