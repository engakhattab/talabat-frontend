import { Injectable } from '@angular/core';

import { QueueNotice } from './queue-notice';

/**
 * A one-time message for the Work screen, left by the screen that sends the agent there (specs/007 D17): delivered,
 * given back, or ended. Features never import each other, so the hand-off lives in the app's `core`. The Work screen
 * takes it once when it opens; a later visit starts with no message.
 */
@Injectable({ providedIn: 'root' })
export class QueueNoticeStore {
  private pending: QueueNotice | null = null;

  leave(notice: QueueNotice): void {
    this.pending = notice;
  }

  /** Returns the waiting message, if any, and clears it. */
  take(): QueueNotice | null {
    const notice = this.pending;
    this.pending = null;
    return notice;
  }
}
