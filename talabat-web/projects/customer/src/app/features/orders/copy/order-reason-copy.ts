import { FulfillmentReasonCode } from '@talabat/api-customer';

const REASON_COPY: Readonly<Record<FulfillmentReasonCode, string>> = {
  [FulfillmentReasonCode.ItemsUnavailable]: 'Some items were unavailable.',
  [FulfillmentReasonCode.RestaurantBusy]: 'The restaurant was too busy.',
  [FulfillmentReasonCode.RestaurantClosing]: 'The restaurant was closing.',
  [FulfillmentReasonCode.KitchenIssue]: 'The kitchen had a problem.',
  [FulfillmentReasonCode.ChangedMind]: 'You changed your mind.',
  [FulfillmentReasonCode.OrderedByMistake]: 'The order was placed by mistake.',
  [FulfillmentReasonCode.CustomerRequested]: 'You asked to cancel.',
  [FulfillmentReasonCode.RestaurantRequested]: 'The restaurant asked to cancel.',
  [FulfillmentReasonCode.RestaurantUnresponsive]: 'The restaurant did not respond.',
  [FulfillmentReasonCode.NoDeliveryAgentAvailable]: 'No Delivery Agent was available.',
  [FulfillmentReasonCode.SuspectedFraud]: 'The order could not be verified.',
  [FulfillmentReasonCode.AcceptanceTimeout]: 'The restaurant did not accept in time.',
  [FulfillmentReasonCode.Other]: 'Other reason',
  [FulfillmentReasonCode.CustomerUnreachable]: "We couldn't reach you.",
  [FulfillmentReasonCode.WrongAddress]: 'The delivery address was wrong.',
  [FulfillmentReasonCode.CustomerRefused]: 'The order was refused at delivery.',
};

/**
 * Customer sentence for a *Reason Code* (spec D14). The backend adds codes additively, so an
 * unknown value renders "Other reason"; `null` (no reason given) renders nothing.
 */
export function orderReasonCopy(code: string | null): string | null {
  if (code === null) return null;
  return code in REASON_COPY ? REASON_COPY[code as FulfillmentReasonCode] : REASON_COPY.Other;
}
