/** What the screen says when the delivery is gone and this agent didn't finish it here. */
export interface Ending {
  readonly heading: string;
  readonly reason: string | null;
  readonly advice: string | null;
}
