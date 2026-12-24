import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

import { App } from './app';

describe('App', () => {
  const error = signal<{ code: string; message: string } | null>(null);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            initialized: signal(true).asReadonly(),
            isAuthenticated: signal(false).asReadonly(),
            busy: signal(false).asReadonly(),
            user: signal(null).asReadonly(),
            error: error.asReadonly(),
            signIn: vi.fn(),
            signOut: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('says on top what went wrong with the session, but leaves a refused request to the page that asked', async () => {
    const fixture = TestBed.createComponent(App);
    error.set({ code: 'session_expired', message: 'Your session has ended.' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Your session has ended.');

    error.set({ code: 'authorization_failed', message: 'You do not have permission.' });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });
});
