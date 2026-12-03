import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';

/** Restores the Identity session when the app starts (D12). Not implemented yet (T4 red). */
export function provideAuthSessionRestore(): EnvironmentProviders {
  return makeEnvironmentProviders([]);
}
