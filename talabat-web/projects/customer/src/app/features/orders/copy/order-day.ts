import { formatDateTime } from '@talabat/shared-util';

/** "19 December", with the year when it isn't this one. */
export function orderDay(placedAt: string): string {
  const isThisYear = new Date(placedAt).getFullYear() === new Date().getFullYear();
  return formatDateTime(placedAt, 'en-GB', { day: 'numeric', month: 'long', ...(isThisYear ? {} : { year: 'numeric' }) });
}
