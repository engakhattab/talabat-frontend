export const AppErrorCode = {
  ProfileNotCreated: 'ProfileNotCreated',
  InvalidCustomerProfile: 'InvalidCustomerProfile',
  ProfileAlreadyExists: 'ProfileAlreadyExists',
  RestaurantNotFound: 'RestaurantNotFound',
  CrossRestaurantCart: 'CrossRestaurantCart',
  CartExpired: 'CartExpired',
  CartNotActive: 'CartNotActive',
  CartItemNotFound: 'CartItemNotFound',
  ProductUnavailable: 'ProductUnavailable',
  RestaurantClosed: 'RestaurantClosed',
  RestaurantInactive: 'RestaurantInactive',
  InvalidQuantity: 'InvalidQuantity',
  OrderNotFound: 'OrderNotFound',
  OrderNoLongerCancellable: 'OrderNoLongerCancellable',
  ConcurrencyConflict: 'ConcurrencyConflict',
  Unknown: 'Unknown',
} as const;
export type AppErrorCode = (typeof AppErrorCode)[keyof typeof AppErrorCode];

/** ProblemDetails plus RFC 9457 root-level extension members. */
export interface TalabatProblemDetails {
  type?: string | null;
  title?: string | null;
  status?: number | null;
  detail?: string | null;
  instance?: string | null;
  errorCode?: string | null;
}

/** Narrows an unknown rejection to an `AppError` produced by the ProblemDetails interceptor. */
export function isAppError(error: unknown): error is AppError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    Object.values<string>(AppErrorCode).includes(error.code)
  );
}

export interface AppError {
  readonly status: number;
  readonly code: AppErrorCode;
  readonly title: string;
  readonly detail?: string;
  readonly isNetworkError: boolean;
  readonly rawError?: unknown;
}
