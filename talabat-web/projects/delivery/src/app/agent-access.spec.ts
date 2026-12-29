import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AgentStatusApiService, ApplicantProfileApiService, DeliveriesApiService } from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthError, AuthStore, AuthUser } from '@talabat/core-auth';
import { NEVER, of } from 'rxjs';

import { routes } from './app.routes';
import { DELIVERY_AUTH_OPTIONS } from './core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from './core/config/delivery-poll-intervals';

/**
 * Agent sign-in and the access guard through the real Delivery routes (design seam 1, D18; test catalogue T4 #23,
 * #24, #25, #31). The auth store and the generated client are doubles; routes, guards and pages are real.
 */
describe('Delivery agent access', () => {
  const agent: AuthUser = { subject: 'agent-1', displayName: 'Test Agent', roles: ['DeliveryAgent'] };
  const applicant: AuthUser = { subject: 'applicant-1', displayName: 'Applicant', roles: [] };

  function createAuthStore(user: AuthUser | null) {
    const userState = signal<AuthUser | null>(user);
    const errorState = signal<AuthError | null>(null);
    return {
      userState,
      errorState,
      initialized: signal(true).asReadonly(),
      busy: signal(false).asReadonly(),
      user: userState.asReadonly(),
      error: errorState.asReadonly(),
      isAuthenticated: () => userState() !== null,
      initialize: vi.fn().mockResolvedValue(undefined),
      // As the real store does: a new attempt forgets the old error first.
      signIn: vi.fn(async (_returnUrl: string) => errorState.set(null)),
      signOut: vi.fn().mockResolvedValue(undefined),
      completeSignInCallback: vi.fn<(url: string) => Promise<string>>(),
      completeSignOutCallback: vi.fn().mockResolvedValue(undefined),
    };
  }

  let auth: ReturnType<typeof createAuthStore>;
  let router: Router;
  let harness: RouterTestingHarness;

  async function setUp(user: AuthUser | null): Promise<void> {
    auth = createAuthStore(user);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthStore, useValue: auth },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: ApplicantProfileApiService, useValue: { getDeliveryApplicantApplication: () => NEVER } },
        // The queue and the root redirect read the server (T5): an Available agent with an empty queue.
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        {
          provide: AgentStatusApiService,
          useValue: { getCurrentDeliveryAgentStatus: () => of({ status: 'Available' }), goOnline: vi.fn(), goOffline: vi.fn() },
        },
        { provide: DeliveriesApiService, useValue: { getPendingDeliveries: () => of([]), getActiveDelivery: () => NEVER, getDeliveryHistory: () => of([]), assignDelivery: vi.fn() } },
      ],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(root().querySelectorAll('button')).find((element) => element.textContent?.trim() === label);
  }

  it('sends an anonymous visitor to sign in with the requested screen as the return URL', async () => {
    await setUp(null);

    await harness.navigateByUrl('/history?page=2');

    expect(auth.signIn).toHaveBeenCalledExactlyOnceWith('/history?page=2');
    expect(root().querySelector('nav[aria-label="Main navigation"]')).toBeNull();
    expect(root().querySelector('main h1')).toBeNull();
  });

  it('lets a signed-in Delivery Agent reach the queue', async () => {
    await setUp(agent);

    await harness.navigateByUrl('/queue');

    expect(router.url).toBe('/queue');
    expect(root().querySelector('main h1')?.textContent?.trim()).toBe('Work');
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it.each(['/queue', '/active', '/history', '/'])(
    'sends a signed-in person without the agent role from %s to their application',
    async (url) => {
      await setUp(applicant);

      await harness.navigateByUrl(url);

      expect(router.url).toBe('/application');
      expect(root().querySelector('nav[aria-label="Main navigation"]')).toBeNull();
      expect(auth.signIn).not.toHaveBeenCalled();
    },
  );

  it('lets an agent sign out from the shell', async () => {
    await setUp(agent);
    await harness.navigateByUrl('/queue');

    button('Sign out')?.click();

    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('lets a person sign out from /application whatever state the page is in (user story 3)', async () => {
    await setUp(applicant);
    await harness.navigateByUrl('/application');

    // The application read never answers here, so the page is still loading: Sign out lives in the shell's bar.
    const signOut = Array.from(root().querySelectorAll('header button')).find(
      (element) => element.textContent?.trim() === 'Sign out',
    );
    expect(signOut).toBeDefined();
    (signOut as HTMLButtonElement | undefined)?.click();
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('offers no Sign out on the sign-in callback, which has no session to end yet', async () => {
    await setUp(null);
    auth.completeSignInCallback.mockReturnValue(new Promise<string>(() => undefined));

    await harness.navigateByUrl('/signin-callback?code=abc&state=xyz');

    expect(root().querySelector('header button')).toBeNull();
  });

  it('completes the sign-in callback without a guard and returns to the requested screen', async () => {
    await setUp(null);
    auth.completeSignInCallback.mockImplementation(async () => {
      auth.userState.set(agent);
      return '/history';
    });

    await harness.navigateByUrl('/signin-callback?code=abc&state=xyz');
    await harness.fixture.whenStable();

    expect(auth.completeSignInCallback).toHaveBeenCalledOnce();
    expect(router.url).toBe('/history');
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it('stays on a failed sign-in callback until the agent chooses to try again (no loop)', async () => {
    await setUp(null);
    auth.completeSignInCallback.mockImplementation(async () => {
      auth.errorState.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });
      throw new Error('Sign-in callback failed');
    });

    await harness.navigateByUrl('/signin-callback?code=abc&state=xyz');
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(router.url.startsWith('/signin-callback')).toBe(true);
    expect(auth.signIn).not.toHaveBeenCalled();

    button('Try sign-in again')?.click();

    expect(auth.signIn).toHaveBeenCalledExactlyOnceWith('/queue');
    await harness.fixture.whenStable();
    expect(button('Try sign-in again')).toBeDefined();
  });

  it('completes sign-out and waits for the agent to sign in again', async () => {
    await setUp(null);

    await harness.navigateByUrl('/signout-callback');
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(auth.completeSignOutCallback).toHaveBeenCalledOnce();
    expect(root().textContent).toContain('You are signed out');
    expect(auth.signIn).not.toHaveBeenCalled();

    button('Sign in')?.click();

    expect(auth.signIn).toHaveBeenCalledExactlyOnceWith('/queue');
  });
});
