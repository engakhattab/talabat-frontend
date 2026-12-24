import { DeliveryHistoryResponse } from '@talabat/api-delivery';
import { formatDateTime } from '@talabat/shared-util';

export interface HistoryDay {
  readonly title: string;
  readonly deliveries: readonly DeliveryHistoryResponse[];
}

/**
 * Puts neighbours of the same day under one title. The order is the server's, so nothing moves. The day is the one the
 * agent took the order on, in the phone's own time.
 */
export function historyDays(deliveries: readonly DeliveryHistoryResponse[], now: Date): HistoryDay[] {
  const days: { title: string; deliveries: DeliveryHistoryResponse[] }[] = [];
  for (const delivery of deliveries) {
    const title = dayTitle(delivery.assignedAt ?? delivery.deliveredAt, now);
    const last = days.at(-1);
    if (last?.title === title) last.deliveries.push(delivery);
    else days.push({ title, deliveries: [delivery] });
  }
  return days;
}

/** "Today", "22 December", or "22 December 2025" in another year. */
function dayTitle(instant: string | null, now: Date): string {
  const date = instant === null ? null : new Date(instant);
  if (date === null || Number.isNaN(date.getTime())) return 'Without a date';
  if (date.toDateString() === now.toDateString()) return 'Today';
  const year = date.getFullYear() === now.getFullYear() ? undefined : ('numeric' as const);
  return formatDateTime(date, 'en-GB', { day: 'numeric', month: 'long', year });
}
