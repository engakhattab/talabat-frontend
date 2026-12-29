import { FulfillmentReasonCode } from '@talabat/api-owner';

/** Why an order ended, in the words of the kitchen. The windows that ask for a reason and the past orders use the same. */
export const REASON_WORDS: Readonly<Record<FulfillmentReasonCode, string>> = {
  ItemsUnavailable: 'A dish ran out',
  RestaurantBusy: 'Too busy right now',
  RestaurantClosing: 'We are closing',
  KitchenIssue: 'A problem in the kitchen',
  ChangedMind: 'Changed their mind',
  OrderedByMistake: 'Ordered by mistake',
  CustomerRequested: 'The customer asked for it',
  RestaurantRequested: 'The kitchen asked for it',
  RestaurantUnresponsive: 'No answer from the kitchen',
  NoDeliveryAgentAvailable: 'No agent was free',
  SuspectedFraud: 'The order looked false',
  AcceptanceTimeout: 'Nobody answered in time',
  Other: 'Another reason',
  CustomerUnreachable: 'The customer didn’t answer',
  WrongAddress: 'The address was wrong',
  CustomerRefused: 'The customer refused it',
};
