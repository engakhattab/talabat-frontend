import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthError, AuthErrorCode, AuthStore } from '@talabat/core-auth';

import { App } from './app';

/** The line above every page. It speaks only when no page does, so nobody reads the same trouble twice. */
describe('App', () => {
  async function alertFor(code: AuthErrorCode): Promise<string | undefined> {
    const error = signal<AuthError | null>({ code, message: 'The message' });
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthStore, useValue: { error } }] });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent;
  }

  it('says that a sign-out failed', async () => {
    expect(await alertFor('signout_failed')).toBe('The message');
  });

  it.each(['authorization_failed', 'session_expired', 'callback_failed', 'signin_failed', 'initialization_failed'] as const)(
    'leaves %s to its own page',
    async (code) => {
      expect(await alertFor(code)).toBeUndefined();
    },
  );
});
