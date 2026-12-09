import { withComponentInputBinding, withInMemoryScrolling } from '@angular/router';

/**
 * Router features of the Customer app, shared by `app.config.ts` and its tests.
 * `scrollPositionRestoration: 'top'` makes every new page (checkout included) open at the top (spec D10).
 */
export const customerRouterFeatures = [
  withComponentInputBinding(),
  withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
] as const;
