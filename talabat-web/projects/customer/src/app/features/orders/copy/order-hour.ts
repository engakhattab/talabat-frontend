import { formatDateTime } from '@talabat/shared-util';

/** "8:12 PM". A receipt is read on another day, so it says which half of the day it was (specs/008, D30). */
export function orderHour(moment: string): string {
  return formatDateTime(moment, 'en-US', { hour: 'numeric', minute: '2-digit' });
}
