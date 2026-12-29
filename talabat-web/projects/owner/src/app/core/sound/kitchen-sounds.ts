import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';

import { ActiveOrdersStore } from '../orders/active-orders.store';
import { WaitingOrders } from '../orders/waiting-orders';
import { SoundStore } from './sound.store';
import { Speaker } from './speaker';

const CALM_MS = 20_000;
const URGENT_MS = 5_000;
/** A connection that is away for less than this makes no sound. */
const LOST_AFTER_MS = 60_000;

/**
 * What the kitchen hears (specs/009 D20, D31): the bell while an order waits, and one tone when the connection is lost
 * for a minute and one when it is back. The shell injects it, and it works by itself from then on, on every page.
 */
@Injectable({ providedIn: 'root' })
export class KitchenSounds {
  private readonly speaker = inject(Speaker);
  private readonly sound = inject(SoundStore);
  private readonly waiting = inject(WaitingOrders);
  private readonly orders = inject(ActiveOrdersStore);

  private bellTimer: ReturnType<typeof setTimeout> | undefined;
  private lastRing = 0;
  /** The waiting orders that the bell has rung for. */
  private rungFor: ReadonlySet<number> = new Set();

  private lostTimer: ReturnType<typeof setTimeout> | undefined;
  private saidLost = false;

  constructor() {
    effect(() => {
      const ids = this.waiting.orders().map((order) => order.id);
      const urgent = this.waiting.urgent();
      const on = this.sound.on();
      untracked(() => this.updateBell(on ? ids : [], urgent));
    });
    effect(() => {
      const lost = this.orders.connectionLost();
      const read = this.orders.orders() !== null;
      untracked(() => this.updateConnection(lost, read));
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.bellTimer);
      clearTimeout(this.lostTimer);
    });
  }

  private updateBell(ids: readonly number[], urgent: boolean): void {
    clearTimeout(this.bellTimer);
    const arrived = ids.some((id) => !this.rungFor.has(id));
    this.rungFor = new Set(ids);
    if (ids.length === 0) return;
    if (arrived) this.ring(urgent);
    else this.ringLater(urgent);
  }

  private ring(urgent: boolean): void {
    this.speaker.play('bell');
    this.lastRing = Date.now();
    this.ringLater(urgent);
  }

  /**
   * Counts from the last ring, so a read of the board in between doesn't put the next one off. It never waits longer than
   * the interval, also when the device has put its clock back.
   */
  private ringLater(urgent: boolean): void {
    const interval = urgent ? URGENT_MS : CALM_MS;
    const sinceLast = Date.now() - this.lastRing;
    if (sinceLast < 0) this.lastRing = Date.now();
    this.bellTimer = setTimeout(() => this.ring(urgent), sinceLast < 0 ? interval : Math.max(0, interval - sinceLast));
  }

  private updateConnection(lost: boolean, read: boolean): void {
    if (lost) {
      this.lostTimer ??= setTimeout(() => {
        this.saidLost = true;
        this.say('lost');
      }, LOST_AFTER_MS);
      return;
    }
    clearTimeout(this.lostTimer);
    this.lostTimer = undefined;
    // An unread board is another kitchen or an ended session, not a connection that is back.
    if (this.saidLost && read) this.say('back');
    this.saidLost = false;
  }

  private say(sound: 'lost' | 'back'): void {
    if (this.sound.on()) this.speaker.play(sound);
  }
}
