import { OwnerActiveOrderResponse } from '@talabat/api-owner';

export interface AgentProgress {
  /** The first letter of the agent's name, or null while nobody has taken the order. */
  readonly initial: string | null;
  readonly words: string;
  /** What it means for the bag on the counter. */
  readonly detail: string | null;
}

/** How far the Delivery Agent of an accepted order is, in the words of board 30. */
export function agentProgress(order: OwnerActiveOrderResponse): AgentProgress {
  const onCounter = order.fulfillmentStatus === 'ReadyForPickup';
  const leaves = onCounter ? 'Leaves the board at pickup' : null;
  if (order.deliveryStatus === null || order.deliveryStatus === 'PendingAssignment') {
    return { initial: null, words: 'No agent yet', detail: leaves };
  }

  const name = order.deliveryAgentFirstName ?? 'Your agent';
  const initial = Array.from(name)[0]?.toLocaleUpperCase() ?? null;
  return isAgentHere(order)
    ? { initial, words: `${name} is at the counter`, detail: onCounter ? `Hand over bag ${order.id}` : null }
    : { initial, words: `${name} took this order`, detail: leaves };
}

export function isAgentHere(order: OwnerActiveOrderResponse): boolean {
  return order.deliveryStatus === 'ArrivedAtRestaurant';
}
