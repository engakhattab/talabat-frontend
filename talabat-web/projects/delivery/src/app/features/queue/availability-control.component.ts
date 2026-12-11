import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeliveryAgentStatus } from '@talabat/api-delivery';
import { ButtonComponent, ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';

import { AvailabilityLoadState } from '../../core/availability/availability-load-state';

/**
 * The Availability control (design D14), presentational: it words the server's status and offers only the command
 * that status allows. `Offline` → Go online (primary); `Available` → Go offline (secondary); `Busy` → "On a
 * delivery", no action; `Suspended` → the suspended message, no action. The page runs the commands.
 */
@Component({
  selector: 'tal-availability-control',
  imports: [ButtonComponent, ErrorStateComponent, RouterLink, SpinnerComponent],
  template: `
    <section class="tal-card mb-4 p-4" data-testid="availability" aria-labelledby="availability-heading">
      <h2 id="availability-heading" class="text-sm font-semibold text-muted-ink">Your Availability</h2>
      @if (state() === 'failed') {
        <tal-error-state
          title="We could not read your Availability"
          description="Check your connection and try again."
          (retry)="retry.emit()"
        />
      } @else if (status() === null) {
        <tal-spinner label="Checking your Availability" />
      } @else {
        @switch (status()) {
          @case ('Offline') {
            <p class="mt-1 text-lg font-semibold">You are offline</p>
            <p class="text-muted-ink">Go online to claim deliveries.</p>
            <tal-button class="mt-3 w-full" [busy]="pending()" (pressed)="goOnline.emit()">Go online</tal-button>
          }
          @case ('Available') {
            <p class="mt-1 text-lg font-semibold">You are online</p>
            <p class="text-muted-ink">You can claim a delivery from the queue.</p>
            <tal-button class="mt-3 w-full" variant="secondary" [busy]="pending()" (pressed)="goOffline.emit()">
              Go offline
            </tal-button>
          }
          @case ('Busy') {
            <p class="mt-1 text-lg font-semibold">On a delivery</p>
            <a class="tal-button tal-button--secondary mt-3 w-full" routerLink="/active">Open your active delivery</a>
          }
          @case ('Suspended') {
            <p class="mt-1 text-lg font-semibold">Your account is suspended</p>
            <p class="text-muted-ink">Contact operations to start taking deliveries again.</p>
          }
        }
      }
    </section>
  `,
})
export class AvailabilityControlComponent {
  readonly status = input.required<DeliveryAgentStatus | null>();
  readonly state = input.required<AvailabilityLoadState>();
  readonly pending = input(false);

  readonly goOnline = output<void>();
  readonly goOffline = output<void>();
  readonly retry = output<void>();
}
