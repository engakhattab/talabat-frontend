import { bootstrapDelivery } from './bootstrap';

/**
 * Test catalogue T3 #17: the app boots from runtime config, and a missing or malformed config shows the bootstrap
 * failure view instead of a blank screen. `bootstrapDelivery()` is exactly what `main.ts` runs.
 */
describe('bootstrapDelivery', () => {
  beforeEach(() => {
    document.body.replaceChildren(document.createElement('app-root'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  function failureView(): HTMLElement | null {
    return document.getElementById('bootstrap-failure');
  }

  it('shows the bootstrap failure view when the runtime config is malformed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ apiBaseUrl: 'not a url', clientId: 'talabat-delivery-spa' }),
      }),
    );

    await bootstrapDelivery();

    const view = failureView();
    expect(view?.getAttribute('role')).toBe('alert');
    expect(view?.querySelector('h1')?.textContent).toContain('Something went wrong');
    expect(view?.querySelector('button')?.textContent).toBe('Reload');
    expect(view?.textContent).not.toContain('Invalid runtime config');
  });

  it('shows the bootstrap failure view when the runtime config cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, json: () => Promise.resolve({}) }));

    await bootstrapDelivery();

    expect(failureView()).not.toBeNull();
  });
});
