/**
 * A failed HTTP call, as core-http sees it: app-neutral and untrusted (design D5).
 *
 * `errorCode` is the ProblemDetails root `errorCode` exactly as the backend sent it. core-http does not know any
 * app's codes, so it never treats one as meaningful; each app maps it to its own typed union and decides which
 * title, detail and body fields it may show.
 */
export interface HttpTransportError {
  readonly kind: 'http-transport';
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  readonly errorCode: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly isNetworkError: boolean;
  /** The raw response body, for an app that expects a typed error body (for example a 422). */
  readonly body: unknown;
}

export function isHttpTransportError(error: unknown): error is HttpTransportError {
  return typeof error === 'object' && error !== null && 'kind' in error && error.kind === 'http-transport';
}
