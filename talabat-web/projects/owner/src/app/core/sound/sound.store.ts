import { Injectable, computed, inject, signal } from '@angular/core';

import { DeviceStorage } from '../storage/device-storage';
import { Speaker } from './speaker';

/**
 * Whether this device is heard (specs/009 D20). It isn't while the owner has muted it, which the device remembers, or
 * while the browser blocks it.
 */
@Injectable({ providedIn: 'root' })
export class SoundStore {
  private readonly speaker = inject(Speaker);
  private readonly storage = inject(DeviceStorage);
  private readonly muted = signal(this.storage.read('sound') === 'off');

  readonly on = computed(() => !this.muted() && this.speaker.ready());

  /** The tap that asks for it is also the touch the browser waits for. */
  turnOn(): void {
    this.muted.set(false);
    this.storage.write('sound', null);
  }

  mute(): void {
    this.muted.set(true);
    this.storage.write('sound', 'off');
  }
}
