import { Injectable, inject, signal } from '@angular/core';
import { AgentStatusApiService, DeliveryAgentStatus } from '@talabat/api-delivery';
import { Observable, firstValueFrom } from 'rxjs';

import { DeliveryErrorCode, isDeliveryError } from '../errors/delivery-error';
import { isAccessDenied } from '../errors/is-access-denied';

/** Where the last read of the Availability stands. */
export type AvailabilityLoadState = 'idle' | 'loading' | 'loaded' | 'failed';

/** What an Availability command ended with: `null` when the server accepted it, otherwise the typed error code. */
export type AvailabilityCommandOutcome = DeliveryErrorCode | null;

/**
 * The agent's Availability as the server knows it (design D14, glossary *Availability*). It is cross-feature state
 * (the root redirect, the queue's control and Claim, and later the active delivery all read it), so it lives in the
 * app's `core`. The store never changes the status by itself: every value comes from `GET /api/agent/status`, and
 * every command is followed by a re-read, whether the server accepted it or refused it. It is not polled (D14).
 */
@Injectable({ providedIn: 'root' })
export class AvailabilityStore {
  private readonly api = inject(AgentStatusApiService);

  private readonly statusState = signal<DeliveryAgentStatus | null>(null);
  private readonly loadState = signal<AvailabilityLoadState>('idle');
  private readonly commandState = signal(false);
  private readonly accessDeniedState = signal(false);

  /** The last status the server returned, or `null` before the first successful read. */
  readonly status = this.statusState.asReadonly();
  readonly state = this.loadState.asReadonly();
  /** True while a Go online / Go offline command and its re-read run. */
  readonly commandPending = this.commandState.asReadonly();
  /** True when the last read was refused with 403 `AccessDenied`: this account cannot use the agent app. */
  readonly accessDenied = this.accessDeniedState.asReadonly();

  /** Re-reads the Availability from the server. Never rejects: a failure is kept in `state`. */
  async refresh(): Promise<void> {
    this.loadState.set('loading');
    try {
      const response = await firstValueFrom(this.api.getCurrentDeliveryAgentStatus());
      this.statusState.set(response.status);
      this.accessDeniedState.set(false);
      this.loadState.set('loaded');
    } catch (error) {
      this.accessDeniedState.set(isAccessDenied(error));
      this.loadState.set('failed');
    }
  }

  goOnline(): Promise<AvailabilityCommandOutcome> {
    return this.run(() => this.api.goOnline());
  }

  goOffline(): Promise<AvailabilityCommandOutcome> {
    return this.run(() => this.api.goOffline());
  }

  /** Single-flight: a second command while one runs is ignored (`null`). */
  private async run(command: () => Observable<void>): Promise<AvailabilityCommandOutcome> {
    if (this.commandState()) return null;
    this.commandState.set(true);
    let outcome: AvailabilityCommandOutcome = null;
    try {
      await firstValueFrom(command(), { defaultValue: undefined });
    } catch (error) {
      outcome = isDeliveryError(error) ? error.code : DeliveryErrorCode.Unknown;
    }
    await this.refresh();
    this.commandState.set(false);
    return outcome;
  }
}
