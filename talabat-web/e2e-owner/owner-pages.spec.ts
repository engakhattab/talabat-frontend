import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { assertAccessiblePage } from '../e2e/support/accessibility';
import { NetworkAudit, redactSensitiveUrl } from '../e2e/support/network-audit';
import { isAllowedBearerRequest } from './support/bearer-boundary';
import { NEXT_READ, openRefusal, refuse, take, ticketIn } from './support/board';
import { openCustomer } from './support/customer';
import { signInToOwnerApp } from './support/owner-session';
import { audited, clearStage, openStage, orderAt, setStage, type Stage } from './support/stage';
import { IDENTITY_ORIGIN, OWNER_SPA_URL } from './support/topology';

/**
 * Every page of the Owner app at every width, at 200% zoom and right to left (specs/009, test 46). Each view must fit
 * without scrolling sideways. The pictures go to `test-results/owner-pages/`, for a person to look at.
 */
test.describe.configure({ mode: 'serial' });

/** A page at 200% zoom has half the CSS pixels and twice the density, so 1280px becomes 640px. */
const VIEWS = [
  { name: '320', width: 320, height: 720, rtl: false },
  { name: '768', width: 768, height: 1024, rtl: false },
  { name: '1024', width: 1024, height: 768, rtl: false },
  { name: '1280', width: 1280, height: 800, rtl: false },
  { name: '1280-zoom-200', width: 640, height: 400, rtl: false },
  { name: '1024-zoom-200', width: 512, height: 384, rtl: false },
  { name: '320-rtl', width: 320, height: 720, rtl: true },
  { name: '1280-rtl', width: 1280, height: 800, rtl: true },
] as const;

const PICTURES = 'test-results/owner-pages';

let stage: Stage | undefined;
/** One order in each column of the board. */
let orders: { readonly waiting: number; readonly cooking: number; readonly ready: number } | undefined;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000);
  stage = await setStage(browser);
  await openStage(browser, stage);
  const customer = await openCustomer(browser, stage.credentials.customer, stage.owner.restaurantId);
  orders = {
    ready: await orderAt(stage, customer),
    cooking: await orderAt(stage, customer),
    waiting: await orderAt(stage, customer),
  };
  await customer.context().close();
});

test.afterAll(async ({ browser }) => {
  test.setTimeout(120_000);
  if (stage) await clearStage(browser, stage);
});

/** Looks at what is on the screen in every view. `anchor` proves that the right thing is shown. */
async function look(page: Page, testInfo: TestInfo, name: string, anchor: () => Promise<void>): Promise<void> {
  for (const view of VIEWS) {
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.evaluate((dir) => document.documentElement.setAttribute('dir', dir), view.rtl ? 'rtl' : 'ltr');
    await anchor();
    await page.screenshot({ path: `${PICTURES}/${name}-${view.name}.png`, fullPage: true });
    const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(tooWide, `${name} scrolls sideways at ${view.name}`).toBeLessThanOrEqual(0);
    if (view.name === '320' || view.name === '1280') await assertAccessiblePage(page, testInfo, `${name}-${view.name}`);
  }
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'ltr'));
}

test('#46 every page of the kitchen', async ({ page }, testInfo) => {
  test.setTimeout(420_000);
  if (!stage || !orders) throw new Error('the stage was not set');
  const { waiting, cooking, ready } = orders;
  await audited(page, testInfo, stage, async () => {
    const open = (path: string) => page.goto(`${OWNER_SPA_URL}${path}`);

    await expect(ticketIn(page, 'New', waiting)).toBeVisible(NEXT_READ);
    await take(page, cooking, 'Accept', 'In the kitchen');
    await take(page, cooking, 'Start cooking', 'In the kitchen');
    await take(page, ready, 'Accept', 'In the kitchen');
    await page.getByRole('button', { name: `More for order ${ready}`, exact: true }).click();
    await page.getByRole('menuitem', { name: /It’s ready now/u }).click();
    await expect(ticketIn(page, 'On the counter', ready)).toBeVisible();

    await look(page, testInfo, 'orders', () => expect(ticketIn(page, 'New', waiting)).toBeVisible());
    await openRefusal(page, waiting, 'reject');
    await look(page, testInfo, 'orders-reject', () => expect(page.getByRole('dialog')).toBeVisible());
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Your account' }).click();
    await look(page, testInfo, 'account', () => expect(page.getByRole('dialog')).toBeVisible());
    await page.keyboard.press('Escape');

    // The board is the way to end them, and the History page then has them.
    await refuse(page, waiting, 'reject', 'Too busy right now', 'Made by the gate suite');
    await refuse(page, cooking, 'cancel', 'A problem in the kitchen');
    await refuse(page, ready, 'cancel', 'A problem in the kitchen');

    await open('/menu');
    const dish = page.getByRole('main').getByRole('listitem').getByRole('link').first();
    await expect(dish).toBeVisible();
    await look(page, testInfo, 'menu', () => expect(dish).toBeVisible());
    const dishPath = (await dish.getAttribute('href')) ?? '';
    await open('/menu/new');
    await look(page, testInfo, 'menu-new', () => expect(page.getByLabel('Price')).toBeVisible());
    await open(dishPath);
    await look(page, testInfo, 'menu-dish', () => expect(page.getByLabel('Price')).toBeVisible());

    await open('/history');
    const past = page.getByRole('main').getByRole('button', { name: new RegExp(`^Order ${waiting}\\b`, 'u') });
    await expect(past).toBeVisible();
    await look(page, testInfo, 'history', () => expect(past).toBeVisible());
    await past.click();
    await look(page, testInfo, 'history-order', () => expect(page.getByRole('dialog')).toBeVisible());

    await open('/hours');
    await look(page, testInfo, 'hours', () => expect(page.getByRole('textbox', { name: 'Opens' })).toBeVisible());
    await open('/no-such-page');
    await expect(page).toHaveTitle(/Page not found/u);
    await look(page, testInfo, 'not-found', () => expect(page.getByRole('main').getByRole('heading').first()).toBeVisible());
  });
});

test('#46 the pages outside the kitchen', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  if (!stage) throw new Error('the stage was not set');
  const { customer } = stage.credentials;
  const audit = new NetworkAudit(page);
  const shown = (name: string) => () => expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();

  // Somebody without a kitchen: the test customer.
  await signInToOwnerApp(page, customer.email, customer.password, '/no-kitchen');
  await look(page, testInfo, 'no-kitchen', shown('No kitchen on this account'));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL((url) => url.origin === OWNER_SPA_URL && url.pathname === '/signout-callback');
  await look(page, testInfo, 'signed-out', shown('You’re signed out'));

  await page.route(`${IDENTITY_ORIGIN}/**`, (route) => route.abort());
  await page.goto(`${OWNER_SPA_URL}/orders`);
  await page.waitForURL((url) => url.pathname === '/signin-unavailable');
  await look(page, testInfo, 'signin-unavailable', shown('Sign-in isn’t available'));
  await page.goto(`${OWNER_SPA_URL}/signin-callback?error=access_denied`);
  await look(page, testInfo, 'signin-failed', shown('Sign-in didn’t finish'));
  const leaked = audit.requests.filter(({ hasBearer, url }) => hasBearer && !isAllowedBearerRequest(url));
  expect(leaked.map(({ url }) => redactSensitiveUrl(url))).toEqual([]);
});
