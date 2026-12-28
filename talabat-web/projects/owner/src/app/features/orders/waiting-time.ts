import { OwnerActiveOrderResponse } from '@talabat/api-owner';

/** From here on an answer is urgent (DESIGN.md §8.2: the last three minutes). */
const URGENT_SECONDS = 3 * 60;

export interface WaitingTime {
  readonly state: 'waiting' | 'urgent' | 'late';
  /** "2:48", the time left. Empty when late. */
  readonly clock: string;
  /** How much of the time is left, from 0 to 100. */
  readonly percentLeft: number;
  /** "Late by 3 minutes". Empty before the deadline. */
  readonly lateBy: string;
}

/**
 * The time left to answer an order (specs/009 D18). The deadline is the server's and the clock is the device's, so this
 * is a help and not a rule: only the server knows whether the order can still be accepted.
 */
export function waitingTime(order: OwnerActiveOrderResponse, now: number): WaitingTime {
  const deadline = Date.parse(order.acceptanceDeadline);
  const left = Math.ceil((deadline - now) / 1000);
  if (left <= 0) return { state: 'late', clock: '', percentLeft: 0, lateBy: lateBy(Math.floor((now - deadline) / 60_000)) };

  const whole = (deadline - Date.parse(order.placedAt)) / 1000;
  return {
    state: left <= URGENT_SECONDS ? 'urgent' : 'waiting',
    clock: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`,
    percentLeft: whole > 0 ? Math.min(100, (left / whole) * 100) : 100,
    lateBy: '',
  };
}

function lateBy(minutes: number): string {
  if (minutes < 1) return 'Late by less than a minute';
  return `Late by ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}
