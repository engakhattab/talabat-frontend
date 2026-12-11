import { HttpInterceptorFn } from '@angular/common/http';
import { HttpTransportError, isHttpTransportError } from '@talabat/core-http';
import { catchError, throwError } from 'rxjs';

import { DeliveryError } from './delivery-error';
import { DeliveryErrorCode } from './delivery-error-code';
import { publicErrorTitle } from './public-error-title';

/**
 * Maps core-http's untrusted transport error to the Delivery's typed `DeliveryError` (design D5, D22). Listed before
 * `problemDetailsInterceptor`, so it sees the error after core-http has built it, and after `authInterceptor` in the
 * chain order, so the auth store still sees the 401/403 status it clears the session on.
 *
 * Only a backend code the Delivery app knows keeps the backend title and detail; any other code becomes `Unknown`
 * with fixed public copy. A 401 or 403 carries no domain code, so it gets a typed one from its status here.
 */
export const deliveryErrorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((error: unknown) =>
      throwError(() => (isHttpTransportError(error) ? toDeliveryError(error) : error)),
    ),
  );

function toDeliveryError(error: HttpTransportError): DeliveryError {
  if (error.isNetworkError) {
    return { status: 0, code: DeliveryErrorCode.Unknown, title: 'Cannot reach the server', isNetworkError: true };
  }
  if (error.status === 401) {
    return { status: 401, code: DeliveryErrorCode.SessionExpired, title: 'Your session has ended', isNetworkError: false };
  }
  if (error.status === 403) {
    return { status: 403, code: DeliveryErrorCode.AccessDenied, title: 'Access unavailable', isNetworkError: false };
  }

  const code = toDeliveryCode(error.errorCode);
  if (code === DeliveryErrorCode.Unknown) {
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

function toDeliveryCode(errorCode: string | undefined): DeliveryErrorCode {
  const derivedOnly: readonly string[] = [
    DeliveryErrorCode.SessionExpired,
    DeliveryErrorCode.AccessDenied,
    DeliveryErrorCode.Unknown,
  ];
  return errorCode !== undefined && Object.hasOwn(DeliveryErrorCode, errorCode) && !derivedOnly.includes(errorCode)
    ? DeliveryErrorCode[errorCode as keyof typeof DeliveryErrorCode]
    : DeliveryErrorCode.Unknown;
}
