/** How saving a dish ended. `gone`: somebody else deleted it meanwhile. */
export type SaveOutcome =
  | { readonly kind: 'saved'; readonly dishId: number }
  | { readonly kind: 'duplicate' | 'gone' }
  | { readonly kind: 'failed'; readonly invalid: boolean };
