import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BASE_PATH } from '@talabat/api-customer';
import { APP_CONFIG_READY } from '@talabat/core-config';

import { CUSTOMER_POLL_INTERVALS } from './customer-poll-intervals';
import { provideCustomerConfig } from './provide-customer-config';

/** The Customer runtime config: app-neutral keys for core-*, Customer-owned polling keys for the order screens. */
describe('provideCustomerConfig', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  function stubConfig(body: unknown): void {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) }));
  }

  it('points the generated Customer client at apiBaseUrl and exposes the Customer poll intervals', async () => {
    stubConfig({
      identityAuthority: 'https://identity.example.test',
      apiBaseUrl: 'https://customer-api.example.test',
      clientId: 'talabat-customer-spa',
      scopes: 'openid customer.api',
      orderStatusPollMs: 10000,
      orderListPollMs: 20000,
    });
    TestBed.configureTestingModule({ providers: [provideCustomerConfig()] });

    await TestBed.inject(ApplicationInitStatus).donePromise;

    expect(TestBed.inject(BASE_PATH)).toBe('https://customer-api.example.test');
    expect(TestBed.inject(CUSTOMER_POLL_INTERVALS)).toEqual({ orderStatusPollMs: 10000, orderListPollMs: 20000 });
  });

  it('refuses to start from the old Customer-named API key', async () => {
    stubConfig({
      identityAuthority: 'https://identity.example.test',
      customerApiBaseUrl: 'https://customer-api.example.test',
      clientId: 'talabat-customer-spa',
      scopes: 'openid customer.api',
      orderStatusPollMs: 10000,
      orderListPollMs: 20000,
    });
    TestBed.configureTestingModule({ providers: [provideCustomerConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(/customerApiBaseUrl/);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(/customerApiBaseUrl/);
  });
});
