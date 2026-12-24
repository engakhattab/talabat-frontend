import { openApp } from './testing/customer-app';

/** An order inside the shell (boards 62 and 65). What the page itself says is in order-details.page.spec.ts. */
describe('Following an order in the shell', () => {
  const tabs = (app: Awaited<ReturnType<typeof openApp>>) => app.host.querySelector('tal-tab-bar');

  it('fills a phone and has its own way back, without header and tabs', async () => {
    const app = await openApp('/orders/35', { signedIn: true });

    expect(app.text(app.host.querySelector('h1'))).toBe('Cairo Grill has your order');
    expect(app.host.querySelector('header')).toBeNull();
    expect(tabs(app)).toBeNull();
    expect(app.host.querySelector('a[aria-label="Back to your orders"]')?.getAttribute('href')).toBe('/orders');
  });

  it('keeps the header on a wide screen, and the tray stays away', async () => {
    const app = await openApp('/orders/35', { signedIn: true, width: 1280 });

    expect(app.host.querySelector('header')).not.toBeNull();
    expect(app.column()).toBeNull();
    expect(app.text(app.host.querySelector('nav [aria-current="page"]'))).toBe('Orders');
  });

  it('leaves the list of orders its header and tabs', async () => {
    const app = await openApp('/orders', { signedIn: true });

    expect(app.host.querySelector('header')).not.toBeNull();
    expect(tabs(app)).not.toBeNull();
  });
});
