import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeliveryAgentStatus } from '@talabat/api-delivery';
import { ButtonComponent } from '@talabat/shared-ui';

import { AvailabilityLoadState } from '../../core/availability/availability-load-state';
import { IconComponent } from '../../ui/icon.component';

/**
 * The header of the Work screen (board 66): the *Availability* in words, and a switch for the one change the server
 * allows from there. `Busy` leads to the delivery instead, and `Suspended` has nothing to press. Presentational: the
 * page runs the commands, and the switch only moves when the server has answered.
 */
@Component({
  selector: 'tal-availability-control',
  imports: [ButtonComponent, IconComponent, RouterLink],
  template: `
    <header class="tal-ops-header tal-on-night" data-testid="availability">
      @if (status() === null) {
        @if (state() === 'failed') {
          <div class="flex w-full flex-wrap items-center gap-3 py-2" role="alert">
            <div class="min-w-0 flex-1">
              <h1 class="tal-ops-header__title">Are you online?</h1>
              <p class="tal-ops-header__small">We couldn’t check. Look at your connection.</p>
            </div>
            <tal-button variant="secondary" (pressed)="retry.emit()">Try again</tal-button>
          </div>
        } @else {
          <h1 class="tal-ops-header__title">Work</h1>
          <p class="tal-ops-header__small" role="status">Checking if you’re online…</p>
        }
      } @else {
        <span class="tal-ops-header__tile"><tal-icon [name]="status() === 'Suspended' ? 'lock' : 'bike'" [size]="28" /></span>
        <div class="min-w-0 flex-1">
          <h1 class="tal-ops-header__title">{{ words().heading }}</h1>
          <p class="tal-ops-header__small" [attr.role]="state() === 'failed' ? 'alert' : null">
            {{ state() === 'failed' ? 'We couldn’t check. This may be old.' : words().detail }}
          </p>
        </div>
        @if (state() === 'failed') {
          <tal-button variant="secondary" (pressed)="retry.emit()">Try again</tal-button>
        } @else if (switchable()) {
          <button
            type="button"
            role="switch"
            class="tal-ops-switch"
            aria-label="Take orders"
            [attr.aria-checked]="status() === 'Available'"
            [attr.aria-busy]="pending() ? 'true' : null"
            [disabled]="pending()"
            (click)="toggle()"
          >
            <span aria-hidden="true">{{ status() === 'Available' ? 'On' : 'Off' }}</span>
            <span class="tal-ops-switch__track" aria-hidden="true"></span>
          </button>
        } @else if (status() === 'Busy') {
          <a class="tal-button tal-button--secondary" routerLink="/active">Open it</a>
        }
      }
    </header>
  `,
})
export class AvailabilityControlComponent {
  readonly status = input.required<DeliveryAgentStatus | null>();
  readonly state = input.required<AvailabilityLoadState>();
  readonly pending = input(false);

  readonly goOnline = output<void>();
  readonly goOffline = output<void>();
  readonly retry = output<void>();

  protected readonly switchable = computed(() => this.status() === 'Available' || this.status() === 'Offline');
  protected readonly words = computed(() => {
    switch (this.status()) {
      case 'Available':
        return { heading: 'You’re online', detail: 'You can take an order' };
      case 'Offline':
        return { heading: 'You’re offline', detail: 'Go online to take orders' };
      case 'Busy':
        return { heading: 'You’re on a delivery', detail: 'Finish it to take another' };
      default:
        return { heading: 'Work', detail: 'You can’t take orders now' };
    }
  });

  protected toggle(): void {
    if (this.pending()) return;
    if (this.status() === 'Available') this.goOffline.emit();
    else this.goOnline.emit();
  }
}
