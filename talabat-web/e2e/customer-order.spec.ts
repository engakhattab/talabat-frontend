import { expect, test, type Locator, type Page } from '@playwright/test';

import { assertAccessiblePage } from './support/accessibility';
import { completeIdentitySignIn, signInViaIdentity, signOutViaHeader, type SignInCredentials } from './support/auth';
import {
  attachFailureArtifacts,
  assertNoBearerLeakage,
  assertNoPersistedSensitiveState,
  NetworkAudit,
} from './support/network-audit';
import {
  E2E_SPA_URL,
  advanceOrder,
  assertRequiredCredentials,
  runProvisioner,
  type ProvisionMetadata,
} from './support/test-data';

let credentials: SignInCredentials;
let prepared: ProvisionMetadata;

test.beforeAll(async () => {
  const email = process.env.E2E_CUSTOMER_EMAIL ?? '';
  const password = process.env.E2E_CUSTOMER_PASSWORD ?? '';
  assertRequiredCredentials(email, password);
  credentials = { email, password };
  prepared = await runProvisioner('prepare', { email, password });
});

test.afterAll(async () => {
  if (credentials) {
    await runProvisioner('restore', credentials).catch(() => undefined);
  }
});

test('anonymous-to-order happy path uses live OIDC, follows the order to the door and orders it again', async ({
  page,
}, testInfo) => {
  // The backend tool that delivers the order starts a host of its own.
  test.setTimeout(180_000);
  const audit = new NetworkAudit(page);
  try {
    const { restaurant, happyProduct } = prepared.catalog;
    const menuPath = `/restaurants/${restaurant.id}`;

    await page.goto(`${E2E_SPA_URL}/restaurants`);
    await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: restaurant.name })).toBeVisible();
    await assertAccessiblePage(page, testInfo, 'anonymous-catalog');

    await page.getByRole('link').filter({ hasText: restaurant.name }).first().click();
    await page.waitForURL((url) => url.origin === E2E_SPA_URL && url.pathname === menuPath);
    await expect(page.getByRole('heading', { name: happyProduct.name })).toBeVisible();
    await expect(
      page.getByRole('button', { name: `Add ${happyProduct.name} to your tray`, exact: true }),
    ).toBeVisible();

    await signInViaIdentity(page, credentials, menuPath);

    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'You', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
    await expect(page.getByText(prepared.customer.displayName, { exact: true })).toBeVisible();

    await page.goto(`${E2E_SPA_URL}/profile`);
    await expect(page.getByRole('heading', { name: 'Your Profile' })).toBeVisible();
    await expect(
      page.getByLabel('Account details').getByText(prepared.customer.displayName, { exact: true }),
    ).toBeVisible();
    const savedAddresses = page.locator('section[aria-label="Saved delivery addresses"]');
    await expect(savedAddresses.getByText(prepared.addresses.default.label)).toBeVisible();
    await expect(savedAddresses.getByText('Default', { exact: true })).toBeVisible();

    await addProductToCart(page, menuPath, happyProduct.name);
    await page.goto(`${E2E_SPA_URL}/cart`);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Your tray', exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: happyProduct.name, exact: true })).toBeVisible();
    // The default address is used at once, and it is the one the question marks as the default.
    const door = await main.locator('bdi').first().innerText();
    await main.getByRole('button', { name: 'Change the address' }).click();
    const question = page.getByRole('dialog');
    const chosen = question.locator('label').filter({ has: page.getByRole('radio', { checked: true }) });
    await expect(chosen.getByText(door, { exact: true })).toBeVisible();
    await expect(chosen.getByText('Default', { exact: true })).toBeVisible();
    await assertAccessiblePage(page, testInfo, 'authenticated-address-question');
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0);
    await expect(sendButton(page)).toBeEnabled();

    await assertAccessiblePage(page, testInfo, 'authenticated-tray');
    await assertKeyboardAndResponsiveOrderingControls(page);

    // The old address of the checkout still arrives at the same page.
    await page.goto(`${E2E_SPA_URL}/checkout`);
    await page.waitForURL((url) => url.origin === E2E_SPA_URL && url.pathname === '/cart');
    await sendButton(page).click();
    await page.waitForURL(
      (url) => url.origin === E2E_SPA_URL && /^\/orders\/\d+$/u.test(url.pathname),
    );
    const orderId = orderIdFromUrl(page.url());

    await expect(page.getByRole('heading', { level: 1, name: 'has your order' })).toBeVisible();
    await expect(page.getByText(`Order #${orderId}`, { exact: true })).toBeVisible();
    await expect(page.getByText(happyProduct.name, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel this order' })).toBeVisible();
    await expect(page.getByRole('main').getByText(prepared.addresses.default.label)).toBeVisible();

    await page.goto(`${E2E_SPA_URL}/cart`);
    await expect(page.getByText('Your tray is empty', { exact: true })).toBeVisible();

    await page.goto(`${E2E_SPA_URL}/orders/${orderId}`);
    await expect(page.getByText(`Order #${orderId}`, { exact: true })).toBeVisible();
    await expect(page.getByText(happyProduct.name, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(`Order #${orderId}`, { exact: true })).toBeVisible();
    await expect(page.getByText(happyProduct.name, { exact: true })).toBeVisible();

    // The list has it first, in a sentence, and it isn't something to order again yet.
    await page.goto(`${E2E_SPA_URL}/orders`);
    const row = page.getByRole('main').getByRole('listitem').filter({ hasText: `#${orderId}` });
    await expect(row.getByText(`${restaurant.name} has your order`)).toBeVisible();
    await expect(row.getByRole('button')).toHaveCount(0);
    await assertAccessiblePage(page, testInfo, 'authenticated-orders');
    await assertLiveStripOnPhone(page, orderId);

    // The page follows the order by itself.
    await page.goto(`${E2E_SPA_URL}/orders/${orderId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'has your order' })).toBeVisible();
    expect(await advanceOrder(orderId, 'Delivered', credentials)).toBe('Delivered');
    await expect(page.getByRole('heading', { level: 1, name: 'Bel hana wel shefa!' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('order-detail')).toHaveText(/brought it at \d{1,2}:\d{2}/u);
    await assertAccessiblePage(page, testInfo, 'authenticated-delivered');

    const ordersBefore = await readOrderIds(page);
    await expect(row.getByRole('button', { name: /^Order again/u })).toBeVisible();

    // "Order again" fills the tray and never sends it.
    await page.goto(`${E2E_SPA_URL}/orders/${orderId}`);
    await page.getByRole('button', { name: 'Order this again' }).click();
    await page.waitForURL((url) => url.origin === E2E_SPA_URL && url.pathname === '/cart');
    await expect(main.getByRole('heading', { name: happyProduct.name, exact: true })).toBeVisible();
    await expect(sendButton(page)).toBeEnabled();
    expect(await readOrderIds(page)).toEqual(ordersBefore);

    // The next test starts with an empty tray.
    await page.goto(`${E2E_SPA_URL}/cart`);
    await main.getByRole('button', { name: `Take ${happyProduct.name} off your tray`, exact: true }).click();
    await expect(page.getByText('Your tray is empty', { exact: true })).toBeVisible();

    await signOutViaHeader(page);
    await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();

    assertNoBearerLeakage(audit);
    await assertNoPersistedSensitiveState(page);
  } catch (error) {
    await attachFailureArtifacts(page, audit, testInfo);
    throw error;
  }
});

test('the dish a guest chose is on the tray once after sign-in, also after a reload', async ({ page }, testInfo) => {
  const audit = new NetworkAudit(page);
  try {
    const { restaurant, happyProduct } = prepared.catalog;
    const menuPath = `/restaurants/${restaurant.id}`;
    const card = page.getByRole('article').filter({ hasText: happyProduct.name });

    await page.goto(`${E2E_SPA_URL}${menuPath}`);
    await assertAccessiblePage(page, testInfo, 'anonymous-kitchen');
    await card.getByRole('button', { name: `Add ${happyProduct.name} to your tray`, exact: true }).click();
    await completeIdentitySignIn(page, credentials, menuPath);

    await expect(page.getByRole('status').getByText('We kept your dish')).toBeVisible();
    await expect(card.getByText('On your tray: 1')).toBeVisible();
    await assertNoPersistedSensitiveState(page);
    // Nothing is remembered any more, so nothing can be sent twice.
    expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('talabat.')))).toEqual([]);

    await page.reload();
    await expect(card.getByText('On your tray: 1')).toBeVisible();
    await assertAccessiblePage(page, testInfo, 'authenticated-kitchen');

    await card.getByRole('button', { name: `Take ${happyProduct.name} off your tray`, exact: true }).click();
    await expect(card.getByRole('button', { name: `Add ${happyProduct.name} to your tray`, exact: true })).toBeVisible();

    assertNoBearerLeakage(audit);
    await assertNoPersistedSensitiveState(page);
  } catch (error) {
    await attachFailureArtifacts(page, audit, testInfo);
    throw error;
  }
});

test('a dish that runs out while the tray is open is refused, stays on the tray and is easy to take off', async ({
  page,
}, testInfo) => {
  const audit = new NetworkAudit(page);
  let madeUnavailable = false;
  try {
    const { restaurant, negativeProduct } = prepared.catalog;
    const menuPath = `/restaurants/${restaurant.id}`;
    expect(prepared.catalog.negativeProduct.available).toBe(true);

    await page.goto(`${E2E_SPA_URL}/restaurants`);
    await signInViaIdentity(page, credentials, '/restaurants');
    await expect(page.getByText(prepared.customer.displayName, { exact: true })).toBeVisible();

    const baselineOrders = await readOrderIds(page);

    await addProductToCart(page, menuPath, negativeProduct.name);
    await page.goto(`${E2E_SPA_URL}/cart`);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: negativeProduct.name, exact: true })).toBeVisible();
    await expect(sendButton(page)).toBeEnabled();

    const unavailable = await runProvisioner('make-negative-product-unavailable', credentials);
    madeUnavailable = true;
    expect(unavailable.catalog.negativeProduct.available).toBe(false);

    // The page was read before the dish ran out, so the server has to refuse it.
    const refusal = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/me/checkout');
    await sendButton(page).click();
    expect((await refusal).status()).toBe(422);

    await expect(main.getByText('Ran out', { exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: negativeProduct.name, exact: true })).toBeVisible();
    await expect(sendButton(page)).toHaveCount(0);
    await expect(main.getByRole('button', { name: `Take off ${negativeProduct.name} to go on` })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
    await assertAccessiblePage(page, testInfo, 'authenticated-tray-ran-out');

    // The menu says so by itself when the tray is opened again.
    await page.reload();
    await expect(main.getByText('Ran out', { exact: true })).toBeVisible();
    await expect(sendButton(page)).toHaveCount(0);

    expect(await readOrderIds(page)).toEqual(baselineOrders);

    await page.goto(`${E2E_SPA_URL}/cart`);
    await main.getByRole('button', { name: `Take it off: ${negativeProduct.name}`, exact: true }).click();
    await expect(page.getByText('Your tray is empty', { exact: true })).toBeVisible();

    assertNoBearerLeakage(audit);
    await assertNoPersistedSensitiveState(page);
  } catch (error) {
    await attachFailureArtifacts(page, audit, testInfo);
    throw error;
  } finally {
    if (madeUnavailable) {
      await runProvisioner('restore', credentials).catch(() => undefined);
    }
  }
});

function sendButton(page: Page): Locator {
  return page.getByRole('main').getByRole('button', { name: /^Send to the kitchen .*\d/u });
}

function orderIdFromUrl(url: string): number {
  const match = /^\/orders\/(\d+)$/u.exec(new URL(url).pathname);
  if (!match) {
    throw new Error(`could not extract an order id from the URL '${url}'`);
  }
  return Number(match[1]);
}

async function addProductToCart(page: Page, menuPath: string, productName: string): Promise<void> {
  await page.goto(`${E2E_SPA_URL}${menuPath}`);
  const card = page.getByRole('article').filter({ hasText: productName });
  await expect(card.getByRole('heading', { name: productName })).toBeVisible();
  await card.getByRole('button', { name: `Add ${productName} to your tray`, exact: true }).click();
  await expect(card.getByText('On your tray: 1')).toBeVisible();
}

/** On a phone the order rides above the tabs of the market. */
async function assertLiveStripOnPhone(page: Page, orderId: number): Promise<void> {
  const originalViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${E2E_SPA_URL}/restaurants`);
  const strip = page.getByRole('status').getByRole('link').filter({ hasText: `Order #${orderId}` });
  await expect(strip).toBeVisible();
  await expect(page.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  if (originalViewport) await page.setViewportSize(originalViewport);
}

async function readOrderIds(page: Page): Promise<string[]> {
  await page.goto(`${E2E_SPA_URL}/orders`);
  await expect(page.getByRole('heading', { name: 'Your orders' })).toBeVisible();
  const links = page.getByRole('main').getByRole('listitem').getByRole('link');
  await Promise.race([
    links.first().waitFor({ state: 'visible' }),
    page.getByText('No orders yet', { exact: true }).waitFor({ state: 'visible' }),
  ]);
  const ids: string[] = [];
  for (const text of await links.allTextContents()) {
    const match = /#(\d+)/u.exec(text);
    if (match) {
      ids.push(match[1]);
    }
  }
  return ids;
}

async function assertKeyboardAndResponsiveOrderingControls(page: Page): Promise<void> {
  const originalViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(sendButton(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const send = sendButton(page);
  await send.focus();
  await expect(send).toBeFocused();
  expect(await send.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(42);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(send).toBeEnabled();

  // Below 768px the links are tabs and the header has no customer name (P6b-T2), so the rest of the
  // journey runs at the original desktop size again.
  if (originalViewport) await page.setViewportSize(originalViewport);
}
