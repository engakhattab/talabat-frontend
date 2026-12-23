/** What a tap on "+" asks for: one dish of one kitchen. */
export interface CartEntryRequest {
  readonly restaurantId: number;
  readonly productId: number;
}
