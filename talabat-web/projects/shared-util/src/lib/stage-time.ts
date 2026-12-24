/**
 * Writes the moment a stage happened as "8:14", in the zone of the reader and without AM or PM (DESIGN.md §3.1): it is
 * today's order, and the clock is on the wall. Returns `null` when nobody recorded a time, so nobody shows a guess.
 */
export function formatStageTime(value: string | null | undefined): string | null {
  const date = new Date(value ?? '');
  if (Number.isNaN(date.getTime())) return null;

  return `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}`;
}
