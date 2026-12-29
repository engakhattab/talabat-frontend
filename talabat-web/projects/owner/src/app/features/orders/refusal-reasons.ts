import { FulfillmentReasonCode } from '@talabat/api-owner';

import { RefusalStep } from '../../core/orders/refusal-step';

interface ReasonChoice {
  readonly code: FulfillmentReasonCode;
  readonly label: string;
}

const RAN_OUT: ReasonChoice = { code: 'ItemsUnavailable', label: 'A dish ran out' };
const OTHER: ReasonChoice = { code: 'Other', label: 'Another reason' };

/** The codes the server allows for each action, and no other (backend `FulfillmentReasons.Reject`, `RestaurantCancel`). */
export const REFUSAL_REASONS: Readonly<Record<RefusalStep, readonly ReasonChoice[]>> = {
  reject: [
    RAN_OUT,
    { code: 'RestaurantBusy', label: 'Too busy right now' },
    { code: 'RestaurantClosing', label: 'We are closing' },
    OTHER,
  ],
  cancel: [RAN_OUT, { code: 'KitchenIssue', label: 'A problem in the kitchen' }, OTHER],
};
