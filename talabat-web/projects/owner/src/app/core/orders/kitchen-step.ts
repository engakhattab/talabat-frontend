import { OrderStep } from './order-step';
import { RefusalStep } from './refusal-step';

/** Everything a kitchen can do with an order of the board. */
export type KitchenStep = OrderStep | RefusalStep;
