const CLOCK_TIME = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

/**
 * Writes a clock time of the API ("23:00:00", or "23:59:59.9999999" for the end of the day) as "11:00 PM".
 *
 * It is a time on the wall of the kitchen, without a date or a zone, so it never becomes a `Date`: that would move it
 * to the zone of the reader. Returns `null` for anything that is not a clock time, so nobody shows a wrong hour.
 */
export function formatClockTime(value: string | null | undefined): string | null {
  const parts = CLOCK_TIME.exec(value ?? '');
  const hour = Number(parts?.[1]);
  const minutes = parts?.[2];
  if (minutes === undefined || hour > 23 || Number(minutes) > 59) return null;

  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`;
}
