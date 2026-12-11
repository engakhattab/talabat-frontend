import { DeliveryErrorCode } from './delivery-error-code';

/** A failed Delivery API call, mapped by `deliveryErrorInterceptor` to the app's typed code (design D22). */
export interface DeliveryError {
  readonly status: number;
  readonly code: DeliveryErrorCode;
  readonly title: string;
  readonly detail?: string;
  readonly isNetworkError: boolean;
}
