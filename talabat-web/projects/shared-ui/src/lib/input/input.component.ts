import { Component, booleanAttribute, computed, input, output } from '@angular/core';

/** The keyboard a phone shows. `decimal` has digits and the point, and the field stays a text field. */
export type InputKeyboard = 'decimal' | 'numeric' | 'text';
export type TextInputType = 'email' | 'number' | 'search' | 'tel' | 'text';

@Component({
  selector: 'tal-input',
  template: `
    <label [attr.for]="inputId()" class="tal-input-field">
      <span class="tal-input-field__label">{{ label() }}</span>
      <span class="tal-input-field__box" [class.tal-input-field__box--amount]="prefix()">
      @if (hasError()) {
        <svg
          class="tal-input-field__icon"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 4 21 20H3zM12 10v4.5M12 17v.3"></path>
        </svg>
      }
      @if (prefix(); as prefix) {
        <span class="tal-input-field__prefix">{{ prefix }}</span>
      }
      <input
        [attr.aria-describedby]="describedBy()"
        [attr.aria-invalid]="hasError() ? 'true' : null"
        [attr.autocomplete]="autocomplete()"
        [attr.inputmode]="keyboard()"
        [disabled]="disabled()"
        [id]="inputId()"
        [name]="name()"
        [placeholder]="placeholder()"
        [required]="required()"
        [type]="type()"
        [value]="value()"
        class="tal-input"
        (blur)="blurred.emit()"
        (input)="onValueChange($event)"
      />
      </span>
      @if (error()) {
        <span [id]="errorId()" class="tal-input-field__error">{{ error() }}</span>
      } @else if (hint()) {
        <span [id]="hintId()" class="tal-input-field__hint">{{ hint() }}</span>
      }
    </label>
  `,
})
export class InputComponent {
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input('');
  readonly type = input<TextInputType>('text');
  readonly name = input<string | null>(null);
  readonly placeholder = input('');
  readonly autocomplete = input<string | null>(null);
  readonly keyboard = input<InputKeyboard | null>(null);
  /** Stands in the box before the value, such as a currency. It isn't part of the value, and the value is then large. */
  readonly prefix = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });

  readonly valueChange = output<string>();
  readonly blurred = output<void>();

  protected readonly hasError = computed(() => this.error() !== null);
  protected readonly hintId = computed(() => `${this.inputId()}-hint`);
  protected readonly errorId = computed(() => `${this.inputId()}-error`);
  protected readonly describedBy = computed(() => {
    if (this.error()) return this.errorId();
    return this.hint() ? this.hintId() : null;
  });

  protected onValueChange(event: Event): void {
    this.valueChange.emit((event.target as HTMLInputElement).value);
  }
}
