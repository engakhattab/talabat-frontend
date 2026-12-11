import { FulfillmentReasonCode } from '@talabat/api-delivery';

/**
 * Why a delivery ended without a hand-over, in words (design D19, user story 53). The history shows whatever
 * `reasonCode` the API returns: the agent's own failure reasons (worded as in the failure report dialog) and the
 * order cancellation reasons a cancelled delivery carries. Display only: the backend decides when a reason exists.
 */
export const FULFILLMENT_REASON_COPY: Readonly<Record<FulfillmentReasonCode, string>> = {
  ItemsUnavailable: 'Items unavailable',
  RestaurantBusy: 'Restaurant busy',
  RestaurantClosing: 'Restaurant closing',
  KitchenIssue: 'Kitchen issue',
  ChangedMind: 'Customer changed their mind',
  OrderedByMistake: 'Ordered by mistake',
  CustomerRequested: 'Customer asked to cancel',
  RestaurantRequested: 'Restaurant asked to cancel',
  RestaurantUnresponsive: 'Restaurant did not respond',
  NoDeliveryAgentAvailable: 'No delivery agent available',
  SuspectedFraud: 'Suspected fraud',
  AcceptanceTimeout: 'Restaurant did not accept in time',
  Other: 'Other',
  CustomerUnreachable: 'Customer unreachable',
  WrongAddress: 'Wrong address',
  CustomerRefused: 'Customer refused the order',
};
