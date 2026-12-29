import { expect, type Locator, type Page } from '@playwright/test';

import { openTab } from './owner-session';

export interface Hours {
  readonly opens: string;
  readonly closes: string;
}

/** Open at any time of day, so the suite doesn't depend on the clock. */
const ALL_DAY: Hours = { opens: '00:00', closes: '23:59' };

/** By role, because the plate beside them is called "Opens at 6:00 AM". */
function hourField(page: Page, name: 'Opens' | 'Closes'): Locator {
  return page.getByRole('textbox', { name });
}

export async function readHours(page: Page): Promise<Hours> {
  await openTab(page, 'Hours');
  await expect(hourField(page, 'Opens')).toHaveValue(/^\d{2}:\d{2}$/u);
  return { opens: await hourField(page, 'Opens').inputValue(), closes: await hourField(page, 'Closes').inputValue() };
}

/** Saves the hours on the Hours page. True when the server's answer says that the kitchen is open now. */
export async function saveHours(page: Page, hours: Hours): Promise<boolean> {
  await hourField(page, 'Opens').fill(hours.opens);
  await hourField(page, 'Closes').fill(hours.closes);
  const answer = page.waitForResponse(
    (response) => response.request().method() === 'PUT' && new URL(response.url()).pathname.endsWith('/opening-hours'),
  );
  await page.getByRole('button', { name: 'Save hours', exact: true }).click();
  const response = await answer;
  expect(response.ok(), 'the server refused the hours').toBe(true);
  return ((await response.json()) as { isOpen: boolean }).isOpen;
}

/** Makes sure the kitchen takes orders now. Gives the hours it had, for `restoreKitchen`. */
export async function openKitchen(page: Page): Promise<Hours> {
  const before = await readHours(page);
  await startTakingOrders(page);
  expect(await saveHours(page, ALL_DAY), 'the kitchen is not open').toBe(true);
  await openTab(page, 'Orders');
  return before;
}

/** Puts the hours back and ends a pause that a failed test left. */
export async function restoreKitchen(page: Page, before: Hours): Promise<void> {
  await openTab(page, 'Hours');
  await startTakingOrders(page);
  const open = await saveHours(page, before);
  if (!open) await page.getByRole('dialog').getByRole('button', { name: 'OK', exact: true }).click();
  expect(await readHours(page)).toEqual(before);
}

/** On the Hours page: ends a pause, if there is one. */
async function startTakingOrders(page: Page): Promise<void> {
  const main = page.getByRole('main');
  const start = main.getByRole('button', { name: 'Start taking orders', exact: true });
  const pause = main.getByRole('button', { name: 'Pause orders', exact: true });
  await expect(start.or(pause)).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(pause).toBeVisible();
}
