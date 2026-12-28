import { DOCUMENT, DestroyRef, inject } from '@angular/core';

/** Upper bound of the failure backoff: the interval doubles per failed poll, up to 60 s. */
const MAX_BACKOFF_MS = 60_000;

interface PollSchedulerOptions {
  /** The normal interval, from the runtime config of the app. At most 60 s: the upper bound of the backoff caps it too. */
  readonly intervalMs: number;
  /** Starts one poll. Its outcome must be reported back through `settled`. */
  readonly poll: () => void;
  /**
   * Keeps polling in a hidden tab, for an app that must still make a sound there. A browser may slow the timers of a
   * hidden tab down. By default polling waits until the tab is visible again.
   */
  readonly pollWhileHidden?: boolean;
}

interface PollOutcome {
  readonly ok: boolean;
  /** `false` stops polling, because nothing is left to watch, until a later `settled` resumes it. Default: `true`. */
  readonly keepPolling?: boolean;
}

interface PollScheduler {
  /** Reports that a load finished and plans the next poll: a success resets the interval, a failure doubles it. */
  settled(outcome: PollOutcome): void;
  /** Stops polling until a later `settled`, for an error that the page handles itself. */
  halt(): void;
}

/**
 * Timer-driven polling. It knows timers and the visibility of the page, never what is loaded. Must be created in an
 * injection context. It starts nothing by itself: the first `settled` plans the first poll. In a hidden tab it pauses,
 * and polls at once when the tab is visible again, unless `pollWhileHidden` is set. It stops for good when its owner is
 * destroyed, so no timer outlives a screen.
 */
export function createPollScheduler(options: PollSchedulerOptions): PollScheduler {
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  let active = false;
  let destroyed = false;

  const isPaused = (): boolean => !options.pollWhileHidden && document.visibilityState === 'hidden';

  const clear = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const schedule = (): void => {
    clear();
    if (destroyed || !active || isPaused()) return;
    const delay = Math.min(options.intervalMs * 2 ** failures, MAX_BACKOFF_MS);
    timer = setTimeout(() => {
      timer = null;
      options.poll();
    }, delay);
  };

  const onVisibilityChange = (): void => {
    if (isPaused()) {
      clear();
    } else if (active && timer === null) {
      options.poll();
    }
  };

  // With `pollWhileHidden` the timer never pauses, so there is nothing to catch up on when the tab comes back.
  if (!options.pollWhileHidden) document.addEventListener('visibilitychange', onVisibilityChange);
  destroyRef.onDestroy(() => {
    destroyed = true;
    clear();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  return {
    settled({ ok, keepPolling = true }) {
      failures = ok ? 0 : failures + 1;
      active = keepPolling;
      schedule();
    },
    halt() {
      active = false;
      clear();
    },
  };
}
