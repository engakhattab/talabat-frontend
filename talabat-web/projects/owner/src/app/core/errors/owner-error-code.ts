/**
 * The Owner app's typed error codes (specs/009, "Contract used"): the backend ProblemDetails `errorCode` values its
 * pages branch on, kept exactly as the wire sends them (some are exception class names; renaming them would be a
 * contract change). core-http carries the backend code as an untrusted string; `ownerErrorInterceptor` maps it here.
 * `SessionExpired` (401) and `AccessDenied` (403) carry no backend code: the mapper derives them from the transport
 * status, in this one place, so features never branch on a raw status.
 */
export const OwnerErrorCode = {
  RestaurantNotFound: 'RestaurantNotFound',
  OrderNotFound: 'OrderNotFound',
  ProductNotFound: 'ProductNotFound',
  DuplicateProduct: 'DuplicateProduct',
  InvalidOpeningHours: 'InvalidOpeningHours',
  ValidationFailed: 'ValidationFailed',
  ConcurrencyConflict: 'ConcurrencyConflict',
  InvalidOrderFulfillmentStatusTransitionException: 'InvalidOrderFulfillmentStatusTransitionException',
  ReasonCodeNotAllowedException: 'ReasonCodeNotAllowedException',
  ReasonCodeRequiredException: 'ReasonCodeRequiredException',
  ReasonNoteRequiredException: 'ReasonNoteRequiredException',
  ReasonNoteTooLongException: 'ReasonNoteTooLongException',
  SessionExpired: 'SessionExpired',
  AccessDenied: 'AccessDenied',
  Unknown: 'Unknown',
} as const;
export type OwnerErrorCode = (typeof OwnerErrorCode)[keyof typeof OwnerErrorCode];
