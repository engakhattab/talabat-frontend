import { Component, computed, input } from '@angular/core';

/**
 * The tint of a tag (DESIGN.md §5.3): `new` aubergine, `warning` saffron (cooking), `info` nile (on the way),
 * `success` mint (done), `error` hibiscus (late, failed), `neutral` soft.
 */
export type StatusChipTone = 'error' | 'info' | 'neutral' | 'new' | 'success' | 'warning';

@Component({
  selector: 'tal-status-chip',
  template: `<span [class]="chipClass()">{{ label() }}</span>`,
})
export class StatusChipComponent {
  readonly label = input.required<string>();
  readonly tone = input<StatusChipTone>('neutral');

  protected readonly chipClass = computed(() => `tal-status-chip tal-status-chip--${this.tone()}`);
}
