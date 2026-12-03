import {
  EnvironmentInjector,
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';

import { AuthStore } from './auth.store';
import { AUTH_CONFIG_READY } from './oidc-config';

/**
 * Restores the Identity session when the app starts, on every route (D12), not only behind `authGuard`.
 *
 * The restore is started but not awaited: the app renders at once as a guest and the header switches to
 * signed in when the silent sign-in answers. `authGuard` awaits the same memoised `AuthStore.initialize()`
 * promise, so a protected route never redirects to Identity before the restore has finished.
 */
export function provideAuthSessionRestore(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAppInitializer(async () => {
      const configReady = inject(AUTH_CONFIG_READY);
      const injector = inject(EnvironmentInjector);
      await configReady;
      void injector.get(AuthStore).initialize();
    }),
  ]);
}
