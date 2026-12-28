import { EnvironmentInjector, createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { createPollScheduler } from './poll-scheduler';

/** Test catalogue 1 to 3 (specs/009): one scheduler for every app. */
describe('createPollScheduler', () => {
  const INTERVAL = 10_000;
  let visibility: DocumentVisibilityState;
  let owner: EnvironmentInjector;
  let poll: ReturnType<typeof vi.fn<() => void>>;

  const create = (options: { readonly pollWhileHidden?: boolean } = {}): ReturnType<typeof createPollScheduler> =>
    runInInjectionContext(owner, () => createPollScheduler({ intervalMs: INTERVAL, poll, ...options }));

  const setVisibility = (state: DocumentVisibilityState): void => {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  /** Checks that the next poll starts after exactly this wait, and not a moment earlier. */
  const expectNextPollAfter = (ms: number): void => {
    poll.mockClear();
    vi.advanceTimersByTime(ms - 1);
    expect(poll).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(poll).toHaveBeenCalledTimes(1);
  };

  beforeEach(() => {
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    owner = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    poll = vi.fn<() => void>();
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('starts nothing by itself: the first poll waits for the first load to settle', () => {
    create();

    vi.advanceTimersByTime(10 * INTERVAL);

    expect(poll).not.toHaveBeenCalled();
  });

  it('waits its interval after a success, and starts no second poll before the first one settles', () => {
    const scheduler = create();

    scheduler.settled({ ok: true });
    expectNextPollAfter(10_000);
    vi.advanceTimersByTime(60_000);
    expect(poll).toHaveBeenCalledTimes(1);

    scheduler.settled({ ok: true });
    expectNextPollAfter(10_000);
  });

  it('doubles the wait after each failure up to 60 seconds, and a success brings the interval back', () => {
    const scheduler = create();

    for (const wait of [20_000, 40_000, 60_000, 60_000]) {
      scheduler.settled({ ok: false });
      expectNextPollAfter(wait);
    }

    scheduler.settled({ ok: true });
    expectNextPollAfter(10_000);
  });

  it('stops when there is nothing left to watch, until a later load settles', () => {
    const scheduler = create();

    scheduler.settled({ ok: true });
    scheduler.settled({ ok: true, keepPolling: false });
    vi.advanceTimersByTime(60_000);
    setVisibility('hidden');
    setVisibility('visible');
    expect(poll).not.toHaveBeenCalled();

    scheduler.settled({ ok: true });
    expectNextPollAfter(10_000);
  });

  it('stops when it is halted, also after the tab comes back', () => {
    const scheduler = create();

    scheduler.settled({ ok: true });
    scheduler.halt();
    vi.advanceTimersByTime(60_000);
    setVisibility('hidden');
    setVisibility('visible');

    expect(poll).not.toHaveBeenCalled();
  });

  it('stops in a hidden tab and polls at once when the tab is visible again', () => {
    const scheduler = create();
    scheduler.settled({ ok: true });

    setVisibility('hidden');
    vi.advanceTimersByTime(60_000);
    expect(poll).not.toHaveBeenCalled();

    setVisibility('visible');
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it('waits for the tab when a load settles while it is hidden', () => {
    const scheduler = create();
    setVisibility('hidden');

    scheduler.settled({ ok: true });
    vi.advanceTimersByTime(60_000);
    expect(poll).not.toHaveBeenCalled();

    setVisibility('visible');
    expect(poll).toHaveBeenCalledTimes(1);
  });

  describe('with polling in a hidden tab', () => {
    it('keeps its interval and its backoff while the tab is hidden', () => {
      const scheduler = create({ pollWhileHidden: true });
      scheduler.settled({ ok: true });

      setVisibility('hidden');
      expectNextPollAfter(10_000);

      scheduler.settled({ ok: false });
      expectNextPollAfter(20_000);
    });

    it('starts no extra poll when the tab is visible again', () => {
      const scheduler = create({ pollWhileHidden: true });
      scheduler.settled({ ok: true });
      setVisibility('hidden');
      vi.advanceTimersByTime(10_000);
      poll.mockClear();

      // This poll is still on its way, so coming back must not start another one beside it.
      setVisibility('visible');
      expect(poll).not.toHaveBeenCalled();

      scheduler.settled({ ok: true });
      expectNextPollAfter(10_000);
    });
  });

  it.each([false, true])('stops for good when its owner is destroyed (polling while hidden: %s)', (pollWhileHidden) => {
    const scheduler = create({ pollWhileHidden });
    scheduler.settled({ ok: true });

    owner.destroy();
    vi.advanceTimersByTime(60_000);
    setVisibility('hidden');
    setVisibility('visible');
    // A load that was on its way when the owner left.
    scheduler.settled({ ok: true });
    vi.advanceTimersByTime(60_000);

    expect(poll).not.toHaveBeenCalled();
  });
});
