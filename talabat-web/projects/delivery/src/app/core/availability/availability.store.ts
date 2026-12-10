import { Injectable, inject, signal } from '@angular/core';
import { AgentStatusApiService, DeliveryAgentStatus } from '@talabat/api-delivery';
import { firstValueFrom } from 'rxjs';

/** Where the last read of the Availability stands. */
export type AvailabilityLoadState = 'idle' | 'loading' | 'loaded' | 'failed';

/**
 * The agent's Availability as the server knows it (design D14, glossary *Availability*). It is cross-feature state
 * (the root redirect, the queue's control and Claim, and later the active delivery all read it), so it lives in the
 * app's `core`. The store never changes the status by itself: every value comes from `GET /api/agent/status`.
 */
@Injectable({ providedIn: 'root' })
export class AvailabilityStore {
  private readonly api = inject(AgentStatusApiService);

  private readonly statusState = signal<DeliveryAgentStatus | null>(null);
  private readonly loadState = signal<AvailabilityLoadState>('idle');

  /** The last status the server returned, or `null` before the first successful read. */
  readonly status = this.statusState.asReadonly();
  readonly state = this.loadState.asReadonly();

  /** Re-reads the Availability from the server. Never rejects: a failure is kept in `state`. */
  async refresh(): Promise<void> {
    this.loadState.set('loading');
    try {
      const response = await firstValueFrom(this.api.getCurrentDeliveryAgentStatus());
      this.statusState.set(response.status);
      this.loadState.set('loaded');
    } catch {
      this.loadState.set('failed');
    }
  }
}
