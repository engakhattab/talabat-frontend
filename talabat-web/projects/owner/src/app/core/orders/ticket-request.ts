import { Injectable, signal } from '@angular/core';

/**
 * "Show" on the order bar asks the board to bring one ticket forward (specs/009 D19). The board may not be open yet, so the
 * request waits here until the board has done it.
 */
@Injectable({ providedIn: 'root' })
export class TicketRequest {
  private readonly requested = signal<number | null>(null);
  readonly orderId = this.requested.asReadonly();

  show(orderId: number): void {
    this.requested.set(orderId);
  }

  done(): void {
    this.requested.set(null);
  }
}
