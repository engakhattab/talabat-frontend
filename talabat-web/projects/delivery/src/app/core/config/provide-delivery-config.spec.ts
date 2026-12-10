import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BASE_PATH } from '@talabat/api-delivery';
import { APP_CONFIG, APP_CONFIG_READY } from '@talabat/core-config';

import { DELIVERY_POLL_INTERVALS } from './delivery-poll-intervals';
import { provideDeliveryConfig } from './provide-delivery-config';

/**
 * The Delivery runtime config (design D5, D15; test catalogue T3 #17): the app-neutral keys for core-*, plus the
 * Delivery's own polling keys for the queue and the active delivery.
 */
describe('provideDeliveryConfig', () => {
  const validConfig = {
    identityAuthority: 'https://identity.example.test',
    apiBaseUrl: 'https://delivery-api.example.test',
    clientId: 'talabat-delivery-spa',
    scopes: 'openid delivery.api',
    queuePollMs: 20000,
    activeDeliveryPollMs: 10000,
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  function stubConfig(body: unknown): void {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) }));
  }

  it('points the generated Delivery client at apiBaseUrl and exposes the Delivery poll intervals', async () => {
    stubConfig(validConfig);
    TestBed.configureTestingModule({ providers: [provideDeliveryConfig()] });

    await TestBed.inject(ApplicationInitStatus).donePromise;

    expect(TestBed.inject(BASE_PATH)).toBe('https://delivery-api.example.test');
    expect(TestBed.inject(APP_CONFIG).clientId).toBe('talabat-delivery-spa');
    expect(TestBed.inject(DELIVERY_POLL_INTERVALS)).toEqual({ queuePollMs: 20000, activeDeliveryPollMs: 10000 });
  });

  it('refuses to start without a Delivery poll interval', async () => {
    const { activeDeliveryPollMs: _omitted, ...withoutActivePoll } = validConfig;
    stubConfig(withoutActivePoll);
    TestBed.configureTestingModule({ providers: [provideDeliveryConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(/activeDeliveryPollMs/);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(/activeDeliveryPollMs/);
  });

  it('refuses to start from a Customer polling key', async () => {
    stubConfig({ ...validConfig, orderStatusPollMs: 10000 });
    TestBed.configureTestingModule({ providers: [provideDeliveryConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(/orderStatusPollMs/);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(/orderStatusPollMs/);
  });
});
