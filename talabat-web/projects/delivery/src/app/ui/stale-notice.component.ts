import { Component, computed, input } from '@angular/core';

import { IconComponent } from './icon.component';
import { timeOfDay } from './time-of-day';

/** After a lost connection the last screen stays, with its time (specs/008 D34). */
@Component({
  selector: 'tal-stale-notice',
  imports: [IconComponent],
  template: `
    <p class="m-0 flex items-center gap-3 rounded-tal-md bg-saffron-tint px-4 py-2">
      <tal-icon name="warning" />
      <span>
        <span class="block font-semibold">Not up to date since {{ time() }}</span>
        <span class="block text-sm">Trying again by itself.</span>
      </span>
    </p>
  `,
})
export class StaleNoticeComponent {
  /** When the screen was last read, in epoch milliseconds. */
  readonly since = input.required<number>();

  protected readonly time = computed(() => timeOfDay(new Date(this.since())));
}
