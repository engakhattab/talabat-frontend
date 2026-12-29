import { ApplicationInitStatus, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { APP_CONFIG, APP_CONFIG_READY, AppConfig, PollIntervals } from './app-config';
import { AppConfigError, parseAppConfig, provideAppConfig } from './provide-app-config';

/** An app's own polling keys: core-config knows only that they are positive integers. */
const POLL_KEYS = ['orderStatusPollMs', 'orderListPollMs'] as const;
type PollKey = (typeof POLL_KEYS)[number];
const POLL_INTERVALS = new InjectionToken<PollIntervals<PollKey>>('TEST_POLL_INTERVALS');
const pollOptions = { pollKeys: POLL_KEYS, pollIntervals: POLL_INTERVALS };

const neutralConfig: AppConfig = {
  identityAuthority: 'https://identity.example.test',
  apiBaseUrl: 'https://api.example.test',
  clientId: 'customer-spa',
  scopes: 'openid profile',
};
const polls = { orderStatusPollMs: 10000, orderListPollMs: 20000 };

describe('provideAppConfig', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  function stubConfigResponse(body: unknown, ok = true, status = 200) {
    const fetchMock = vi.fn().mockResolvedValue({
      ok,
      status,
      json: () =>
        typeof body === 'string'
          ? Promise.reject(new SyntaxError('Unexpected token'))
          : Promise.resolve(body),
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  async function expectRejected(body: unknown, ok = true, status = 200) {
    stubConfigResponse(body, ok, status);
    TestBed.configureTestingModule({ providers: [provideAppConfig(pollOptions)] });

    const ready = TestBed.inject(APP_CONFIG_READY);
    await expect(ready).rejects.toThrow(AppConfigError);
    const initStatus = TestBed.inject(ApplicationInitStatus);
    await expect(initStatus.donePromise).rejects.toThrow(AppConfigError);
    expect(() => TestBed.inject(APP_CONFIG)).toThrow(AppConfigError);
    expect(() => TestBed.inject(POLL_INTERVALS)).toThrow(AppConfigError);
  }

  async function expectRejectedFetch() {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    TestBed.configureTestingModule({ providers: [provideAppConfig(pollOptions)] });

    const ready = TestBed.inject(APP_CONFIG_READY);
    await expect(ready).rejects.toThrow(AppConfigError);
    const initStatus = TestBed.inject(ApplicationInitStatus);
    await expect(initStatus.donePromise).rejects.toThrow(AppConfigError);
    expect(() => TestBed.inject(APP_CONFIG)).toThrow(AppConfigError);
  }

  it('loads runtime config before making APP_CONFIG and the app poll intervals available', async () => {
    const fetchMock = stubConfigResponse({ ...neutralConfig, ...polls });

    TestBed.configureTestingModule({
      providers: [provideAppConfig(pollOptions)],
    });

    const initStatus = TestBed.inject(ApplicationInitStatus);
    await initStatus.donePromise;
    await TestBed.inject(APP_CONFIG_READY);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/assets/config.json');
    expect(TestBed.inject(APP_CONFIG)).toEqual(neutralConfig);
    expect(TestBed.inject(POLL_INTERVALS)).toEqual(polls);
  });

  it('accepts the app-neutral keys alone when the app owns no poll keys', async () => {
    stubConfigResponse(neutralConfig);
    TestBed.configureTestingModule({ providers: [provideAppConfig()] });

    await TestBed.inject(APP_CONFIG_READY);

    expect(TestBed.inject(APP_CONFIG)).toEqual(neutralConfig);
  });

  it('rejects a rejected fetch before provider use', async () => {
    await expectRejectedFetch();
  });

  it('rejects a non-2xx fetch before provider use', async () => {
    await expectRejected({}, false, 503);
  });

  it('rejects malformed JSON before provider use', async () => {
    await expectRejected('not-json');
  });

  it.each([
    ['non-object JSON', ['identityAuthority']],
    ['null JSON', null],
    ['string JSON', 'identityAuthority'],
  ] as const)('rejects %s', async (_label, body) => {
    await expectRejected(body);
  });

  it.each([
    ['missing identityAuthority', { apiBaseUrl: 'https://api.example.test', clientId: 'customer-spa', scopes: 'openid profile', ...polls }],
    ['missing apiBaseUrl', { identityAuthority: 'https://identity.example.test', clientId: 'customer-spa', scopes: 'openid profile', ...polls }],
    ['missing clientId', { identityAuthority: 'https://identity.example.test', apiBaseUrl: 'https://api.example.test', scopes: 'openid profile', ...polls }],
    ['missing scopes', { identityAuthority: 'https://identity.example.test', apiBaseUrl: 'https://api.example.test', clientId: 'customer-spa', ...polls }],
    ['extra key', { ...neutralConfig, ...polls, clientSecret: 'top-secret' }],
  ])('rejects %s', async (_label, body) => {
    await expectRejected(body);
  });

  it.each([
    ['the Customer-named API key instead of apiBaseUrl', { identityAuthority: 'https://identity.example.test', customerApiBaseUrl: 'https://api.example.test', clientId: 'customer-spa', scopes: 'openid profile', ...polls }],
    ['the Customer-named API key beside apiBaseUrl', { ...neutralConfig, customerApiBaseUrl: 'https://api.example.test', ...polls }],
  ])('rejects %s', async (_label, body) => {
    await expectRejected(body);
  });

  it.each([
    ['invalid authority URL', { ...neutralConfig, identityAuthority: 'not-a-url', ...polls }],
    ['relative authority URL', { ...neutralConfig, identityAuthority: '/authority', ...polls }],
    ['non-http authority scheme', { ...neutralConfig, identityAuthority: 'ftp://identity.example.test', ...polls }],
    ['invalid API URL', { ...neutralConfig, apiBaseUrl: 'not-a-url', ...polls }],
    ['non-http API scheme', { ...neutralConfig, apiBaseUrl: 'javascript:alert(1)', ...polls }],
  ])('rejects %s', async (_label, body) => {
    await expectRejected(body);
  });

  it.each([
    ['empty clientId', { ...neutralConfig, clientId: '', ...polls }],
    ['empty scopes', { ...neutralConfig, scopes: '', ...polls }],
    ['non-string clientId', { ...neutralConfig, clientId: 42, ...polls }],
    ['non-string scopes', { ...neutralConfig, scopes: ['openid'], ...polls }],
  ])('rejects %s', async (_label, body) => {
    await expectRejected(body);
  });

  it('accepts only allowed public values and rejects token-holding extras', async () => {
    const allowed = stubConfigResponse({ ...neutralConfig, ...polls });

    TestBed.configureTestingModule({ providers: [provideAppConfig(pollOptions)] });
    await TestBed.inject(APP_CONFIG_READY);

    expect(allowed).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(APP_CONFIG).clientId).toBe('customer-spa');
  });

  it.each([
    ['missing orderStatusPollMs', { orderListPollMs: 20000 }],
    ['missing orderListPollMs', { orderStatusPollMs: 10000 }],
    ['zero orderStatusPollMs', { orderStatusPollMs: 0, orderListPollMs: 20000 }],
    ['negative orderListPollMs', { orderStatusPollMs: 10000, orderListPollMs: -1 }],
    ['fractional orderStatusPollMs', { orderStatusPollMs: 10000.5, orderListPollMs: 20000 }],
    ['string orderListPollMs', { orderStatusPollMs: 10000, orderListPollMs: '20000' }],
  ])('orderStatusPollMs and orderListPollMs are required positive integers in runtime config (%s)', async (_label, pollValues) => {
    await expectRejected({ ...neutralConfig, ...pollValues });
  });

  it('rejects an app poll key that another app does not own', async () => {
    stubConfigResponse({ ...neutralConfig, ...polls });
    TestBed.configureTestingModule({ providers: [provideAppConfig()] });

    await expect(TestBed.inject(APP_CONFIG_READY)).rejects.toThrow(AppConfigError);
    await expect(TestBed.inject(ApplicationInitStatus).donePromise).rejects.toThrow(AppConfigError);
  });
});

describe('parseAppConfig', () => {
  it('returns the neutral config and the app poll intervals separately', () => {
    const parsed = parseAppConfig({ ...neutralConfig, deliveryQueuePollMs: 15000 }, ['deliveryQueuePollMs']);

    expect(parsed.config).toEqual(neutralConfig);
    expect(parsed.pollIntervals).toEqual({ deliveryQueuePollMs: 15000 });
  });

  it('rejects an app poll key that shadows a neutral key', () => {
    expect(() => parseAppConfig(neutralConfig, ['clientId'])).toThrow(AppConfigError);
  });

  it('returns the addresses an app owns apart from the neutral config', () => {
    const parsed = parseAppConfig({ ...neutralConfig, photosBaseUrl: 'https://photos.example.test' }, [], ['photosBaseUrl']);

    expect(parsed.config).toEqual(neutralConfig);
    expect(parsed.urls).toEqual({ photosBaseUrl: 'https://photos.example.test' });
  });

  it.each([
    ['missing', {}],
    ['relative', { photosBaseUrl: '/photos' }],
    ['not http', { photosBaseUrl: 'ftp://photos.example.test' }],
  ])('rejects an address an app owns that is %s', (_label, urls) => {
    expect(() => parseAppConfig({ ...neutralConfig, ...urls }, [], ['photosBaseUrl'])).toThrow(/photosBaseUrl/);
  });

  it('rejects an address key that shadows a neutral key', () => {
    expect(() => parseAppConfig(neutralConfig, [], ['apiBaseUrl'])).toThrow(/shadows/);
  });
});
