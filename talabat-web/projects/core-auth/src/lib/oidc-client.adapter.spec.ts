import { InMemoryWebStorage, UserManager } from 'oidc-client-ts';

import { createOidcRuntimeConfig } from './oidc-config';
import { OidcClientAdapter } from './oidc-client.adapter';

describe('OidcClientAdapter', () => {
  let manager: UserManager;
  let adapter: OidcClientAdapter;
  const originalPath = window.location.pathname;

  beforeEach(() => {
    const runtime = createOidcRuntimeConfig(
      {
        identityAuthority: 'https://identity.example',
        apiBaseUrl: 'https://api.example',
        clientId: 'test-spa',
        scopes: 'openid profile',
      },
      window.location.origin,
      new InMemoryWebStorage(),
    );
    manager = new UserManager(runtime.settings);
    vi.spyOn(manager, 'signinSilent').mockResolvedValue(null);
    adapter = new OidcClientAdapter(manager, '/restaurants');
  });

  afterEach(() => {
    window.history.replaceState(null, '', originalPath);
    vi.restoreAllMocks();
  });

  it('does not start a silent sign-in while the app is on the sign-in callback path (#54)', async () => {
    window.history.replaceState(null, '', '/signin-callback?code=one&state=two');

    await expect(adapter.initialize()).resolves.toBeNull();
    expect(manager.signinSilent).not.toHaveBeenCalled();
  });

  it('restores silently on any other path when no session is in memory', async () => {
    window.history.replaceState(null, '', '/orders');

    await expect(adapter.initialize()).resolves.toBeNull();
    expect(manager.signinSilent).toHaveBeenCalledOnce();
  });
});
