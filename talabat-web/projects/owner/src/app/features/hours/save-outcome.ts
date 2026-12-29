import { OwnedRestaurantDetailsResponse } from '@talabat/api-owner';

/** How saving a part of the kitchen ended. `kitchen` is the server's answer, which also says if it is open now. */
export type SaveOutcome =
  | { readonly kind: 'saved'; readonly kitchen: OwnedRestaurantDetailsResponse }
  | { readonly kind: 'equal-times' | 'failed' };
