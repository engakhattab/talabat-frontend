/** The last switch, which can still be taken back (specs/009 D24). */
export interface UndoOffer {
  readonly dishId: number;
  readonly name: string;
  /** What the dish is now. Until the offer ends it keeps the place it had before. */
  readonly on: boolean;
  readonly secondsLeft: number;
}
