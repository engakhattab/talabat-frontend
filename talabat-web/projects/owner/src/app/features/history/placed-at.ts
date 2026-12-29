import { formatDateTime } from '@talabat/shared-util';

/** "Yesterday, 9:14 PM", or "22 December, 9:14 PM" for an older order, in the time of the device. */
export function placedAt(instant: string, now: Date): string {
  const date = new Date(instant);
  return `${dayOf(date, now)}, ${formatDateTime(date, 'en-US', { timeStyle: 'short' })}`;
}

function dayOf(date: Date, now: Date): string {
  if (date.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  const year = date.getFullYear() === now.getFullYear() ? undefined : ('numeric' as const);
  return formatDateTime(date, 'en-GB', { day: 'numeric', month: 'long', year });
}
