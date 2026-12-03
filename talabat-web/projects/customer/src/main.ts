import { bootstrapApplication } from '@angular/platform-browser';
import { completeSilentSignInInFrame } from '@talabat/core-auth';

import { renderBootstrapFailure } from './bootstrap-failure';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Inside the hidden silent sign-in iframe (D12) only hand the result back to the parent; never bootstrap there.
if (!completeSilentSignInInFrame()) {
  bootstrapApplication(App, appConfig).catch(() => {
    renderBootstrapFailure();
  });
}
