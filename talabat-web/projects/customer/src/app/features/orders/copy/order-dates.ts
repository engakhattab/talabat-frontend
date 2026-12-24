import { formatDateTime } from '@talabat/shared-util';

/** "19 December", with the year when it isn't this one. */
export function orderDay(placedAt: string): string {
  const isThisYear = new Date(placedAt).getFullYear() === new Date().getFullYear();
  return formatDateTime(placedAt, 'en-GB', { day: 'numeric', month: 'long', ...(isThisYear ? {} : { year: 'numeric' }) });
}

/** "8:12 PM". A receipt is read on another day, so it says which half of the day it was (specs/008, D30). */
export function orderHour(moment: string): string {
  return formatDateTime(moment, 'en-US', { hour: 'numeric', minute: '2-digit' });
}
