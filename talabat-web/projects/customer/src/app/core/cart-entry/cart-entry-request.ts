/** What a tap on "+" asks for: a dish of one kitchen, one of it unless `quantity` says more. */
export interface CartEntryRequest {
  readonly restaurantId: number;
  readonly productId: number;
  readonly quantity?: number;
}
