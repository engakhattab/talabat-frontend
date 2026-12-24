/**
 * The Customer's typed error codes (design D5): the backend ProblemDetails `errorCode` values the Customer screens
 * branch on. core-http carries the backend code as an untrusted string; `customerErrorInterceptor` maps it here.
 */
export const AppErrorCode = {
  ProfileNotCreated: 'ProfileNotCreated',
  InvalidCustomerProfile: 'InvalidCustomerProfile',
  ProfileAlreadyExists: 'ProfileAlreadyExists',
  RestaurantNotFound: 'RestaurantNotFound',
  CrossRestaurantCart: 'CrossRestaurantCart',
  CartExpired: 'CartExpired',
  CartNotActive: 'CartNotActive',
  CartItemNotFound: 'CartItemNotFound',
  CartNotFound: 'CartNotFound',
  ProductNotFound: 'ProductNotFound',
  ProductUnavailable: 'ProductUnavailable',
  RestaurantClosed: 'RestaurantClosed',
  RestaurantInactive: 'RestaurantInactive',
  InvalidQuantity: 'InvalidQuantity',
  AddressNotFound: 'AddressNotFound',
  DuplicateAddress: 'DuplicateAddress',
  OrderNotFound: 'OrderNotFound',
  OrderNoLongerCancellable: 'OrderNoLongerCancellable',
  ConcurrencyConflict: 'ConcurrencyConflict',
  Unknown: 'Unknown',
} as const;
export type AppErrorCode = (typeof AppErrorCode)[keyof typeof AppErrorCode];

/** Narrows an unknown rejection to an `AppError` produced by `customerErrorInterceptor`. */
export function isAppError(error: unknown): error is AppError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    Object.values<string>(AppErrorCode).includes(error.code)
  );
}

/**
 * Whether a request may have worked although it failed here: no answer came back, the server broke, or nobody could
 * read the answer. A 4xx is the opposite: the server said no.
 */
export function isUnclear(error: unknown): boolean {
  return !(isAppError(error) && error.status >= 400 && error.status < 500);
}

export interface AppError {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly title: string;
  readonly detail?: string;
  readonly isNetworkError: boolean;
  readonly rawError?: unknown;
}

/** Every failed request is an `AppError` already. Anything else is a fault of our own, and reads like any other failure. */
export function asAppError(error: unknown): AppError {
  return isAppError(error) ? error : { status: 0, code: AppErrorCode.Unknown, title: '', isNetworkError: false };
}
