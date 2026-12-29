import { FulfillmentReasonCode, OwnerActiveOrderResponse } from '@talabat/api-owner';

import { OwnerError } from '../../core/errors/owner-error';
import { OwnerErrorCode } from '../../core/errors/owner-error-code';
import { RefusalStep } from '../../core/orders/refusal';
import { hasAgent } from './has-agent';

/** What the window was opened for. */
export interface RefusalRequest {
  readonly order: OwnerActiveOrderResponse;
  readonly step: RefusalStep;
}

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

/** The note limit of the backend (`FulfillmentReasons.MaxNoteLength`). */
export const NOTE_MAX = 500;

export const REFUSAL_PROBLEMS = {
  noReason: 'Choose a reason.',
  noNote: 'Write a short note about what happened.',
  longNote: `Keep the note to ${NOTE_MAX} characters.`,
  notAllowed: 'That reason can’t be used for this order. Choose another one.',
  failed: 'That didn’t go through. Try again.',
} as const;

interface WindowWords {
  readonly heading: string;
  readonly whoSees: string;
  readonly send: string;
  readonly leave: string;
  /** The heading of the second step. */
  readonly done: string;
}

export function refusalWords({ order, step }: RefusalRequest): WindowWords {
  const customerSees = `${order.customerFirstName} sees the reason, never your note.`;
  if (step === 'reject') {
    return {
      heading: `Can’t take order ${order.id}?`,
      whoSees: customerSees,
      send: `Reject ${order.id}`,
      leave: 'Go back',
      done: `Order ${order.id} is rejected`,
    };
  }
  const freed = hasAgent(order) ? `${order.deliveryAgentFirstName ?? 'The agent'} is freed and ` : '';
  return {
    heading: `Cancel order ${order.id}?`,
    whoSees: freed + customerSees,
    send: `Cancel ${order.id}`,
    leave: 'Keep it',
    done: `Order ${order.id} is cancelled`,
  };
}

/** What to do about a refusal of the server. */
export function refusalProblem(error: OwnerError | null): string {
  switch (error?.code) {
    case OwnerErrorCode.ReasonCodeRequiredException:
      return REFUSAL_PROBLEMS.noReason;
    case OwnerErrorCode.ReasonCodeNotAllowedException:
      return REFUSAL_PROBLEMS.notAllowed;
    case OwnerErrorCode.ReasonNoteRequiredException:
      return REFUSAL_PROBLEMS.noNote;
    case OwnerErrorCode.ReasonNoteTooLongException:
      return REFUSAL_PROBLEMS.longNote;
    default:
      return REFUSAL_PROBLEMS.failed;
  }
}
