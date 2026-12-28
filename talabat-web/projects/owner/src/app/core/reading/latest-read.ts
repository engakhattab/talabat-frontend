import { Observable, Subscription, timeout } from 'rxjs';

import { ANSWER_TIMEOUT_MS } from './answer-timeout';

interface ReadOutcome<T> {
  readonly next: (value: T) => void;
  readonly error: (error: unknown) => void;
}

interface LatestRead {
  /**
   * Starts a read that replaces the one before it. Resolves when the newest read has its outcome, so whoever waited for
   * a replaced read also waits for the newer one.
   */
  start<T>(source: Observable<T>, outcome: ReadOutcome<T>): Promise<void>;
  /** Gives up the running read, and lets everyone who waited go on. */
  stop(): void;
}

/** Reads of the same thing, of which only the newest counts: an older answer could undo a change it doesn't know. */
export function createLatestRead(): LatestRead {
  let running: Subscription | null = null;
  let waiting: (() => void)[] = [];

  const letGo = (): void => {
    const ready = waiting;
    waiting = [];
    ready.forEach((resolve) => resolve());
  };

  return {
    start(source, outcome) {
      running?.unsubscribe();
      const done = new Promise<void>((resolve) => waiting.push(resolve));
      running = source.pipe(timeout(ANSWER_TIMEOUT_MS)).subscribe({
        next: (value) => {
          outcome.next(value);
          letGo();
        },
        error: (error: unknown) => {
          outcome.error(error);
          letGo();
        },
      });
      return done;
    },
    stop() {
      running?.unsubscribe();
      letGo();
    },
  };
}
