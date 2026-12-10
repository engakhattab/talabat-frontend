import { bootstrapApplication } from '@angular/platform-browser';

import { App } from './app/app';
import { appConfig } from './app/app.config';
import { renderBootstrapFailure } from './bootstrap-failure';

/**
 * Starts the Delivery app. The runtime config is loaded by an app initializer, so a missing or malformed
 * `config.json` rejects the bootstrap; the user then sees the failure view, never a blank screen or the error text.
 */
export async function bootstrapDelivery(): Promise<void> {
  try {
    await bootstrapApplication(App, appConfig);
  } catch {
    renderBootstrapFailure();
  }
}
