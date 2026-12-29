import { expect, test, type Page } from '@playwright/test';

import { advanceOrder } from '../e2e/support/test-data';
import { NEXT_READ, refuse, take, ticket, ticketIn } from './support/board';
import { openCustomer, readOrderAsCustomer } from './support/customer';
import { readHours, saveHours } from './support/kitchen';
import { openTab } from './support/owner-session';
import { audited, clearStage, openStage, orderAt, setStage, type Stage } from './support/stage';

/**
 * The Phase 7 gate suite (specs/009, tests 42 to 45) against the running backend: the test owner of a seeded kitchen in
 * the Owner app, and the test customer in the Customer app. The scenarios share one kitchen, so they run one by one.
 */
test.describe.configure({ mode: 'serial' });

let stage: Stage | undefined;
let customer: Page;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000);
  stage = await setStage(browser);
  await openStage(browser, stage);
  customer = await openCustomer(browser, stage.credentials.customer, stage.owner.restaurantId);
});

test.afterAll(async ({ browser }) => {
  test.setTimeout(120_000);
  if (stage) await clearStage(browser, stage);
});

function ready(): Stage {
  if (!stage) throw new Error('the stage was not set');
  return stage;
}

function pastOrder(page: Page, orderId: number) {
  return page.getByRole('main').getByRole('button', { name: new RegExp(`^Order ${orderId}\\b`, 'u') });
}

test('#42 an order is accepted, cooked and ready, and leaves the board at the Hand-over', async ({ page }, testInfo) => {
  const { credentials } = ready();
  await audited(page, testInfo, ready(), async () => {
    const orderId = await orderAt(ready(), customer);
    // No reload anywhere: the board reads itself every ten seconds.
    await expect(ticketIn(page, 'New', orderId)).toBeVisible(NEXT_READ);
    await expect(page.getByRole('region', { name: 'Waiting orders' })).toBeVisible();

    await take(page, orderId, 'Accept', 'In the kitchen');
    await take(page, orderId, 'Start cooking', 'In the kitchen');
    await take(page, orderId, 'Food is ready', 'On the counter');

    // The agent's part. The food has left the kitchen, and the board with it, before the customer has it.
    const onTheWay = await advanceOrder(orderId, 'OutForDelivery', credentials.customer);
    try {
      expect(onTheWay).toBe('OnTheWay');
      await expect(ticket(page, orderId)).toHaveCount(0, NEXT_READ);
    } finally {
      // Nobody can cancel it any more, and an open Delivery keeps the test agent busy for every later run.
      expect(await advanceOrder(orderId, 'Delivered', credentials.customer)).toBe('Delivered');
    }

    await openTab(page, 'History');
    await expect(pastOrder(page, orderId)).toContainText('Handed over');
    await pastOrder(page, orderId).click();
    await expect(page.getByRole('dialog').getByText(/^Delivered by /u)).toBeVisible();
  });
});

async function deleteDish(page: Page, name: string): Promise<void> {
  const link = page.getByRole('main').getByRole('link', { name, exact: true });
  await link.click();
  await page.getByRole('button', { name: 'Delete this dish', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete it', exact: true }).click();
  // The window closes when the server has confirmed. Until then it hides the menu behind it, which would look deleted.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(link).toHaveCount(0);
}

for (const { name, accept, step, reason, code, toCustomer, tag } of [
  {
    name: '#43 a rejected order',
    accept: false,
    step: 'reject',
    reason: 'Too busy right now',
    code: 'RestaurantBusy',
    toCustomer: 'The kitchen had too many orders.',
    tag: 'You rejected it',
  },
  {
    name: '#43 an order cancelled after accepting',
    accept: true,
    step: 'cancel',
    reason: 'A problem in the kitchen',
    code: 'KitchenIssue',
    toCustomer: 'There was a problem in the kitchen.',
    tag: 'You cancelled it',
  },
] as const) {
  test(`${name} tells the customer the reason and never the note`, async ({ page }, testInfo) => {
    const note = `Only for the kitchen ${Date.now()}`;
    await audited(page, testInfo, ready(), async () => {
      const orderId = await orderAt(ready(), customer);
      await expect(ticketIn(page, 'New', orderId)).toBeVisible(NEXT_READ);
      if (accept) await take(page, orderId, 'Accept', 'In the kitchen');
      await refuse(page, orderId, step, reason, note);

      const sent = await readOrderAsCustomer(customer, orderId);
      await expect(customer.getByText(toCustomer).first()).toBeVisible();
      await expect(customer.getByText(note)).toHaveCount(0);
      expect(sent, 'this is not the answer about the ended order').toContain(code);
      expect(sent, 'the server sent the note to the customer').not.toContain(note);

      await openTab(page, 'History');
      await expect(pastOrder(page, orderId)).toContainText(tag);
      await pastOrder(page, orderId).click();
      const details = page.getByRole('dialog');
      await expect(details.getByText(reason, { exact: true })).toBeVisible();
      await expect(details.getByText(note, { exact: true })).toBeVisible();
    });
  });
}

test('#44 a dish of its own is added, changed, turned off and on, and deleted', async ({ page }, testInfo) => {
  const name = `E2E Dish ${Date.now()}`;
  await audited(page, testInfo, ready(), async () => {
    await openTab(page, 'Menu');
    const main = page.getByRole('main');
    const dish = main.getByRole('listitem').filter({ has: page.getByRole('link', { name, exact: true }) });
    const seeded = main.getByRole('listitem').filter({ hasNotText: name });
    await expect(seeded.first()).toBeVisible();
    // A run that failed half-way may have left its dish.
    for (const left of await main.getByRole('link', { name: /^E2E Dish \d+$/u }).allInnerTexts()) await deleteDish(page, left);
    const before = await seeded.allInnerTexts();

    // In the header of a wide screen, and above the list of a narrow one.
    await page.getByRole('link', { name: 'New dish' }).click();
    await main.getByLabel('Name').fill(name);
    await main.getByLabel('What’s in it').fill('Made by the gate suite');
    await main.getByLabel('Price').fill('41.50');
    await main.getByRole('button', { name: 'Add to the menu', exact: true }).click();
    await expect(dish).toContainText('EGP 41.50');

    await dish.getByRole('link', { name, exact: true }).click();
    await main.getByLabel('Price').fill('43');
    await main.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
    await expect(dish).toContainText('EGP 43');

    const works = dish.getByRole('switch', { name, exact: true });
    await works.click();
    await expect(works).not.toBeChecked();
    await works.click();
    await expect(works).toBeChecked();

    await deleteDish(page, name);

    // Read again from the server: the dish is gone and the seeded ones are as they were.
    await page.reload();
    await expect(seeded.first()).toBeVisible();
    await expect(dish).toHaveCount(0);
    expect(await seeded.allInnerTexts()).toEqual(before);
  });
});

test('#45 a pause and new hours close the kitchen, and both are put back', async ({ page }, testInfo) => {
  await audited(page, testInfo, ready(), async () => {
    await page.getByRole('banner').getByRole('button', { name: 'Pause orders', exact: true }).click();
    const paused = page.getByRole('status').filter({ hasText: 'You’re paused' });
    for (const tab of ['Orders', 'Menu', 'History', 'Hours'] as const) {
      await openTab(page, tab);
      await expect(paused, `${tab} does not say that the kitchen is paused`).toBeVisible();
    }
    await paused.getByRole('button', { name: 'Start taking orders' }).click();
    await expect(paused).toHaveCount(0);

    const before = await readHours(page);
    // One minute a day that is not now, on the clock of the kitchen.
    const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format();
    const closed = Number(now) < 12 ? { opens: '18:00', closes: '18:01' } : { opens: '06:00', closes: '06:01' };
    expect(await saveHours(page, closed)).toBe(false);
    const answer = page.getByRole('dialog');
    await expect(answer.getByRole('heading', { name: 'Saved. You’re closed now' })).toBeVisible();
    await answer.getByRole('button', { name: 'OK', exact: true }).click();

    expect(await saveHours(page, before)).toBe(true);
    await expect(page.getByRole('main').getByText(/^Saved\. You’re open/u)).toBeVisible();
    await page.reload();
    expect(await readHours(page)).toEqual(before);
  });
});
