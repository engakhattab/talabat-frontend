import { CartLineItemDto } from '@talabat/api-customer';

/** One dish on the tray: what the cart says about it, and what today's menu adds. */
export interface TrayLine {
  readonly item: CartLineItemDto;
  readonly photo: string | null;
  /** Why it cannot be cooked now, or `null`. */
  readonly problem: 'Ran out' | 'Not on the menu' | null;
}
