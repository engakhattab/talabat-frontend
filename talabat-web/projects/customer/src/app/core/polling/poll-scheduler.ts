import { DestroyRef, DOCUMENT, inject } from '@angular/core';

/** Upper bound of the failure backoff (spec D13: 10 → 20 → 40 → 60 s max). */
const MAX_BACKOFF_MS = 60_000;

interface PollSchedulerOptions {
  /** The normal interval, from runtime config (`orderStatusPollMs` / `orderListPollMs`). */
  readonly intervalMs: number;
  /** Starts one poll. Its outcome must be reported back through `settled`. */
  readonly poll: () => void;
}

interface PollScheduler {
  /**
   * Reports that a load finished. A success resets the interval, a failure doubles it up to 60 s.
   * `keepPolling: false` (every shown order is terminal) stops polling until the next settle.
   */
  settled(outcome: { readonly ok: boolean; readonly keepPolling: boolean }): void;
  /** Stops polling, for errors that the page handles itself (not found, invalid id). */
  halt(): void;
}

/**
 * Timer-driven polling for the order pages and the order strip (spec D13). Must be created in an injection context:
 * it pauses while the tab is hidden, polls immediately when the tab is visible again, and stops
 * for good when the owning component is destroyed.
 */
export function createPollScheduler(options: PollSchedulerOptions): PollScheduler {
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  let active = false;
  let destroyed = false;

  const isHidden = (): boolean => document.visibilityState === 'hidden';

  const clear = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const schedule = (): void => {
    clear();
    if (destroyed || !active || isHidden()) return;
    const delay = Math.min(options.intervalMs * 2 ** failures, MAX_BACKOFF_MS);
    timer = setTimeout(() => {
      timer = null;
      options.poll();
    }, delay);
  };

  const onVisibilityChange = (): void => {
    if (isHidden()) {
      clear();
    } else if (active && !destroyed && timer === null) {
      options.poll();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  destroyRef.onDestroy(() => {
    destroyed = true;
    clear();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  return {
    settled({ ok, keepPolling }) {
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
