/** What the screen reports back after one attempt: closed (sent, or the delivery moved on), or kept with a message. */
export type FailureReportOutcome = { readonly kind: 'close' } | { readonly kind: 'keep'; readonly message: string };
