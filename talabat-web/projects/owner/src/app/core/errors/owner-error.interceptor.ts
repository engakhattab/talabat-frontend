import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { HttpTransportError, isHttpTransportError } from '@talabat/core-http';
import { catchError, throwError } from 'rxjs';

import { OwnerAccessStore } from '../access/owner-access.store';
import { OwnerError } from './owner-error';
import { OwnerErrorCode } from './owner-error-code';
import { publicErrorTitle } from './public-error-title';

/**
 * Maps core-http's untrusted transport error to the app's typed `OwnerError`. Listed before
 * `problemDetailsInterceptor`, so it sees the error after core-http has built it, and after `authInterceptor` in the
 * chain order, so the auth store still sees the 401/403 status it clears the session on.
 *
 * Only a backend code the Owner app knows keeps the backend title and detail; any other code becomes `Unknown`
 * with fixed public copy. A 401 or 403 carries no domain code, so it gets a typed one from its status here.
 * A 403 is also reported to `OwnerAccessStore`, because on any call it leads to the no-kitchen page (specs/009 D8).
 */
export const ownerErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const access = inject(OwnerAccessStore);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (!isHttpTransportError(error)) return throwError(() => error);
      const ownerError = toOwnerError(error);
      if (ownerError.code === OwnerErrorCode.AccessDenied) access.refuse();
      return throwError(() => ownerError);
    }),
  );
};

function toOwnerError(error: HttpTransportError): OwnerError {
  if (error.isNetworkError) {
    return { status: 0, code: OwnerErrorCode.Unknown, title: 'Cannot reach the server', isNetworkError: true };
  }
  if (error.status === 401) {
    return { status: 401, code: OwnerErrorCode.SessionExpired, title: 'Your session has ended', isNetworkError: false };
  }
  if (error.status === 403) {
    return { status: 403, code: OwnerErrorCode.AccessDenied, title: 'Access unavailable', isNetworkError: false };
  }

  const code = toOwnerCode(error.errorCode);
  if (code === OwnerErrorCode.Unknown) {
    return { status: error.status, code, title: publicErrorTitle, isNetworkError: false };
  }
  return {
    status: error.status,
    code,
    title: error.title ?? publicErrorTitle,
    detail: error.detail,
    isNetworkError: false,
  };
}

function toOwnerCode(errorCode: string | undefined): OwnerErrorCode {
  const derivedOnly: readonly string[] = [
    OwnerErrorCode.SessionExpired,
    OwnerErrorCode.AccessDenied,
    OwnerErrorCode.Unknown,
  ];
  return errorCode !== undefined && Object.hasOwn(OwnerErrorCode, errorCode) && !derivedOnly.includes(errorCode)
    ? OwnerErrorCode[errorCode as keyof typeof OwnerErrorCode]
    : OwnerErrorCode.Unknown;
}
