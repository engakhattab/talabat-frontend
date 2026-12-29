/** What a kitchen can do next with an order of the board (specs/009 D15, D16). `ready` also skips the cooking. */
export type OrderStep = 'accept' | 'start-cooking' | 'ready';
