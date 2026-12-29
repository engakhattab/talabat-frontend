import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_APP_OPTIONS, AuthError, AuthStore, OIDC_ADAPTER } from '@talabat/core-auth';

import { App } from '../../app';
import { CUSTOMER_AUTH_OPTIONS } from '../../core/auth/customer-auth-options';
import { SigninCallbackPage } from './signin-callback.page';

describe('SigninCallbackPage', () => {
  let fixture: ComponentFixture<SigninCallbackPage>;
  const error = signal<AuthError | null>(null);
  const auth = {
    error: error.asReadonly(),
    completeSignInCallback: vi.fn<(url: string) => Promise<string>>(),
    signIn: vi.fn<(returnUrl: string) => Promise<void>>(),
  };

  beforeEach(async () => {
    error.set(null);
    vi.clearAllMocks();
    // As the real store does: a new attempt forgets the old error first.
    auth.signIn.mockImplementation(async () => error.set(null));
    auth.completeSignInCallback.mockReturnValue(new Promise(() => undefined));
    await TestBed.configureTestingModule({
      imports: [SigninCallbackPage],
      providers: [provideRouter([]), { provide: AuthStore, useValue: auth }],
    }).compileComponents();
  });

  it('renders an accessible loading state and starts callback processing once', () => {
    fixture = TestBed.createComponent(SigninCallbackPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Completing sign-in');
    expect(auth.completeSignInCallback).toHaveBeenCalledOnce();
    fixture.detectChanges();
    expect(auth.completeSignInCallback).toHaveBeenCalledOnce();
  });

  it('navigates to the validated destination after successful completion', async () => {
    auth.completeSignInCallback.mockResolvedValue('/restaurants/12');
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(SigninCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/restaurants/12', { replaceUrl: true });
  });

  it('renders a safe retry action without raw protocol details', async () => {
    auth.completeSignInCallback.mockRejectedValue(new Error('raw code and token detail'));
    error.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });
    fixture = TestBed.createComponent(SigninCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sign-in was not completed');
    expect(fixture.nativeElement.textContent).not.toContain('raw code');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(auth.signIn).toHaveBeenCalledWith('/restaurants');
  });

  it('tries again for the kitchen whose dish the guest chose', async () => {
    sessionStorage.setItem('talabat.rememberedDish', JSON.stringify({ restaurantId: 7, productId: 101, quantity: 1 }));
    auth.completeSignInCallback.mockRejectedValue(new Error('expired'));
    error.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });
    fixture = TestBed.createComponent(SigninCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    sessionStorage.clear();
    expect(auth.signIn).toHaveBeenCalledWith('/restaurants/7');
  });

  it('never interpolates hostile error, error_description, or state query values', async () => {
    auth.completeSignInCallback.mockRejectedValue(
      new Error('error=access_denied&error_description=You are banned&state=attacker-state'),
    );
    error.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });

    fixture = TestBed.createComponent(SigninCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Sign-in was not completed');
    expect(text).not.toContain('access_denied');
    expect(text).not.toContain('You are banned');
    expect(text).not.toContain('attacker-state');
  });

  it('shows only safe copy when the callback state is invalid or absent', async () => {
    auth.completeSignInCallback.mockRejectedValue(new Error('state mismatch — unexpected'));
    error.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });
    fixture = TestBed.createComponent(SigninCallbackPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sign-in was not completed');
    expect(fixture.nativeElement.textContent).not.toContain('state mismatch');
  });
});

/** The page inside the app, with the real `AuthStore`: only Identity is a double. */
describe('A second sign-in after one that was not completed', () => {
  const startSignIn = vi.fn<(returnUrl: string) => Promise<void>>();
  let fixture: ComponentFixture<App>;

  beforeEach(async () => {
    startSignIn.mockReset();
    sessionStorage.setItem('talabat.rememberedDish', JSON.stringify({ restaurantId: 7, productId: 101, quantity: 1 }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'signin-callback', component: SigninCallbackPage }]),
        { provide: AUTH_APP_OPTIONS, useValue: CUSTOMER_AUTH_OPTIONS },
        {
          provide: OIDC_ADAPTER,
          useValue: {
            setLifecycleHandlers: vi.fn(),
            completeSignInCallback: vi.fn().mockRejectedValue(new Error('state mismatch')),
            clearSession: vi.fn().mockResolvedValue(undefined),
            startSignIn,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/signin-callback');
    await settle();
  });

  afterEach(() => sessionStorage.clear());

  /** The answers of Identity go through several promises, which no pending task announces. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  const text = (): string => fixture.nativeElement.textContent as string;

  async function pressTryAgain(): Promise<void> {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement | null;
    if (!button) throw new Error(`no button on: ${text()}`);
    button.click();
    await settle();
  }

  it('says that it could not start, and keeps the button and the way back to the dish', async () => {
    startSignIn.mockRejectedValue(new TypeError('Failed to fetch'));

    await pressTryAgain();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Sign-in could not be started.');
    expect(text()).not.toContain('Completing sign-in');

    await pressTryAgain();
    expect(startSignIn.mock.calls).toEqual([['/restaurants/7'], ['/restaurants/7']]);
  });

  it('keeps the button when Back brings the page out of the back/forward cache', async () => {
    startSignIn.mockReturnValue(new Promise(() => undefined));
    await pressTryAgain();

    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await settle();

    expect(text()).toContain('Sign-in was not completed');
    await pressTryAgain();
    expect(startSignIn).toHaveBeenCalledTimes(2);
  });
});
