import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { ViewportScroller } from '@angular/common';

import { customerRouterFeatures } from './customer-router-features';

@Component({ template: 'page' })
class StubPage {}

@Component({ selector: 'tal-scroll-test-root', imports: [RouterOutlet], template: '<router-outlet />' })
class TestRoot {}

describe('customerRouterFeatures (T8)', () => {
  afterEach(() => document.querySelector('tal-scroll-test-root')?.remove());

  it('checkout opens scrolled to the top', async () => {
    const scroller = {
      scrollToPosition: vi.fn(),
      scrollToAnchor: vi.fn(),
      getScrollPosition: vi.fn(() => [0, 640] as [number, number]),
      setOffset: vi.fn(),
      setHistoryScrollRestoration: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'cart', component: StubPage },
            { path: 'checkout', component: StubPage },
          ],
          ...customerRouterFeatures,
        ),
        { provide: ViewportScroller, useValue: scroller },
      ],
    });

    // The router starts its scroller when the app bootstraps, as `main.ts` does in the real app.
    document.body.appendChild(document.createElement('tal-scroll-test-root'));
    TestBed.inject(ApplicationRef).bootstrap(TestRoot);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/cart');
    scroller.scrollToPosition.mockClear();

    await router.navigateByUrl('/checkout');

    await vi.waitFor(() =>
      expect(scroller.scrollToPosition.mock.calls.map((call) => call[0])).toContainEqual([0, 0]),
    );
  });
});
