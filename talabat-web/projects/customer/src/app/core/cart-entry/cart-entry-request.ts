/** What a tap on "+" asks for: a dish of one kitchen, one of it unless `quantity` says more. */
export interface CartEntryRequest {
  readonly restaurantId: number;
  readonly productId: number;
  readonly quantity?: number;
}

/** How to talk about that dish in the question about two kitchens. It is shown, and never sent or stored. */
export interface DishWords {
  readonly dishName: string;
  readonly kitchenName: string;
  readonly imageUrl: string | null;
}
