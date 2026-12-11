import { DeliveryError } from './delivery-error';
import { DeliveryErrorCode } from './delivery-error-code';

/** Narrows an unknown rejection to a `DeliveryError` produced by `deliveryErrorInterceptor`. */
export function isDeliveryError(error: unknown): error is DeliveryError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    Object.values<string>(DeliveryErrorCode).includes(error.code)
  );
}
