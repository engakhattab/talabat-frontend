import { Injectable } from '@angular/core';

/**
 * A one-time message for the queue screen, left by the screen that sends the agent there (design D17, catalogue #55,
 * #56): "Delivered", "Released", "Failure reported". Features never import each other, so the hand-off lives in the
 * app's `core`. The queue takes it once when it opens; a later visit starts with no message.
 */
@Injectable({ providedIn: 'root' })
export class QueueNoticeStore {
  private pending = '';

  leave(message: string): void {
    this.pending = message;
  }

  /** Returns the waiting message, if any, and clears it. */
  take(): string {
    const message = this.pending;
    this.pending = '';
    return message;
  }
}
