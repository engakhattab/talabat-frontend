import { FulfillmentReasonCode } from '@talabat/api-customer';

const REASON_COPY: Readonly<Partial<Record<string, string>>> = {
  [FulfillmentReasonCode.ItemsUnavailable]: 'Some of the dishes ran out.',
  [FulfillmentReasonCode.RestaurantBusy]: 'The kitchen had too many orders.',
  [FulfillmentReasonCode.RestaurantClosing]: 'The kitchen was about to close.',
  [FulfillmentReasonCode.KitchenIssue]: 'There was a problem in the kitchen.',
  [FulfillmentReasonCode.ChangedMind]: 'You changed your mind.',
  [FulfillmentReasonCode.OrderedByMistake]: 'You ordered by mistake.',
  [FulfillmentReasonCode.CustomerRequested]: 'You asked us to cancel it.',
  [FulfillmentReasonCode.RestaurantRequested]: 'The kitchen asked us to cancel it.',
  [FulfillmentReasonCode.RestaurantUnresponsive]: 'The kitchen didn’t answer.',
  [FulfillmentReasonCode.NoDeliveryAgentAvailable]: 'There was no agent to bring it.',
  [FulfillmentReasonCode.AcceptanceTimeout]: 'The kitchen didn’t say yes in time.',
  [FulfillmentReasonCode.CustomerUnreachable]: 'Nobody answered at the door.',
  [FulfillmentReasonCode.WrongAddress]: 'The address wasn’t right.',
  [FulfillmentReasonCode.CustomerRefused]: 'The food wasn’t accepted at the door.',
};

/**
 * The sentence for a *Reason Code* (specs/008, D17), or `null` for one that says nothing: "Other", a suspicion nobody
 * should read here, and codes the backend adds later.
 */
export function orderReasonCopy(code: string | null): string | null {
  return (code !== null && REASON_COPY[code]) || null;
}
