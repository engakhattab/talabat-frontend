import { FulfillmentReasonCode } from '@talabat/api-delivery';

/** Why an order ended, as the end of a sentence: "Not delivered: nobody answered". */
const REASONS: Readonly<Record<FulfillmentReasonCode, string>> = {
  ItemsUnavailable: 'some of the food ran out',
  RestaurantBusy: 'the kitchen was too busy',
  RestaurantClosing: 'the kitchen was closing',
  KitchenIssue: 'a problem in the kitchen',
  ChangedMind: 'the customer changed their mind',
  OrderedByMistake: 'it was ordered by mistake',
  CustomerRequested: 'the customer asked for it',
  RestaurantRequested: 'the kitchen asked for it',
  RestaurantUnresponsive: 'the kitchen didn’t answer',
  NoDeliveryAgentAvailable: 'no agent was free',
  SuspectedFraud: 'a problem with the order',
  AcceptanceTimeout: 'the kitchen didn’t accept it in time',
  Other: 'another reason',
  CustomerUnreachable: 'nobody answered',
  WrongAddress: 'the address was wrong',
  CustomerRefused: 'the customer didn’t want it',
};

/** Null when the API sends no reason, or one this app doesn't know yet: a code never reaches the screen. */
export function endingReason(code: FulfillmentReasonCode | null): string | null {
  return code === null ? null : (REASONS[code] ?? null);
}
