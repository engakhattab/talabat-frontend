import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

import { HttpTransportError } from './http-transport-error';

/** Turns every failed response into an app-neutral `HttpTransportError` (design D5). */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(catchError((e: HttpErrorResponse) => throwError(() => toTransportError(e))));

function toTransportError(e: HttpErrorResponse): HttpTransportError {
  if (e.status === 0) {
    return {
      kind: 'http-transport',
      status: 0,
      errorCode: undefined,
      title: undefined,
      detail: undefined,
      isNetworkError: true,
      body: undefined,
    };
  }

  const body: unknown = e.error;
  return {
    kind: 'http-transport',
    status: e.status,
    errorCode: stringField(body, 'errorCode') || undefined,
    title: stringField(body, 'title'),
    detail: stringField(body, 'detail'),
    isNetworkError: false,
    body,
  };
}

function stringField(body: unknown, key: string): string | undefined {
  if (typeof body !== 'object' || body === null || !(key in body)) return undefined;
  const value: unknown = (body as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
}
