import { expect, type Browser, type Page } from '@playwright/test';

import { signInViaIdentity, type SignInCredentials } from '../../e2e/support/auth';
import { E2E_SPA_URL } from '../../e2e/support/test-data';

/** The test customer in a browser of their own, signed in on the menu of the owner's kitchen. */
export async function openCustomer(browser: Browser, credentials: SignInCredentials, restaurantId: number): Promise<Page> {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const menu = `/restaurants/${restaurantId}`;
  await page.goto(`${E2E_SPA_URL}${menu}`);
  await signInViaIdentity(page, credentials, menu);
  return page;
}

/** Orders one of the first dish of the menu, through the app, and gives the number of the order. */
export async function placeOrder(page: Page, restaurantId: number): Promise<number> {
  await page.goto(`${E2E_SPA_URL}/restaurants/${restaurantId}`);
  await page.getByRole('main').getByRole('button', { name: /^Add .+ to your tray$/u }).first().click();
  await expect(page.getByText('On your tray: 1').first()).toBeVisible();
  await page.goto(`${E2E_SPA_URL}/cart`);
  await page.getByRole('main').getByRole('button', { name: /^Send to the kitchen/u }).click();
  await page.waitForURL((url) => url.origin === E2E_SPA_URL && /^\/orders\/\d+$/u.test(url.pathname));
  return Number(new URL(page.url()).pathname.split('/').at(-1));
}

/**
 * Opens an order as its customer. Gives what the server sent about it, so a test can also prove what it did not send.
 */
export async function readOrderAsCustomer(page: Page, orderId: number): Promise<string> {
  // Leaves a page that may still be reading the same order.
  await page.goto('about:blank');
  const answer = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `/api/me/orders/${orderId}` && response.ok(),
  );
  await page.goto(`${E2E_SPA_URL}/orders/${orderId}`);
  const body = await (await answer).text();
  await expect(page.getByText(`Order #${orderId}`, { exact: true })).toBeVisible();
  return body;
}
