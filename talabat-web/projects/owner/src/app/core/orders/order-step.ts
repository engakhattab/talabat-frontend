import { RefusalStep } from './refusal';

/** What moves an order of the board on (specs/009 D15, D16). `ready` also skips the cooking. */
export type OrderStep = 'accept' | 'start-cooking' | 'ready';

/** Everything a kitchen can do with an order of the board. */
export type KitchenStep = OrderStep | RefusalStep;
