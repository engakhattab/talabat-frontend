import { ProductResponse } from '@talabat/api-owner';

/** What the window about deleting a dish gets. Both answers say whether the server confirmed them. */
export interface DeleteRequest {
  readonly dish: ProductResponse;
  readonly remove: () => Promise<boolean>;
  readonly turnOff: () => Promise<boolean>;
  /** Deleting failed after the window was closed by the Back button of the browser. */
  readonly missed: () => void;
}
