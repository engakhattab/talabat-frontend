import { waitingTime } from './waiting-time';

/** The last three minutes, and after the deadline. The order bar and the line around a ticket turn red together. */
export function isUrgent(time: ReturnType<typeof waitingTime> | null): boolean {
  return time !== null && time.state !== 'waiting';
}
