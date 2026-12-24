import { ActiveDeliveryResponse, DeliveryHistoryResponse } from '@talabat/api-delivery';

import { endingReason } from '../../ui/ending-reason';

/** What the screen says when the delivery is gone and this agent didn't finish it here. */
export interface Ending {
  readonly heading: string;
  readonly reason: string | null;
  readonly advice: string | null;
}

/**
 * Words the end of a delivery from its record in History (specs/008 D25). Without a record (it was given back, or
 * History didn't answer) it says only what is certain: never "cancelled" on a guess.
 */
export function endingOf(delivery: ActiveDeliveryResponse, record: DeliveryHistoryResponse | null): Ending {
  const order = `Order #${delivery.orderId}`;
  const reason = sentence(endingReason(record?.reasonCode ?? null));
  switch (record?.status) {
    case 'Cancelled':
      return {
        heading: `${order} was cancelled`,
        reason,
        advice:
          delivery.status === 'Assigned'
            ? `You don’t need to go to ${delivery.restaurantName}.`
            : `You don’t need to wait at ${delivery.restaurantName}.`,
      };
    case 'Failed':
      return { heading: `${order} is closed`, reason, advice: 'It wasn’t delivered.' };
    default:
      return { heading: `${order} isn’t with you any more`, reason: null, advice: 'You don’t need to do anything for it.' };
  }
}

function sentence(reason: string | null): string | null {
  return reason === null ? null : `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`;
}
