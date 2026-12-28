import { OwnerError } from './owner-error';
import { OwnerErrorCode } from './owner-error-code';

/** Narrows an unknown rejection to a `OwnerError` produced by `ownerErrorInterceptor`. */
export function isOwnerError(error: unknown): error is OwnerError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    Object.values<string>(OwnerErrorCode).includes(error.code)
  );
}
