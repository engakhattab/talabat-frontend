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
import { DELIVERY_AUTH_OPTIONS } from './core/auth/delivery-auth-options';
import { deliveryErrorInterceptor } from './core/errors/delivery-error.interceptor';
import { provideDeliveryConfig } from './core/config/provide-delivery-config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideDeliveryConfig(),
    provideAuth(
      () => inject(APP_CONFIG),
      () => inject(APP_CONFIG_READY),
      DELIVERY_AUTH_OPTIONS,
    ),
    provideHttpClient(
      withInterceptors([
        correlationIdInterceptor,
        authInterceptor,
        deliveryErrorInterceptor,
        problemDetailsInterceptor,
      ]),
    ),
  ],
};
