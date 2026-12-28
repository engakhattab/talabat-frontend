/**
 * A polled read without an answer for so long has failed. The next poll waits for the outcome of the last one, so
 * without a limit one lost answer would stop the polling, and the page would still look up to date.
 */
export const READ_TIMEOUT_MS = 20_000;
