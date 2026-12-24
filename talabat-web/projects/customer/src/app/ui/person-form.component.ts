import { Component, ElementRef, Injector, afterNextRender, inject, input, linkedSignal, output } from '@angular/core';
import { FieldTree, form, maxLength, validate } from '@angular/forms/signals';
import { ButtonComponent, InputComponent } from '@talabat/shared-ui';

import { AppError, AppErrorCode } from '../core/errors/app-error';
import { adviceFor } from '../core/errors/error-advice';

/** What the API keeps about a person, besides the addresses. */
export interface Person {
  readonly fullName: string;
  readonly age: number;
  readonly phoneNumber: string | null;
}

interface PersonFields {
  name: string;
  age: string;
  phone: string;
}

/** The longest the API takes. */
const MAX_NAME = 200;
const MAX_PHONE = 50;
/** The API reads the age as a whole number of 32 bits. */
const MAX_AGE = 2_147_483_647;

/** Name, age and phone: for a new account in onboarding, and for a change in "You". */
@Component({
  selector: 'tal-person-form',
  imports: [ButtonComponent, InputComponent],
  template: `
    <form (submit)="submit($event)" novalidate>
      <div class="grid gap-3.5">
        <tal-input
          inputId="person-name"
          label="Name"
          autocomplete="name"
          required
          [value]="model().name"
          [error]="errorOf(fields.name)"
          (valueChange)="write('name', $event)"
          (blurred)="fields.name().markAsTouched()"
        />
        <tal-input
          inputId="person-age"
          label="Age"
          type="number"
          required
          [value]="model().age"
          [error]="errorOf(fields.age)"
          (valueChange)="write('age', $event)"
          (blurred)="fields.age().markAsTouched()"
        />
        <tal-input
          inputId="person-phone"
          label="Phone (optional)"
          type="tel"
          autocomplete="tel"
          hint="So your agent can call you."
          [value]="model().phone"
          [error]="errorOf(fields.phone)"
          (valueChange)="write('phone', $event)"
          (blurred)="fields.phone().markAsTouched()"
        />
      </div>
      <div role="alert">
        @if (failure(); as error) {
          <p class="mt-4 rounded-tal-md bg-hibiscus-tint px-4 py-3 text-hibiscus">
            <b class="block font-semibold">We couldn’t save that</b>
            <span class="text-[0.8125rem]">{{ wordsFor(error) }}</span>
          </p>
        }
      </div>
      <tal-button class="tal-button--fluid mt-4" size="lg" type="submit" [busy]="busy()">{{ submitLabel() }}</tal-button>
      @if (cancellable()) {
        <tal-button class="tal-button--fluid mt-2" size="lg" variant="ghost" [disabled]="busy()" (pressed)="cancelled.emit()"
          >Cancel</tal-button
        >
      }
    </form>
  `,
})
export class PersonFormComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** What the form starts with. */
  readonly person = input<Person | null>(null);
  readonly submitLabel = input.required<string>();
  readonly busy = input(false);
  readonly failure = input<AppError | null>(null);
  readonly cancellable = input(false);

  readonly saved = output<Person>();
  readonly cancelled = output<void>();

  protected readonly model = linkedSignal<PersonFields>(() => {
    const person = this.person();
    return { name: person?.fullName ?? '', age: person ? String(person.age) : '', phone: person?.phoneNumber ?? '' };
  });
  protected readonly fields: FieldTree<PersonFields> = form(this.model, (field) => {
    validate(field.name, ({ value }) => (value().trim() === '' ? { kind: 'blank', message: 'Please write your name.' } : undefined));
    validate(field.age, ({ value }) => {
      const age = value().trim();
      if (age === '') return { kind: 'blank', message: 'Please write your age.' };
      const isAge = /^\d+$/.test(age) && Number(age) > 0 && Number(age) <= MAX_AGE;
      return isAge ? undefined : { kind: 'age', message: 'Please write your age in whole years.' };
    });
    maxLength(field.name, MAX_NAME, { message: 'That is too long.' });
    maxLength(field.phone, MAX_PHONE, { message: 'That is too long.' });
  });

  protected write(field: keyof PersonFields, value: string): void {
    this.model.update((current) => ({ ...current, [field]: value }));
  }

  /** A field shows what is wrong only after the customer left it or pressed the button. */
  protected errorOf(field: FieldTree<string>): string | null {
    return field().touched() ? (field().errors()[0]?.message ?? null) : null;
  }

  /** The API doesn't say which of the three it refused, so nor does this. */
  protected wordsFor(error: AppError): string {
    return error.code === AppErrorCode.InvalidCustomerProfile ? 'Please check your name, age and phone number.' : adviceFor(error);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;

    for (const field of [this.fields.name, this.fields.age, this.fields.phone]) field().markAsTouched();
    if (this.fields().invalid()) {
      afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
        injector: this.injector,
      });
      return;
    }

    const { name, age, phone } = this.model();
    this.saved.emit({ fullName: name.trim(), age: Number(age), phoneNumber: phone.trim() || null });
  }
}
