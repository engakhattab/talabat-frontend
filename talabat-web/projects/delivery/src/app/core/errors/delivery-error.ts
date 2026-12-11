/**
 * The Delivery app's typed error codes (design D22): the backend ProblemDetails `errorCode` values the agent's
 * screens branch on, kept exactly as the wire sends them (several are exception class names; renaming them would be a
 * contract change). core-http carries the backend code as an untrusted string; `deliveryErrorInterceptor` maps it
 * here. `SessionExpired` (401) and `AccessDenied` (403) carry no backend code: the mapper derives them from the
 * transport status, in this one place, so features never branch on a raw status. The four `Reason*` codes are the
 * failure report's validation refusals (backend 400, design D8).
 */
export const DeliveryErrorCode = {
  DeliveryAlreadyAssignedException: 'DeliveryAlreadyAssignedException',
  AgentNotAvailableException: 'AgentNotAvailableException',
  InvalidDeliveryStatusTransitionException: 'InvalidDeliveryStatusTransitionException',
  InvalidDeliveryAgentStatusTransitionException: 'InvalidDeliveryAgentStatusTransitionException',
  DeliveryTerminalStateException: 'DeliveryTerminalStateException',
  DeliveryNotAssignedException: 'DeliveryNotAssignedException',
  FulfillmentNotReady: 'FulfillmentNotReady',
  DeliveryNotFound: 'DeliveryNotFound',
  DeliveryAgentApplicationNotFound: 'DeliveryAgentApplicationNotFound',
  ConcurrencyConflict: 'ConcurrencyConflict',
  ReasonCodeNotAllowedException: 'ReasonCodeNotAllowedException',
  ReasonCodeRequiredException: 'ReasonCodeRequiredException',
  ReasonNoteRequiredException: 'ReasonNoteRequiredException',
  ReasonNoteTooLongException: 'ReasonNoteTooLongException',
  SessionExpired: 'SessionExpired',
  AccessDenied: 'AccessDenied',
  Unknown: 'Unknown',
} as const;
export type DeliveryErrorCode = (typeof DeliveryErrorCode)[keyof typeof DeliveryErrorCode];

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

export interface DeliveryError {
  readonly status: number;
  readonly code: DeliveryErrorCode;
  readonly title: string;
  readonly detail?: string;
  readonly isNetworkError: boolean;
}
