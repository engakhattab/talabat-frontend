import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';
import { CONNECTION_LOST } from '../../ui/connection-lost';

/** The message after a refused or failed step (specs/007 D16, D22): the typed code only, never the status or text. */
export function stepNotice(error: DeliveryError | null): string {
  if (error?.isNetworkError) return CONNECTION_LOST;
  switch (error?.code) {
    case DeliveryErrorCode.FulfillmentNotReady:
      return 'The kitchen isn’t ready yet. Wait for the bag.';
    case DeliveryErrorCode.InvalidDeliveryStatusTransitionException:
    case DeliveryErrorCode.DeliveryTerminalStateException:
    case DeliveryErrorCode.DeliveryNotAssignedException:
    case DeliveryErrorCode.ConcurrencyConflict:
      return 'This order changed before we could save that. This is how it stands now.';
    default:
      return 'We couldn’t save that. This is how the order stands now.';
  }
}
