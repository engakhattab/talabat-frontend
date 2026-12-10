import { EnvironmentProviders, FactoryProvider, inject, makeEnvironmentProviders } from '@angular/core';
import { UserManager } from 'oidc-client-ts';

import { AUTH_APP_OPTIONS, AuthAppOptions } from './auth-app-options';
import { OIDC_ADAPTER } from './oidc-adapter';
import { OidcClientAdapter } from './oidc-client.adapter';
import { provideAuthSessionRestore } from './provide-auth-session-restore';
import {
  AUTH_CONFIG_READY,
  AUTH_RUNTIME_CONFIG,
  AuthRuntimeConfig,
  createOidcRuntimeConfig,
} from './oidc-config';

export function provideAuth(
  configFactory: () => AuthRuntimeConfig,
  readinessFactory: () => Promise<void>,
  appOptions: AuthAppOptions,
): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: AUTH_APP_OPTIONS, useValue: appOptions },
    { provide: AUTH_RUNTIME_CONFIG, useFactory: configFactory } satisfies FactoryProvider,
    { provide: AUTH_CONFIG_READY, useFactory: readinessFactory } satisfies FactoryProvider,
    {
      provide: OIDC_ADAPTER,
      useFactory: () => {
        const config = inject(AUTH_RUNTIME_CONFIG);
        const runtime = createOidcRuntimeConfig(config, window.location.origin, window.sessionStorage);
        return new OidcClientAdapter(new UserManager(runtime.settings), appOptions.fallbackUrl);
      },
    },
    provideAuthSessionRestore(),
  ]);
}
