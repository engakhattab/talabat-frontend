import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AddressesApiService, CustomerApiService } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';

import { HeaderComponent } from './header.component';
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

  beforeEach(async () => {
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
        ProfileStore,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  });

  it('renders brand and sign-in when anonymous', () => {
    expect(fixture.nativeElement.textContent).toContain('Talabat');
    expect(fixture.nativeElement.textContent).toContain('Sign in');
    expect(fixture.nativeElement.textContent).not.toContain('Sign out');
  });

  it('renders greeting and sign-out when authenticated', () => {
    userSignal.set({ subject: 'auth0|123', displayName: 'Jane Doe', roles: [] as string[] });
    isAuthenticatedSignal.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sign out');
  });

  it('links to Restaurants, Profile, and Orders when authenticated', () => {
    userSignal.set({ subject: 'auth0|123', displayName: 'Jane Doe', roles: [] as string[] });
    isAuthenticatedSignal.set(true);
    fixture.detectChanges();

    const links = Array.from(
      fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>,
    ).map((a) => a.getAttribute('href'));
    expect(links).toContain('/restaurants');
    expect(links).toContain('/profile');
    expect(links).toContain('/orders');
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
  describe('responsive navigation', () => {
    const signedIn = (): void => {
      userSignal.set({ subject: 'auth0|123', displayName: 'Jane Doe', roles: [] as string[] });
      isAuthenticatedSignal.set(true);
    };
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const menuButton = (): HTMLButtonElement | null =>
      host().querySelector<HTMLButtonElement>('button[aria-controls="tal-mobile-menu"]');
    const mobileMenu = (): HTMLElement | null => host().querySelector<HTMLElement>('#tal-mobile-menu');
    const hrefs = (root: ParentNode): (string | null)[] =>
      Array.from(root.querySelectorAll('a')).map((a) => a.getAttribute('href'));

    it('header shows a menu button below 768px and the full navigation at 768px and above', () => {
      signedIn();
      breakpointState.next(breakpoint(false));
      fixture.detectChanges();

      const button = menuButton();
      expect(button).not.toBeNull();
      expect(button?.getAttribute('aria-expanded')).toBe('false');
      expect(button?.textContent).toContain('Menu');
      expect(mobileMenu()).toBeNull();
      expect(hrefs(host())).not.toContain('/orders');
      expect(host().textContent).not.toContain('Sign out');

      breakpointState.next(breakpoint(true));
      fixture.detectChanges();

      expect(menuButton()).toBeNull();
      const nav = host().querySelector('nav[aria-label="Main navigation"]');
      expect(nav).not.toBeNull();
      expect(hrefs(nav as Element)).toEqual(['/restaurants', '/profile', '/orders']);
      expect(host().textContent).toContain('Sign out');
    });

    it('mobile menu opens, traps focus, and closes on Escape and on navigation', async () => {
      signedIn();
      breakpointState.next(breakpoint(false));
      fixture.detectChanges();

      // Opens: the panel holds every navigation entry and the session action.
      menuButton()?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const panel = mobileMenu();
      expect(panel).not.toBeNull();
      expect(menuButton()?.getAttribute('aria-expanded')).toBe('true');
      expect(hrefs(panel as HTMLElement)).toEqual(['/restaurants', '/profile', '/orders']);
      expect(panel?.textContent).toContain('Sign out');

      // Traps focus: focus moves into the panel, which CDK wraps in focus-trap anchors.
      expect(panel?.contains(document.activeElement)).toBe(true);
      expect(panel?.previousElementSibling?.classList.contains('cdk-focus-trap-anchor')).toBe(true);
      expect(panel?.nextElementSibling?.classList.contains('cdk-focus-trap-anchor')).toBe(true);

      // Closes on Escape and returns focus to the menu button.
      panel?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(mobileMenu()).toBeNull();
      expect(menuButton()?.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(menuButton());

      // Closes on navigation.
      menuButton()?.click();
      fixture.detectChanges();
      expect(mobileMenu()).not.toBeNull();
      await TestBed.inject(Router).navigateByUrl('/orders');
      fixture.detectChanges();
      expect(mobileMenu()).toBeNull();
    });
  });
});
