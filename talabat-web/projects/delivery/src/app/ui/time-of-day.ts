import { formatDateTime } from '@talabat/shared-util';

/** "8:29 PM", in the phone's own time. */
export function timeOfDay(instant: Date | string): string {
  return formatDateTime(instant, 'en-US', { timeStyle: 'short' });
}
