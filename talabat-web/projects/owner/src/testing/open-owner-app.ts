import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { OwnedRestaurantResponse, RestaurantsApiService } from '@talabat/api-owner';
import { AUTH_APP_OPTIONS, AuthError, AuthStore, AuthUser } from '@talabat/core-auth';
import { Observable } from 'rxjs';

import { routes } from '../app/app.routes';
import { OWNER_AUTH_OPTIONS } from '../app/core/auth/owner-auth-options';

/** Two kitchens of one owner, as board 34 draws them. */
export const CAIRO_GRILL: OwnedRestaurantResponse = {
  id: 1,
  name: 'Cairo Grill',
  isListed: true,
  isPaused: false,
  isOpen: true,
  openingHours: { opensAt: '12:00:00', closesAt: '01:00:00' },
};
export const DOKKI: OwnedRestaurantResponse = { ...CAIRO_GRILL, id: 2, name: 'Cairo Grill, Dokki', isPaused: true, isOpen: false };

export const OWNER: AuthUser = { subject: 'owner-1', displayName: 'owner-1', roles: ['RestaurantOwner'] };

/**
 * Seam 1 of specs/009: the real routes, guards, stores and pages. Only the auth store and the generated client are
 * doubles. `user` is null for a signed-out person.
 */
export async function openOwnerApp(setup: {
  readonly user?: AuthUser | null;
  readonly restaurants: () => Observable<OwnedRestaurantResponse[]>;
}) {
  const user = signal<AuthUser | null>(setup.user === undefined ? OWNER : setup.user);
  const error = signal<AuthError | null>(null);
  const auth = {
    initialized: signal(true).asReadonly(),
    busy: signal(false).asReadonly(),
    user: user.asReadonly(),
    error: error.asReadonly(),
    isAuthenticated: () => user() !== null,
    initialize: vi.fn().mockResolvedValue(undefined),
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    completeSignInCallback: vi.fn<(url: string) => Promise<string>>(),
    completeSignOutCallback: vi.fn().mockResolvedValue(undefined),
  };
  const getMyRestaurants = vi.fn(setup.restaurants);
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      { provide: AuthStore, useValue: auth },
      { provide: AUTH_APP_OPTIONS, useValue: OWNER_AUTH_OPTIONS },
      { provide: RestaurantsApiService, useValue: { getMyRestaurants } },
    ],
  });
  const router = TestBed.inject(Router);
  const harness = await RouterTestingHarness.create();
  const root = harness.fixture.nativeElement as HTMLElement;

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
  }

  /** A button by its words or its name, on the page or in an open window. */
  function findButton(name: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll('button')).find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent.trim()).startsWith(name),
    );
  }

  return {
    auth,
    user,
    error,
    getMyRestaurants,
    router,
    root,
    settle,
    findButton,
    heading: () => root.querySelector('h1')?.textContent.trim(),
    dialog: () => document.querySelector<HTMLElement>('[role="dialog"]'),
    navigation: () => root.querySelector('nav[aria-label="Main navigation"]'),
    async goTo(url: string): Promise<void> {
      await harness.navigateByUrl(url);
      await settle();
    },
    async press(name: string): Promise<void> {
      const button = findButton(name);
      if (!button) throw new Error(`there is no button "${name}"`);
      button.click();
      await settle();
    },
  };
}
