import { hasAgent } from './has-agent';
import { RefusalRequest } from './refusal-request';

interface WindowWords {
  readonly heading: string;
  readonly whoSees: string;
  readonly send: string;
  readonly leave: string;
  /** The heading of the second step. */
  readonly done: string;
}

/** The words of board 31 for rejecting, and for cancelling an accepted order. */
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
