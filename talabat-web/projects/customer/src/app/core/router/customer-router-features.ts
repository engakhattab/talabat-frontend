import { withComponentInputBinding } from '@angular/router';

/** Router features of the Customer app, shared by `app.config.ts` and its tests. */
export const customerRouterFeatures = [withComponentInputBinding()] as const;
