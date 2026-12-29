import { FulfillmentReasonCode } from '@talabat/api-owner';

import { REASON_WORDS } from '../../core/orders/reason-words';
import { RefusalStep } from '../../core/orders/refusal-step';

interface ReasonChoice {
  readonly code: FulfillmentReasonCode;
  readonly label: string;
}

const choice = (code: FulfillmentReasonCode): ReasonChoice => ({ code, label: REASON_WORDS[code] });

/** The codes the server allows for each action, and no other (backend `FulfillmentReasons.Reject`, `RestaurantCancel`). */
export const REFUSAL_REASONS: Readonly<Record<RefusalStep, readonly ReasonChoice[]>> = {
  reject: [choice('ItemsUnavailable'), choice('RestaurantBusy'), choice('RestaurantClosing'), choice('Other')],
  cancel: [choice('ItemsUnavailable'), choice('KitchenIssue'), choice('Other')],
};
