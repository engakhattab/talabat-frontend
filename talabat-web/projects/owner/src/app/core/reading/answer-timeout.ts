/**
 * A request without an answer for so long has failed. Without a limit, one lost answer would stop the polling while the
 * page still looks up to date, or keep a button busy until the browser gives up.
 */
export const ANSWER_TIMEOUT_MS = 20_000;
