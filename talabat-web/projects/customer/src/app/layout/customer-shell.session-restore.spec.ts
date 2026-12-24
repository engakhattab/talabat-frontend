import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import {
  AUTH_APP_OPTIONS,
  AUTH_CONFIG_READY,
  OIDC_ADAPTER,
  OidcAdapter,
  OidcLifecycleHandlers,
  OidcSession,
  provideAuthSessionRestore,
} from '@talabat/core-auth';
import { CUSTOMER_AUTH_OPTIONS } from '../core/auth/customer-auth-options';
import { CartStore } from '../core/cart/cart.store';
import { ProfileStore } from '../core/profile/profile.store';

import { CustomerShellComponent } from './customer-shell.component';

@Component({ template: '' })
class BlankPage {}

const SESSION: OidcSession = {
  accessToken: 'restored-token',
  expired: false,
  returnUrl: '/restaurants',
  user: { subject: 'customer-1', displayName: 'Mona Customer', roles: ['Customer'] },
};

class FakeOidcAdapter implements OidcAdapter {
  initialize = vi.fn<() => Promise<OidcSession | null>>().mockResolvedValue(null);
  startSignIn = vi.fn<(returnUrl: string) => Promise<void>>().mockResolvedValue(undefined);
  completeSignInCallback = vi.fn<(url: string) => Promise<OidcSession>>().mockResolvedValue(SESSION);
  renew = vi.fn<() => Promise<OidcSession | null>>().mockResolvedValue(null);
  startSignOut = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  completeSignOutCallback = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined);
  clearSession = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  setLifecycleHandlers(_handlers: OidcLifecycleHandlers): void {
    // lifecycle events are not exercised here
  }
}

/** D12: a refresh or deep link on a public page restores the Identity session at app start, not only in authGuard. */
describe('CustomerShellComponent session restore (D12)', () => {
  let adapter: FakeOidcAdapter;

  async function openPublicRoute(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [CustomerShellComponent],
      providers: [
        provideRouter([{ path: 'restaurants', component: BlankPage }]),
        { provide: OIDC_ADAPTER, useValue: adapter },
        { provide: AUTH_CONFIG_READY, useValue: Promise.resolve() },
        { provide: AUTH_APP_OPTIONS, useValue: CUSTOMER_AUTH_OPTIONS },
        provideAuthSessionRestore(),
        // Wide layout, so the session area is in the header row with the customer's name.
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } },
        { provide: CartStore, useValue: { totalItemCount: signal(0).asReadonly(), status: signal('idle').asReadonly(), isEmpty: signal(true).asReadonly() } },
        { provide: ProfileStore, useValue: { profile: signal(null).asReadonly() } },
      ],
    });
    const fixture = TestBed.createComponent(CustomerShellComponent);
    await TestBed.inject(Router).navigateByUrl('/restaurants');
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function buttons(page: HTMLElement): string[] {
    return Array.from(page.querySelectorAll('button')).map((button) => button.textContent.trim());
  }

  beforeEach(() => {
    adapter = new FakeOidcAdapter();
  });

  it('public route after refresh shows the signed-in header when an Identity session exists', async () => {
    adapter.initialize.mockResolvedValue(SESSION);
    const page = await openPublicRoute();

    expect(page.querySelector('header a[href="/cart"]')).not.toBeNull();
    expect(page.querySelector('header a[href="/profile"]')).not.toBeNull();
    expect(buttons(page)).not.toContain('Sign in');
  });

  it('public route stays a guest without error when no Identity session exists', async () => {
    adapter.initialize.mockResolvedValue(null);
    const page = await openPublicRoute();

    expect(buttons(page)).toContain('Sign in');
    expect(buttons(page)).not.toContain('Sign out');
    expect(page.querySelector('[role="alert"]')).toBeNull();
    expect(adapter.initialize).toHaveBeenCalledTimes(1);
  });

  it('session restore never redirects to Identity from a public route', async () => {
    adapter.initialize.mockResolvedValue(null);
    await openPublicRoute();

    expect(adapter.initialize).toHaveBeenCalledTimes(1);
    expect(adapter.startSignIn).not.toHaveBeenCalled();
  });
});
