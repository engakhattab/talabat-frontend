import { TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';

import { CAIRO_GRILL, DOKKI, OWNER, openOwnerApp } from '../testing/open-owner-app';
import { OwnerError } from './core/errors/owner-error';

/** Signing in, the access guard and choosing a kitchen (specs/009 D8, D9; boards 34 and 45; test catalogue 9, 10, 11 and 13). */
describe('Owner sign-in and kitchen', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  const NO_KITCHEN = 'No kitchen on this account';
  const WHICH_KITCHEN = 'Which kitchen is this device for?';
  const NO_RING = 'New orders don’t ring here until you’re back in';
  const failure = (code: OwnerError['code']): OwnerError => ({ status: 0, code, title: 'Raw title', isNetworkError: false });

  describe('access', () => {
    it('starts the sign-in for a signed-out person, with the page they asked for', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });

      await app.goTo('/hours');

      expect(app.auth.signIn).toHaveBeenCalledExactlyOnceWith('/hours');
      expect(app.getMyRestaurants).not.toHaveBeenCalled();
      expect(app.heading()).toBeUndefined();
    });

    it.each(['/', '/orders', '/menu', '/no-kitchen'])('tells a person without the owner role from %s', async (url) => {
      const app = await openOwnerApp({ user: { ...OWNER, roles: ['DeliveryAgent'] }, restaurants: () => of([CAIRO_GRILL]) });

      await app.goTo(url);

      expect(app.router.url).toBe('/no-kitchen');
      expect(app.heading()).toBe(NO_KITCHEN);
      expect(app.navigation()).toBeNull();
      expect(app.getMyRestaurants).not.toHaveBeenCalled();

      await app.press('Sign out');
      expect(app.auth.signOut).toHaveBeenCalledOnce();
    });

    it('tells an owner whose list is empty the same', async () => {
      const app = await openOwnerApp({ restaurants: () => of([]) });

      await app.goTo('/orders');

      expect(app.router.url).toBe('/no-kitchen');
      expect(app.heading()).toBe(NO_KITCHEN);

      // Back in the app, the answer is known, so there is no way round it and no second request.
      await app.goTo('/menu');
      expect(app.router.url).toBe('/no-kitchen');
      expect(app.getMyRestaurants).toHaveBeenCalledOnce();
    });

    it('does not leave an owner on the no-kitchen page after a reload, because they may have one now', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });

      await app.goTo('/no-kitchen');

      expect(app.router.url).toBe('/orders');
      expect(app.root.textContent).toContain('Cairo Grill');
    });
  });

  describe('choosing', () => {
    it('opens the only kitchen at once', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });

      await app.goTo('/');

      expect(app.router.url).toBe('/orders');
      expect(app.root.querySelector('header')?.textContent).toContain('Cairo Grill');
      expect(app.root.querySelector('header')?.textContent).toContain('Open till 1:00 AM');
      expect(app.navigation()).not.toBeNull();
    });

    it('asks first when there are several, then stays at the address', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]) });

      await app.goTo('/menu');
      expect(app.heading()).toBe(WHICH_KITCHEN);
      expect(app.navigation()).toBeNull();
      expect(app.findButton('Cairo Grill, Dokki')?.textContent).toContain('Paused');
      expect(app.findButton('Sign out')).toBeDefined();

      await app.press('Cairo Grill, Dokki');

      expect(app.router.url).toBe('/menu');
      expect(app.heading()).toBe('Menu');
      expect(app.root.querySelector('header')?.textContent).toContain('Cairo Grill, Dokki');
      expect(document.activeElement).toBe(app.root.querySelector('main'));
    });

    it('remembers the choice after a reload, and stores nothing else on the device', async () => {
      const before = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]) });
      await before.goTo('/orders');
      await before.press('Cairo Grill, Dokki');
      TestBed.resetTestingModule();

      const after = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]) });
      await after.goTo('/orders');

      expect(after.root.querySelector('header')?.textContent).toContain('Cairo Grill, Dokki');
      expect({ ...localStorage }).toEqual({ 'talabat.owner.kitchen': '2' });
      expect(sessionStorage).toHaveLength(0);
    });

    it('drops a stored kitchen that is gone and asks again', async () => {
      localStorage.setItem('talabat.owner.kitchen', '99');
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]) });

      await app.goTo('/orders');

      expect(app.heading()).toBe(WHICH_KITCHEN);
      expect(localStorage).toHaveLength(0);
    });

    it('drops a stored kitchen that is gone and opens the one that is left', async () => {
      localStorage.setItem('talabat.owner.kitchen', '2');
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });

      await app.goTo('/orders');

      expect(app.root.querySelector('header')?.textContent).toContain('Cairo Grill');
      expect(localStorage).toHaveLength(0);
    });

    it('works when the browser refuses storage', async () => {
      const refuse = (): never => {
        throw new DOMException('denied', 'SecurityError');
      };
      const spies = (['getItem', 'setItem', 'removeItem'] as const).map((name) =>
        vi.spyOn(Storage.prototype, name).mockImplementation(refuse),
      );
      try {
        const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]) });
        await app.goTo('/orders');
        await app.press('Cairo Grill, Dokki');

        expect(app.root.querySelector('header')?.textContent).toContain('Cairo Grill, Dokki');
      } finally {
        spies.forEach((spy) => spy.mockRestore());
      }
    });
  });

  describe('reading the kitchens', () => {
    it('says that it is loading, with Sign out in reach', async () => {
      const app = await openOwnerApp({ restaurants: () => NEVER });

      // The request never ends, so the app never becomes stable.
      void app.goTo('/orders');
      await vi.waitFor(() => expect(app.root.querySelector('[role="status"]')?.textContent).toContain('Loading your kitchen'));

      expect(app.findButton('Sign out')).toBeDefined();
    });

    it('offers to try again after a failure, and recovers', async () => {
      let answer = throwError(() => failure('Unknown')) as ReturnType<Parameters<typeof openOwnerApp>[0]['restaurants']>;
      const app = await openOwnerApp({ restaurants: () => answer });
      await app.goTo('/orders');

      expect(app.heading()).toBe('We couldn’t load your kitchen');
      const alert = app.root.querySelector('[role="alert"]')?.textContent;
      expect(alert).toContain('Check your connection and try again.');
      expect(alert).toContain(NO_RING);
      expect(app.findButton('Sign out')).toBeDefined();
      expect(app.root.textContent).not.toContain('Raw title');

      answer = of([CAIRO_GRILL]);
      await app.press('Try again');
      expect(app.root.querySelector('header')?.textContent).toContain('Cairo Grill');
      expect(document.activeElement).toBe(app.root.querySelector('main'));
    });
  });

  it('makes room for a new sign-in when the session ends on an open page, and comes back to it', async () => {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });
    await app.goTo('/hours');

    await app.press('Your account');

    app.user.set(null);
    await app.settle();
    expect(app.dialog()).toBeNull();
    expect(app.heading()).toBe('Your session has ended');
    const alert = app.root.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('Sign in to carry on where you were.');
    expect(alert).toContain(NO_RING);
    expect(app.auth.signIn).not.toHaveBeenCalled();

    await app.press('Sign in again');
    expect(app.auth.signIn).toHaveBeenCalledExactlyOnceWith('/hours');
  });

  describe('a kitchen that is not listed', () => {
    const unlisted = { ...CAIRO_GRILL, isListed: false, isOpen: false };

    it('says so on the orders page', async () => {
      const app = await openOwnerApp({ restaurants: () => of([unlisted]) });

      await app.goTo('/orders');

      expect(app.root.querySelector('main')?.textContent).toContain('Not on the market yet');
      expect(app.root.querySelector('main')?.textContent).toContain('You can prepare your menu and hours now.');
    });

    it.each([
      ['/menu', 'Menu'],
      ['/hours', 'Hours'],
    ])('still opens %s', async (url, title) => {
      const app = await openOwnerApp({ restaurants: () => of([unlisted]) });

      await app.goTo(url);

      expect(app.router.url).toBe(url);
      expect(app.heading()).toBe(title);
    });
  });

  it.each([
    ['open', {}, 'Open till 1:00 AM'],
    ['paused', { isPaused: true, isOpen: false }, 'Paused'],
    ['closed', { isOpen: false }, 'Opens at 12:00 PM'],
    ['not listed, whatever else it is', { isListed: false, isPaused: true, isOpen: false }, 'Not on the market yet'],
    ['open, with hours the app cannot read', { openingHours: { opensAt: '', closesAt: '' } }, 'Open'],
    ['closed, with hours the app cannot read', { isOpen: false, openingHours: { opensAt: '', closesAt: '' } }, 'Closed'],
  ])('tags a kitchen that is %s', async (_name, state, words) => {
    const app = await openOwnerApp({ restaurants: () => of([{ ...CAIRO_GRILL, ...state }]) });

    await app.goTo('/menu');

    expect(app.root.querySelector('header tal-status-chip')?.textContent.trim()).toBe(words);
  });

  describe('the account window', () => {
    it('changes the kitchen of the device, and says which one rings', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]) });
      await app.goTo('/orders');
      await app.press('Cairo Grill, Dokki');

      await app.press('Your account');
      expect(app.dialog()?.textContent).toContain(WHICH_KITCHEN);
      expect(app.dialog()?.textContent).toContain('Only Cairo Grill, Dokki rings here. Use another device for Cairo Grill.');
      const pressed = () =>
        Array.from(app.dialog()?.querySelectorAll('[aria-pressed="true"]') ?? []).map((choice) => choice.textContent);
      expect(pressed()).toHaveLength(1);
      expect(pressed()[0]).toContain('Dokki');

      app.dialog()?.querySelector<HTMLButtonElement>('[aria-pressed="false"]')?.click();
      await app.settle();

      expect(pressed()[0]).not.toContain('Dokki');
      expect(app.root.querySelector('header')?.textContent).not.toContain('Dokki');
      expect(localStorage.getItem('talabat.owner.kitchen')).toBe('1');
    });

    it('leaves out the list and the note with one kitchen, and signs out', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });
      await app.goTo('/orders');

      await app.press('Your account');
      expect(app.dialog()?.textContent).not.toContain(WHICH_KITCHEN);
      expect(app.dialog()?.textContent).not.toContain('rings here');

      await app.press('Sign out');
      expect(app.auth.signOut).toHaveBeenCalledOnce();
    });

    it('closes with its own button', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });
      await app.goTo('/orders');
      await app.press('Your account');

      await app.press('Close');

      expect(app.dialog()).toBeNull();
    });
  });

  describe('the way through Identity', () => {
    it('says that it is signing in while it waits for the answer', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
      app.auth.completeSignInCallback.mockReturnValue(new Promise<string>(() => undefined));

      await app.goTo('/signin-callback?code=abc&state=xyz');

      expect(app.heading()).toBe('Signing you in');
      expect(app.findButton('')).toBeUndefined();
    });

    it('says that it is signing out while it waits for the answer', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
      app.auth.completeSignOutCallback.mockReturnValue(new Promise<undefined>(() => undefined));

      await app.goTo('/signout-callback');

      expect(app.heading()).toBe('Signing you out');
      expect(app.findButton('')).toBeUndefined();
    });

    it('completes the sign-in without a guard and opens the page that was asked for', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
      app.auth.completeSignInCallback.mockImplementation(async () => {
        app.user.set(OWNER);
        return '/hours';
      });

      await app.goTo('/signin-callback?code=abc&state=xyz');

      expect(app.router.url).toBe('/hours');
      expect(app.auth.signIn).not.toHaveBeenCalled();
    });

    it('stays on a failed sign-in until the person tries again, so it never loops', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
      app.auth.completeSignInCallback.mockImplementation(async () => {
        app.error.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });
        throw new Error('Sign-in callback failed');
      });

      await app.goTo('/signin-callback?code=abc&state=xyz');
      expect(app.heading()).toBe('Sign-in didn’t finish');
      expect(app.root.textContent).toContain('You aren’t signed in yet. Start again.');
      expect(app.auth.signIn).not.toHaveBeenCalled();

      await app.press('Sign in again');
      expect(app.auth.signIn).toHaveBeenCalledExactlyOnceWith('/orders');
    });

    describe('when Identity cannot be reached any more', () => {
      /** Like the real store: a new attempt forgets the old error, then the failure to start is the error. */
      function breakSignIn(app: Awaited<ReturnType<typeof openOwnerApp>>): void {
        app.auth.signIn.mockImplementation(async () => {
          app.error.set(null);
          await Promise.resolve();
          app.error.set({ code: 'signin_failed', message: 'Sign-in could not be started.' });
          throw new Error('Identity cannot be reached');
        });
      }

      it.each([
        ['a sign-in that did not finish', '/signin-callback?code=abc&state=xyz', 'Sign in again'],
        ['a sign-out', '/signout-callback', 'Sign in'],
      ])('says so after %s, instead of waiting for ever', async (_name, url, button) => {
        const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
        app.auth.completeSignInCallback.mockImplementation(async () => {
          app.error.set({ code: 'callback_failed', message: 'Sign-in could not be completed.' });
          throw new Error('Sign-in callback failed');
        });
        breakSignIn(app);
        await app.goTo(url);

        await app.press(button);

        expect(app.router.url).toBe('/signin-unavailable');
        expect(app.heading()).toBe('Sign-in isn’t available');
        expect(app.findButton('Try again')).toBeDefined();
      });

      it('says so after the session ended on an open page', async () => {
        const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });
        await app.goTo('/hours');
        app.user.set(null);
        await app.settle();
        breakSignIn(app);

        await app.press('Sign in again');

        expect(app.router.url).toBe('/signin-unavailable');
      });
    });

    it('keeps the button when the person comes back from Identity without signing in', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
      app.auth.completeSignInCallback.mockRejectedValue(new Error('Sign-in callback failed'));
      await app.goTo('/signin-callback?code=abc&state=xyz');

      app.error.set(null);
      await app.settle();

      expect(app.findButton('Sign in again')).toBeDefined();
    });

    it('waits on its own page when sign-in cannot start', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });
      app.auth.signIn.mockImplementation(async () => {
        app.error.set({ code: 'signin_failed', message: 'Sign-in could not be started.' });
        throw new Error('Identity cannot be reached');
      });

      await app.goTo('/orders');

      expect(app.router.url).toBe('/signin-unavailable');
      expect(app.heading()).toBe('Sign-in isn’t available');
      expect(app.root.textContent).toContain('Check your connection and try again.');
      expect(app.auth.signIn).toHaveBeenCalledOnce();
    });

    it('waits after the sign-out until somebody signs in again', async () => {
      const app = await openOwnerApp({ user: null, restaurants: () => of([CAIRO_GRILL]) });

      await app.goTo('/signout-callback');
      expect(app.heading()).toBe('You’re signed out');
      expect(app.root.textContent).toContain('New orders don’t ring on this device until someone signs in.');
      expect(app.auth.signIn).not.toHaveBeenCalled();

      await app.press('Sign in');
      expect(app.auth.signIn).toHaveBeenCalledExactlyOnceWith('/orders');
    });
  });
});
