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

export interface KitchenState {
  readonly hours: Hours;
  readonly paused: boolean;
}

export async function readKitchen(page: Page): Promise<KitchenState> {
  const hours = await readHours(page);
  const { start, pause } = pauseButtons(page);
  await expect(start.or(pause)).toBeVisible();
  return { hours, paused: await start.isVisible() };
}

/** Makes sure the kitchen takes orders now. */
export async function openKitchen(page: Page): Promise<void> {
  await openTab(page, 'Hours');
  await setPaused(page, false);
  expect(await saveHours(page, ALL_DAY), 'the kitchen is not open').toBe(true);
}

export async function restoreKitchen(page: Page, before: KitchenState): Promise<void> {
  await openTab(page, 'Hours');
  // Not paused while saving, because "You're closed now" is only said of the hours.
  await setPaused(page, false);
  const open = await saveHours(page, before.hours);
  if (!open) await page.getByRole('dialog').getByRole('button', { name: 'OK', exact: true }).click();
  await setPaused(page, before.paused);
  expect(await readKitchen(page)).toEqual(before);
}

function pauseButtons(page: Page): { readonly start: Locator; readonly pause: Locator } {
  const main = page.getByRole('main');
  return {
    start: main.getByRole('button', { name: 'Start taking orders', exact: true }),
    pause: main.getByRole('button', { name: 'Pause orders', exact: true }),
  };
}

async function setPaused(page: Page, paused: boolean): Promise<void> {
  const { start, pause } = pauseButtons(page);
  const [isSo, change] = paused ? [start, pause] : [pause, start];
  await expect(start.or(pause)).toBeVisible();
  if (await change.isVisible()) await change.click();
  await expect(isSo).toBeVisible();
}
