import { expect, type Page } from '@playwright/test';

import { IDENTITY_ORIGIN, OWNER_SPA_URL } from './topology';

export type OwnerTab = 'Orders' | 'Menu' | 'History' | 'Hours';

/** Signs in through the real Identity page: a guarded address starts the redirect, and the callback returns to it. */
export async function signInToOwnerApp(page: Page, email: string, password: string, landing = '/orders'): Promise<void> {
  await page.goto(`${OWNER_SPA_URL}/orders`);
  await page.waitForURL((url) => url.origin === IDENTITY_ORIGIN && url.pathname === '/auth/login');
  await page.locator('#Input_Email').fill(email);
  await page.locator('#Input_Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((url) => url.origin === OWNER_SPA_URL && url.pathname === landing);
  expect(new URL(page.url()).search, 'the callback left something in the address').toBe('');
}

/** Moves with the app's own navigation, as a person does. */
export async function openTab(page: Page, tab: OwnerTab): Promise<void> {
  const link = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: tab, exact: true });
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
}

/** Only the kitchen of the device and the sound setting may stay on it (specs/009 D9). */
export async function assertOnlyDeviceSettingsStored(page: Page): Promise<void> {
  const keys = await page.evaluate(() => Object.keys(window.localStorage));
  expect(keys.filter((key) => key !== 'talabat.owner.kitchen' && key !== 'talabat.owner.sound')).toEqual([]);
}
