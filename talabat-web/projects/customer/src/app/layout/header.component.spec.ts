import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AddressesApiService, CustomerApiService } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';

import { HeaderComponent } from './header.component';
import { CartStore } from '../core/cart/cart.store';
import { ProfileStore } from '../core/profile/profile.store';

@Component({ template: '' })
class BlankPage {}

const WIDE_QUERY = '(min-width: 768px)';

function breakpoint(matches: boolean): BreakpointState {
  return { matches, breakpoints: { [WIDE_QUERY]: matches } };
}

describe('HeaderComponent', () => {
  let breakpointState: BehaviorSubject<BreakpointState>;
  let fixture: ComponentFixture<HeaderComponent>;
  let userSignal: ReturnType<typeof signal<{ subject: string; displayName: string | null; readonly roles: readonly string[] } | null>>;
  let isAuthenticatedSignal: ReturnType<typeof signal<boolean>>;
  let trayCount: ReturnType<typeof signal<number>>;

  beforeEach(async () => {
    trayCount = signal(0);
    userSignal = signal(null);
    isAuthenticatedSignal = signal(false);
    breakpointState = new BehaviorSubject(breakpoint(true));

    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([
          { path: 'restaurants', component: BlankPage },
          { path: 'profile', component: BlankPage },
          { path: 'orders', component: BlankPage },
        ]),
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (query: string | readonly string[]) => {
              expect(query).toEqual(WIDE_QUERY);
              return breakpointState.asObservable();
            },
          },
        },
        {
          provide: AuthStore,
          useValue: {
            user: userSignal.asReadonly(),
            isAuthenticated: isAuthenticatedSignal.asReadonly(),
            busy: signal(false).asReadonly(),
            initialized: signal(true).asReadonly(),
            signIn: vi.fn().mockResolvedValue(undefined),
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: CustomerApiService,
          useValue: {
            getProfile: vi.fn().mockReturnValue(of({ id: 1, fullName: 'Jane Doe', age: 30, phoneNumber: '+20 100 123 4567', addresses: [] })),
            updateProfile: vi.fn().mockReturnValue(of({ id: 1, fullName: 'Jane Roe', age: 30, phoneNumber: '+20 100 123 4567', addresses: [] })),
          },
        },
        {
          provide: AddressesApiService,
          useValue: {},
        },
        { provide: CartStore, useValue: { totalItemCount: trayCount.asReadonly() } },
        ProfileStore,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  });

  const signedIn = (): void => {
    userSignal.set({ subject: 'auth0|123', displayName: 'Jane Doe', roles: [] as string[] });
    isAuthenticatedSignal.set(true);
  };
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders brand and sign-in when anonymous', () => {
    expect(fixture.nativeElement.textContent).toContain('Otlob');
    expect(fixture.nativeElement.textContent).toContain('Sign in');
    expect(fixture.nativeElement.textContent).not.toContain('Sign out');
  });

  it('renders greeting and sign-out when authenticated', () => {
    userSignal.set({ subject: 'auth0|123', displayName: 'Jane Doe', roles: [] as string[] });
    isAuthenticatedSignal.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sign out');
  });

  it('links to Market, Orders and You in that order, for a guest and for a customer', () => {
    const links = (): (string | null)[][] =>
      Array.from(host().querySelectorAll('nav[aria-label="Main navigation"] a')).map((link) => [
        link.textContent.trim(),
        link.getAttribute('href'),
      ]);
    const expected = [
      ['Market', '/restaurants'],
      ['Orders', '/orders'],
      ['You', '/profile'],
    ];
    expect(links()).toEqual(expected);

    signedIn();
    fixture.detectChanges();
    expect(links()).toEqual(expected);
  });

  it('greeting reactively updates to the authenticated profile name', async () => {
    userSignal.set({ subject: 'auth0|123', displayName: 'IDP Display Name', roles: [] as string[] });
    isAuthenticatedSignal.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Jane Doe');
    expect(fixture.nativeElement.textContent).not.toContain('IDP Display Name');
  });

  it('greeting reactively updates when the profile signal changes', async () => {
    userSignal.set({ subject: 'auth0|123', displayName: null, roles: [] as string[] });
    isAuthenticatedSignal.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const profileStore = TestBed.inject(ProfileStore);
    await profileStore.updateProfile({ fullName: 'Jane Roe', age: 30, phoneNumber: '+20 100 123 4567' });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Jane Roe');
    expect(fixture.nativeElement.textContent).not.toContain('Jane Doe');
  });

  it('leaves the links to the tabs on a phone, and keeps the logo and the way in or out', () => {
    breakpointState.next(breakpoint(false));
    fixture.detectChanges();

    expect(host().querySelector('nav')).toBeNull();
    expect(host().textContent).toContain('Otlob');
    expect(host().textContent).toContain('Sign in');

    signedIn();
    fixture.detectChanges();
    expect(host().querySelector('nav')).toBeNull();
    expect(host().textContent).toContain('Sign out');
  });

  it('gives a customer the tray at every width, with the number of dishes on it, and a guest none', () => {
    const tray = (): HTMLAnchorElement | null => host().querySelector<HTMLAnchorElement>('a[href="/cart"]');
    for (const matches of [false, true]) {
      breakpointState.next(breakpoint(matches));
      isAuthenticatedSignal.set(false);
      fixture.detectChanges();
      expect(tray()).toBeNull();

      signedIn();
      trayCount.set(0);
      fixture.detectChanges();
      expect(tray()?.getAttribute('aria-label')).toBe('Your tray, empty');
      expect(tray()?.textContent).not.toMatch(/\d/);

      trayCount.set(1);
      fixture.detectChanges();
      expect(tray()?.getAttribute('aria-label')).toBe('Your tray, 1 dish');
      expect(tray()?.textContent?.trim()).toBe('1');
    }
  });
});
