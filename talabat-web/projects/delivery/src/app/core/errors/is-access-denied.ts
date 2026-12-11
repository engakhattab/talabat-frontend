import { DeliveryErrorCode } from './delivery-error-code';
import { isDeliveryError } from './is-delivery-error';

/** True when a rejection is the typed 403 `AccessDenied`: the server refused this account (catalogue #32). */
export function isAccessDenied(error: unknown): boolean {
  return isDeliveryError(error) && error.code === DeliveryErrorCode.AccessDenied;
}
