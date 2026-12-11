import { HttpInterceptorFn } from '@angular/common/http';
import { HttpTransportError, isHttpTransportError } from '@talabat/core-http';
import { catchError, throwError } from 'rxjs';

import { AppError, AppErrorCode } from './app-error';
import { publicErrorTitle } from './public-error-title';

/**
 * Maps core-http's untrusted transport error to the Customer's typed `AppError` (design D5). Listed before
 * `problemDetailsInterceptor`, so it sees the error after core-http has built it.
 *
 * Only a backend code the Customer knows keeps the backend title and detail; any other code becomes `Unknown`
 * with fixed public copy. The raw body is kept only when it is the typed 422 `CheckoutUnavailableResponse`.
 */
export const customerErrorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((error: unknown) =>
      throwError(() => (isHttpTransportError(error) ? toAppError(error) : error)),
    ),
  );

function toAppError(error: HttpTransportError): AppError {
  if (error.isNetworkError) {
    return {
      status: 0,
      code: AppErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    };
  }

  const code = toCustomerCode(error.errorCode);
  const rawError = isCheckoutUnavailableBody(error.body) ? error.body : undefined;

  if (code === AppErrorCode.Unknown) {
    return { status: error.status, code, title: publicErrorTitle, isNetworkError: false, rawError };
  }

  return {
    status: error.status,
    code,
    title: error.title ?? publicErrorTitle,
    detail: error.detail,
    isNetworkError: false,
    rawError,
  };
}

function toCustomerCode(errorCode: string | undefined): AppErrorCode {
  return errorCode !== undefined && Object.hasOwn(AppErrorCode, errorCode)
    ? AppErrorCode[errorCode as keyof typeof AppErrorCode]
    : AppErrorCode.Unknown;
}

function isCheckoutUnavailableBody(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || !('unavailableItems' in value)) return false;
  const items: unknown = value.unavailableItems;
  return items === null || Array.isArray(items);
}
