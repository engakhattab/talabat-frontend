import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { authInterceptor, provideAuth } from '@talabat/core-auth';
import { APP_CONFIG, APP_CONFIG_READY } from '@talabat/core-config';
import { correlationIdInterceptor, problemDetailsInterceptor } from '@talabat/core-http';

import { routes } from './app.routes';
import { CUSTOMER_AUTH_OPTIONS } from './core/auth/customer-auth-options';
import { customerErrorInterceptor } from './core/errors/customer-error.interceptor';
import { provideCustomerConfig } from './core/config/provide-customer-config';
import { customerRouterFeatures } from './core/router/customer-router-features';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, ...customerRouterFeatures),
    provideCustomerConfig(),
    provideAuth(
      () => inject(APP_CONFIG),
      () => inject(APP_CONFIG_READY),
      CUSTOMER_AUTH_OPTIONS,
    ),
    provideHttpClient(
      withInterceptors([
        correlationIdInterceptor,
        authInterceptor,
        customerErrorInterceptor,
        problemDetailsInterceptor,
      ]),
    ),
  ],
};
