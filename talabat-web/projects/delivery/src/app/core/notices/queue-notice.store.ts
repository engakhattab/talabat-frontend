import { Injectable, signal } from '@angular/core';

import { QueueNotice } from './queue-notice';

/**
 * A one-time message for the Work screen, left by the screen that sends the agent there (specs/007 D17): delivered,
 * given back, or ended. Features never import each other, so the hand-off lives in the app's `core`. The Work screen
 * takes it once, when it opens or when a late answer brings it; a later visit starts with no message.
 */
@Injectable({ providedIn: 'root' })
export class QueueNoticeStore {
  private readonly pending = signal<QueueNotice | null>(null);
  /** The message nobody has taken yet. */
  readonly waiting = this.pending.asReadonly();

  leave(notice: QueueNotice): void {
    this.pending.set(notice);
  }

  /** Returns the waiting message, if any, and clears it. */
  take(): QueueNotice | null {
    const notice = this.pending();
    this.pending.set(null);
    return notice;
  }
}
