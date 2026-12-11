import { DOCUMENT, DestroyRef, inject } from '@angular/core';

/** Upper bound of the failure backoff: the interval doubles per failed poll, up to 60 s. */
const MAX_BACKOFF_MS = 60_000;

interface PollSchedulerOptions {
  /** The normal interval, from the Delivery runtime config (`queuePollMs` / `activeDeliveryPollMs`, design D15). */
  readonly intervalMs: number;
  /** Starts one poll. Its outcome must be reported back through `settled`. */
  readonly poll: () => void;
}

interface PollScheduler {
  /**
   * Reports that a load finished and schedules the next poll: a success resets the interval, a failure doubles it.
   * `keepPolling: false` stops polling (for example at a terminal status) until a later `settled` call resumes it.
   */
  settled(ok: boolean, keepPolling?: boolean): void;
}

/**
 * Timer-driven polling for the Delivery screens (design D15), the same mechanism as the Customer's Phase 3 order
 * polling (a Customer feature, which this app cannot import). Must be created in an injection context: it pauses
 * while the tab is hidden, polls at once when the tab is visible again, and stops for good when the owning
 * component is destroyed (the agent left the screen), so no timer outlives the screen. The owner can also stop it
 * when there is nothing left to watch (`settled(ok, false)`).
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
    settled(ok, keepPolling = true) {
      failures = ok ? 0 : failures + 1;
      active = keepPolling;
      if (active) schedule();
      else clear();
    },
  };
}
