import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BASE_PATH } from '@talabat/api-owner';
import { APP_CONFIG, APP_CONFIG_READY } from '@talabat/core-config';

import { OWNER_POLL_INTERVALS } from './owner-poll-intervals';
import { OWNER_URLS } from './owner-urls';
import { provideOwnerConfig } from './provide-owner-config';

/**
 * The Owner runtime config (specs/009 D7, D14): the app-neutral keys for core-*, plus the
 * Owner's own polling keys for the active orders and the kitchen itself.
 */
describe('provideOwnerConfig', () => {
  const validConfig = {
    identityAuthority: 'https://identity.example.test',
    apiBaseUrl: 'https://owner-api.example.test',
    clientId: 'talabat-owner-spa',
    scopes: 'openid owner.api',
    ordersPollMs: 10000,
    restaurantPollMs: 60000,
    photosBaseUrl: 'https://photos.example.test',
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  function stubConfig(body: unknown): void {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) }));
  }

  it('points the generated Owner client at apiBaseUrl and exposes the Owner poll intervals', async () => {
    stubConfig(validConfig);
    TestBed.configureTestingModule({ providers: [provideOwnerConfig()] });

    await TestBed.inject(ApplicationInitStatus).donePromise;

    expect(TestBed.inject(BASE_PATH)).toBe('https://owner-api.example.test');
    expect(TestBed.inject(APP_CONFIG).clientId).toBe('talabat-owner-spa');
    expect(TestBed.inject(OWNER_POLL_INTERVALS)).toEqual({ ordersPollMs: 10000, restaurantPollMs: 60000 });
  });

  it('refuses to start without a Owner poll interval', async () => {
    const { restaurantPollMs: _omitted, ...withoutRestaurantPoll } = validConfig;
    stubConfig(withoutRestaurantPoll);
    TestBed.configureTestingModule({ providers: [provideOwnerConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(/restaurantPollMs/);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(/restaurantPollMs/);
  });

  it('knows where the photos of the dishes are', async () => {
    stubConfig(validConfig);
    TestBed.configureTestingModule({ providers: [provideOwnerConfig()] });

    await TestBed.inject(ApplicationInitStatus).donePromise;

    expect(TestBed.inject(OWNER_URLS)).toEqual({ photosBaseUrl: 'https://photos.example.test' });
  });

  it('refuses to start without the address of the photos', async () => {
    const { photosBaseUrl: _omitted, ...withoutPhotos } = validConfig;
    stubConfig(withoutPhotos);
    TestBed.configureTestingModule({ providers: [provideOwnerConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(/photosBaseUrl/);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(/photosBaseUrl/);
  });

  it('refuses to start from a Customer polling key', async () => {
    stubConfig({ ...validConfig, orderStatusPollMs: 10000 });
    TestBed.configureTestingModule({ providers: [provideOwnerConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(/orderStatusPollMs/);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(/orderStatusPollMs/);
  });
});
