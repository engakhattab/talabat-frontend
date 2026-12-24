import { RestaurantOpenState } from '@talabat/api-customer';

/** The heading over a tray or a dish that has to wait. A paused kitchen is "closed for now", never "has closed" (D4). */
export function closedHeading(kitchen: string, openState: RestaurantOpenState): string {
  return openState === RestaurantOpenState.ClosedForNow ? `${kitchen} is closed for now` : `${kitchen} has closed`;
}
