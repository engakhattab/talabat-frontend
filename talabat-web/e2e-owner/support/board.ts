import { expect, type Locator, type Page } from '@playwright/test';

export type BoardColumn = 'New' | 'In the kitchen' | 'On the counter';

/** A longer wait than one read of the board (`ordersPollMs`, 10 s), so nothing here needs a reload. */
export const NEXT_READ = { timeout: 30_000 } as const;

export function ticket(page: Page, orderId: number): Locator {
  return page.getByRole('article', { name: `Order ${orderId}`, exact: true });
}

export function ticketIn(page: Page, column: BoardColumn, orderId: number): Locator {
  return page.getByRole('region', { name: column, exact: true }).getByRole('article', { name: `Order ${orderId}`, exact: true });
}

/** Presses the next step of a ticket and waits for the server to have moved it. */
export async function take(page: Page, orderId: number, step: string, column: BoardColumn): Promise<void> {
  await ticket(page, orderId).getByRole('button', { name: step, exact: true }).click();
  await expect(ticketIn(page, column, orderId)).toBeVisible();
}

/** Opens "Can't take order 41?" or "Cancel order 35?", whichever the ticket offers. */
export async function openRefusal(page: Page, orderId: number, step: 'reject' | 'cancel'): Promise<Locator> {
  if (step === 'reject') {
    await ticket(page, orderId).getByRole('button', { name: 'Can’t', exact: true }).click();
  } else {
    await page.getByRole('button', { name: `More for order ${orderId}`, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Cancel this order' }).click();
  }
  const heading = step === 'reject' ? `Can’t take order ${orderId}?` : `Cancel order ${orderId}?`;
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: heading })).toBeVisible();
  return dialog;
}

/** Ends an order that a failed test left on the board. */
export async function clearOrder(page: Page, orderId: number): Promise<void> {
  if ((await ticket(page, orderId).count()) === 0) return;
  const waiting = await ticket(page, orderId).getByRole('button', { name: 'Accept', exact: true }).isVisible();
  await refuse(page, orderId, waiting ? 'reject' : 'cancel', 'Another reason', 'Left by the gate suite');
}

/** Ends an order with a reason, and a note for the kitchen only. */
export async function refuse(
  page: Page,
  orderId: number,
  step: 'reject' | 'cancel',
  reason: string,
  note?: string,
): Promise<void> {
  const dialog = await openRefusal(page, orderId, step);
  await dialog.getByRole('radio', { name: reason }).check();
  if (note !== undefined) await dialog.getByRole('textbox', { name: /^Note/u }).fill(note);
  await dialog.getByRole('button', { name: `${step === 'reject' ? 'Reject' : 'Cancel'} ${orderId}`, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(ticket(page, orderId)).toHaveCount(0);
}
