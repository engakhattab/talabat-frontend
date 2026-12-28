import { Component, booleanAttribute, input, output } from '@angular/core';

/**
 * The switch (DESIGN.md §5.3): on or off, with the word beside it. It is a native button, so a click, Space and Enter
 * all work.
 *
 * It sends `switched` with the state the person asks for and stays as it is. The app calls the server, sets `busy`
 * meanwhile, and then changes `checked`. While `busy` it ignores presses but keeps the keyboard focus, which a browser
 * would take away from a disabled button.
 */
@Component({
  selector: 'tal-switch',
  template: `
    <button
      type="button"
      role="switch"
      class="tal-switch"
      [attr.aria-label]="label()"
      [attr.aria-checked]="checked()"
      [attr.aria-busy]="busy() ? 'true' : null"
      [attr.aria-disabled]="busy() ? 'true' : null"
      [disabled]="disabled()"
      (click)="toggle()"
    >
      <span aria-hidden="true">{{ checked() ? 'On' : 'Off' }}</span>
      <span class="tal-switch__track" aria-hidden="true"></span>
    </button>
  `,
})
export class SwitchComponent {
  /** What it turns on and off. Screen readers say it with the state. */
  readonly label = input.required<string>();
  readonly checked = input.required<boolean>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly busy = input(false, { transform: booleanAttribute });

  /** The state the person asks for. */
  readonly switched = output<boolean>();

  protected toggle(): void {
    if (!this.busy()) this.switched.emit(!this.checked());
  }
}
