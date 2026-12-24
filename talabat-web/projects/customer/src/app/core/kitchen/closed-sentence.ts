import { MenuResponse, RestaurantOpenState } from '@talabat/api-customer';

import { isClosed, openStateWords } from './open-state-copy';

/** Why this kitchen takes no order now, in one sentence, or `null` while it does. */
export function closedSentence(menu: MenuResponse): string | null {
  if (!isClosed(menu)) return null;
  if (menu.openState === RestaurantOpenState.ClosedForNow) return `${menu.restaurantName} isn’t taking orders for now.`;
  const words = openStateWords(menu);
  return `${menu.restaurantName} is closed.${words && words !== 'Closed' ? ` ${words}.` : ''}`;
}
