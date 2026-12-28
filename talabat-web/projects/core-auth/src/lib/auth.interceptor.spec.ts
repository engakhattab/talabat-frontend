import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfig } from '@talabat/core-config';
import { firstValueFrom } from 'rxjs';

import { AUTH_APP_OPTIONS, AuthAppOptions } from './auth-app-options';
import { authInterceptor, isProtectedApiRequest } from './auth.interceptor';
import { AuthStore } from './auth.store';
import { AUTH_RUNTIME_CONFIG } from './oidc-config';

describe('isProtectedApiRequest with the Customer prefix', () => {
  const base = 'https://localhost:7056';

  it.each([
    'https://localhost:7056/api/me/profile',
    'https://localhost:7056/api/me/profile?include=addresses',
  ])('accepts protected Customer API URL %s', (url) => {
    expect(isProtectedApiRequest(url, base, '/api/me')).toBe(true);
  });

  it.each([
    'https://localhost:7237/api/me/profile',
    'http://localhost:4200/assets/config.json',
    'https://example.com/api/me/profile',
    'https://localhost:7056.evil.example/api/me/profile',
    'https://localhost:7056-other.example/api/me/profile',
    'https://localhost:7056/api/metadata',
    'https://localhost:7056/api/meevil/profile',
    'https://localhost:7056/api/catalog/restaurants',
  ])('rejects untrusted or non-protected URL %s', (url) => {
    expect(isProtectedApiRequest(url, base, '/api/me')).toBe(false);
  });
});

describe('isProtectedApiRequest with the Delivery prefix', () => {
  const base = 'https://localhost:7180';

  it.each([
    'https://localhost:7180/api/agent',
    'https://localhost:7180/api/agent/status',
    'https://localhost:7180/api/agent/deliveries/pending?page=1',
  ])('accepts a path under the configured prefix: %s', (url) => {
    expect(isProtectedApiRequest(url, base, '/api/agent')).toBe(true);
  });

  it.each([
    ['a lookalike path', 'https://localhost:7180/api/agentx'],
    ['a lookalike path segment', 'https://localhost:7180/api/agentx/status'],
    ['another origin', 'https://example.com/api/agent/status'],
    ['another port on the same host', 'https://localhost:7056/api/agent/status'],
    ['a lookalike host', 'https://localhost:7180.evil.example/api/agent/status'],
    ['the Identity origin', 'https://localhost:7237/api/agent/status'],
    ['the app assets', 'http://localhost:4300/assets/config.json'],
    ['a relative asset path', '/assets/config.json'],
    ['the Customer prefix', 'https://localhost:7180/api/me/profile'],
  ])('rejects %s', (_label, url) => {
    expect(isProtectedApiRequest(url, base, '/api/agent')).toBe(false);
  });

  it('keeps a configured base path in front of the prefix', () => {
    expect(isProtectedApiRequest('https://host.example/gateway/api/agent/status', 'https://host.example/gateway/', '/api/agent')).toBe(true);
    expect(isProtectedApiRequest('https://host.example/api/agent/status', 'https://host.example/gateway', '/api/agent')).toBe(false);
  });

  it.each(['', '/', 'api/agent', '/api/agent/', '//api/agent'])('fails closed for the malformed prefix %j', (prefix) => {
    expect(isProtectedApiRequest('https://localhost:7180/api/agent/status', base, prefix)).toBe(false);
  });
});

describe('isProtectedApiRequest with the Owner prefix', () => {
  const base = 'https://localhost:7410';

  it.each(['https://localhost:7410/api/owner', 'https://localhost:7410/api/owner/restaurants/1/orders/active'])(
    'accepts %s',
    (url) => {
      expect(isProtectedApiRequest(url, base, '/api/owner')).toBe(true);
    },
  );

  it.each([
    'https://localhost:7410/api/ownerx',
    'https://localhost:7410/api/ownerx/restaurants',
    'https://localhost:7410/api/agent/status',
    'https://localhost:7225/api/owner/restaurants',
    'https://localhost:7410.evil.example/api/owner/restaurants',
    'http://localhost:7410/api/owner/restaurants',
  ])('rejects %s', (url) => {
    expect(isProtectedApiRequest(url, base, '/api/owner')).toBe(false);
  });
});

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  const auth = {
    getAccessToken: vi.fn<() => string | null>().mockReturnValue('test-access-token'),
    handleUnauthorized: vi.fn(),
    handleForbidden: vi.fn(),
  };
  const config: AppConfig = {
    identityAuthority: 'https://localhost:7237',
    apiBaseUrl: 'https://localhost:7056',
    clientId: 'customer-spa',
    scopes: 'openid customer.api',
  };
  const customerOptions: AuthAppOptions = {
    protectedPathPrefix: '/api/me',
    fallbackUrl: '/restaurants',
    signInUnavailableUrl: '/restaurants',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    auth.getAccessToken.mockReturnValue('test-access-token');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AUTH_RUNTIME_CONFIG, useValue: config },
        { provide: AUTH_APP_OPTIONS, useValue: customerOptions },
        { provide: AuthStore, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('attaches one token while preserving query, body, and unrelated headers', async () => {
    const body = { fullName: 'Test Customer' };
    const response = firstValueFrom(
      http.post('https://localhost:7056/api/me/profile?mode=create', body, {
        headers: { 'X-Custom': 'value' },
      }),
    );
    const request = httpTesting.expectOne(
      'https://localhost:7056/api/me/profile?mode=create',
    );
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-access-token');
    expect(request.request.headers.getAll('Authorization')).toHaveLength(1);
    expect(request.request.headers.get('X-Custom')).toBe('value');
    expect(request.request.body).toBe(body);
    request.flush({});
    await response;
  });

  it.each([
    'https://localhost:7237/',
    'http://localhost:4200/assets/config.json',
    'https://example.com/api/me/profile',
    'https://localhost:7056.evil.example/api/me/profile',
    'https://localhost:7056/api/catalog/restaurants',
  ])('never attaches a token to %s', async (url) => {
    const response = firstValueFrom(http.get(url));
    const request = httpTesting.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await response;
  });

  it('does not replace an existing Authorization header', async () => {
    const response = firstValueFrom(
      http.get('https://localhost:7056/api/me/profile', {
        headers: { Authorization: 'Bearer existing' },
      }),
    );
    const request = httpTesting.expectOne('https://localhost:7056/api/me/profile');
    expect(request.request.headers.get('Authorization')).toBe('Bearer existing');
    request.flush({});
    await response;
  });

  it('passes an eligible request unchanged when no token exists', async () => {
    auth.getAccessToken.mockReturnValue(null);
    const response = firstValueFrom(http.get('https://localhost:7056/api/me/profile'));
    const request = httpTesting.expectOne('https://localhost:7056/api/me/profile');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await response;
  });

  it('clears a 401 session without replaying the request', async () => {
    const response = firstValueFrom(http.post('https://localhost:7056/api/me/profile', {}));
    httpTesting
      .expectOne('https://localhost:7056/api/me/profile')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(response).rejects.toBeDefined();
    expect(auth.handleUnauthorized).toHaveBeenCalledOnce();
    httpTesting.expectNone('https://localhost:7056/api/me/profile');
  });

  it('represents 403 without clearing authentication', async () => {
    const response = firstValueFrom(http.get('https://localhost:7056/api/me/profile'));
    httpTesting
      .expectOne('https://localhost:7056/api/me/profile')
      .flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(response).rejects.toBeDefined();
    expect(auth.handleForbidden).toHaveBeenCalledOnce();
    expect(auth.handleUnauthorized).not.toHaveBeenCalled();
  });
});

describe('authInterceptor for an app with another protected prefix', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  const auth = {
    getAccessToken: vi.fn<() => string | null>().mockReturnValue('agent-access-token'),
    handleUnauthorized: vi.fn(),
    handleForbidden: vi.fn(),
  };
  const config: AppConfig = {
    identityAuthority: 'https://localhost:7237',
    apiBaseUrl: 'https://localhost:7180',
    clientId: 'agent-spa',
    scopes: 'openid delivery.api',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AUTH_RUNTIME_CONFIG, useValue: config },
        { provide: AUTH_APP_OPTIONS, useValue: { protectedPathPrefix: '/api/agent', fallbackUrl: '/' } },
        { provide: AuthStore, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('attaches the token for the configured origin and a path under the prefix', async () => {
    const url = 'https://localhost:7180/api/agent/deliveries/pending';
    const response = firstValueFrom(http.get(url));
    const request = httpTesting.expectOne(url);
    expect(request.request.headers.get('Authorization')).toBe('Bearer agent-access-token');
    request.flush({});
    await response;
  });

  it.each([
    'https://localhost:7180/api/agentx',
    'https://localhost:7180/api/me/profile',
    'https://localhost:7237/connect/token',
    'https://localhost:7180.evil.example/api/agent/status',
    '/assets/config.json',
  ])('never attaches the token to %s', async (url) => {
    const response = firstValueFrom(http.get(url));
    const request = httpTesting.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await response;
  });

  it('leaves a 401 outside the prefix to the caller', async () => {
    const url = 'https://localhost:7180/api/agentx';
    const response = firstValueFrom(http.get(url));
    httpTesting.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(response).rejects.toBeDefined();
    expect(auth.handleUnauthorized).not.toHaveBeenCalled();
  });
});
