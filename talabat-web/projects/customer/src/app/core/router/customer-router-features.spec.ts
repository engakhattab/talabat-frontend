import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ViewportScroller } from '@angular/common';

import { customerRouterFeatures } from './customer-router-features';

@Component({ template: 'page' })
class StubPage {}

describe('customerRouterFeatures (T8)', () => {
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

    const harness = await RouterTestingHarness.create('/cart');
    scroller.scrollToPosition.mockClear();

    await harness.navigateByUrl('/checkout');

    await vi.waitFor(() =>
      expect(scroller.scrollToPosition.mock.calls.map((call) => call[0])).toContainEqual([0, 0]),
    );
  });
});
