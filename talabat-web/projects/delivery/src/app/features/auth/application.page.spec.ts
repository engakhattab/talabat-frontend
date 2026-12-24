import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ApplicantProfileApiService, DeliveryApplicantApplicationResponse } from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore, AuthUser } from '@talabat/core-auth';
import { NEVER, Observable, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

/**
 * The Delivery Agent Application states on `/application` through the real routes (design D23, seam 1; test
 * catalogue T4 #26–#30). The generated client returns what the Delivery API would, already mapped to the
 * Delivery app's typed error; the auth store is a double.
 */
describe('Delivery Agent Application page', () => {
  const applicant: AuthUser = { subject: 'applicant-1', displayName: 'Applicant', roles: [] };

  let auth: {
    initialized: ReturnType<typeof signal<boolean>>;
    user: ReturnType<typeof signal<AuthUser | null>>;
    error: ReturnType<typeof signal<null>>;
    busy: ReturnType<typeof signal<boolean>>;
    isAuthenticated: () => boolean;
    initialize: ReturnType<typeof vi.fn>;
    signIn: ReturnType<typeof vi.fn>;
    signOut: ReturnType<typeof vi.fn>;
  };
  let getApplication: ReturnType<typeof vi.fn<() => Observable<DeliveryApplicantApplicationResponse>>>;
  let router: Router;
  let harness: RouterTestingHarness;

  function failure(code: DeliveryErrorCode, status: number, isNetworkError = false): DeliveryError {
    return { status, code, title: 'Refused', isNetworkError };
  }

  async function open(
    response: () => Observable<DeliveryApplicantApplicationResponse>,
    { settles = true } = {},
  ): Promise<void> {
    auth = {
      initialized: signal(true),
      user: signal<AuthUser | null>(applicant),
      error: signal(null),
      busy: signal(false),
      isAuthenticated: () => true,
      initialize: vi.fn().mockResolvedValue(undefined),
      signIn: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
    };
    getApplication = vi.fn(response);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthStore, useValue: auth },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: ApplicantProfileApiService, useValue: { getDeliveryApplicantApplication: getApplication } },
      ],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/application');
    if (settles) await harness.fixture.whenStable();
    else harness.fixture.detectChanges();
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function heading(): string {
    return root().querySelector('main h1, main h2')?.textContent?.trim() ?? '';
  }

  function buttonLabels(): string[] {
    return Array.from(root().querySelectorAll('main button')).map((element) => element.textContent?.trim() ?? '');
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(root().querySelectorAll<HTMLButtonElement>('main button')).find(
      (element) => element.textContent?.trim() === label,
    );
  }

  it('shows a loading state while the application is read', async () => {
    await open(() => NEVER, { settles: false });

    expect(router.url).toBe('/application');
    expect(root().querySelector('main [role="status"]')?.textContent).toContain('Checking your application');
  });

  it('shows a pending application as under review, without promising a time', async () => {
    await open(() => of({ applicationStatus: 'PendingApproval' }));

    expect(heading()).toMatch(/we’re reading your application/i);
    const copy = root().querySelector('main')?.textContent ?? '';
    expect(copy).not.toMatch(/\d|\bday|\bhour|\bweek|\bminute|\bsoon\b|\bwithin\b|\bshortly\b/i);
  });

  it('tells a rejected applicant plainly and lets them sign out', async () => {
    await open(() => of({ applicationStatus: 'Rejected' }));

    expect(heading()).toMatch(/not approved/i);
    expect(buttonLabels()).toEqual(['Sign out']);

    button('Sign out')?.click();

    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('gives an approved applicant whose token lacks the role one Continue that signs in again', async () => {
    await open(() => of({ applicationStatus: 'Approved' }));

    expect(heading()).toBe('You’re in!');

    button('Continue')?.click();

    expect(auth.signIn).toHaveBeenCalledExactlyOnceWith('/queue');
  });

  it('tells a person without an application how to apply, with Sign out only', async () => {
    await open(() => throwError(() => failure(DeliveryErrorCode.DeliveryAgentApplicationNotFound, 404)));

    expect(heading()).toMatch(/this isn’t an agent account/i);
    const copy = root().querySelector('main')?.textContent ?? '';
    expect(copy).toMatch(/to apply, sign out and choose “Create an account” with another email/i);
    expect(buttonLabels()).toEqual(['Sign out']);
    expect(root().querySelectorAll('main a')).toHaveLength(0);
  });

  it.each([
    ['an unknown error', failure(DeliveryErrorCode.Unknown, 500)],
    ['a network failure', failure(DeliveryErrorCode.Unknown, 0, true)],
  ])('shows a retryable error after %s and reloads on Try again', async (_case, error) => {
    let calls = 0;
    await open(() => {
      calls += 1;
      return calls === 1 ? throwError(() => error) : of({ applicationStatus: 'PendingApproval' as const });
    });

    expect(root().querySelector('main [role="alert"]')).not.toBeNull();

    button('Try again')?.click();
    await harness.fixture.whenStable();

    expect(getApplication).toHaveBeenCalledTimes(2);
    expect(heading()).toMatch(/we’re reading your application/i);
  });
});
