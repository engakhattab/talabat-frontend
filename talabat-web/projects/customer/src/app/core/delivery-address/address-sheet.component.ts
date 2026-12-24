import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { FieldTree, form, maxLength, required, validate } from '@angular/forms/signals';
import { ButtonComponent, InputComponent } from '@talabat/shared-ui';

import { AppErrorCode, isAppError } from '../errors/app-error';
import { adviceFor } from '../errors/error-advice';
import { ProfileStore } from '../profile/profile.store';
import { doorOf, placeOf } from './address-copy';
import { AddressSheetPurpose } from './address-sheet.service';
import { DeliveryAddressStore, Door } from './delivery-address.store';

/** The longest the API takes. */
const MAX_STREET = 300;
const MAX_CITY = 120;
const MAX_SHORT = 50;

interface DoorForm {
  street: string;
  buildingNumber: string;
  floor: string;
  city: string;
  phone: string;
}

/**
 * "Where to, this time?" with the saved addresses, and "Where’s your door?" for a new one (board 61). Without a saved
 * address it starts with the second. Whatever is chosen here is for this order only; the default changes in "You". "You"
 * opens the form alone, to save one more address: that chooses nothing and asks for no phone, which "You" has itself.
 */
@Component({
  selector: 'tal-address-sheet',
  imports: [ButtonComponent, InputComponent],
  template: `
    <div class="px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pt-6">
      <span class="mx-auto mb-4 block h-1.5 w-11 rounded-full bg-line md:hidden" aria-hidden="true"></span>
      @if (writing()) {
        <form (submit)="save($event)" novalidate>
          <h2 tabindex="-1" class="tal-display text-[1.625rem] outline-none">{{ forOrder ? 'Where’s your door?' : 'Add an address' }}</h2>
          <div class="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-3.5">
            <tal-input
              class="col-span-2"
              inputId="door-street"
              label="Street"
              autocomplete="address-line1"
              required
              [value]="model().street"
              [error]="errorOf(door.street)"
              (valueChange)="write('street', $event)"
              (blurred)="door.street().markAsTouched()"
            />
            <tal-input
              class="min-w-0"
              inputId="door-building"
              label="Building"
              required
              [value]="model().buildingNumber"
              [error]="errorOf(door.buildingNumber)"
              (valueChange)="write('buildingNumber', $event)"
              (blurred)="door.buildingNumber().markAsTouched()"
            />
            <tal-input
              class="min-w-0"
              inputId="door-floor"
              label="Floor (optional)"
              [value]="model().floor"
              [error]="errorOf(door.floor)"
              (valueChange)="write('floor', $event)"
              (blurred)="door.floor().markAsTouched()"
            />
            <tal-input
              class="col-span-2"
              inputId="door-city"
              label="City"
              autocomplete="address-level2"
              required
              [value]="model().city"
              [error]="errorOf(door.city)"
              (valueChange)="write('city', $event)"
              (blurred)="door.city().markAsTouched()"
            />
            @if (asksPhone) {
              <tal-input
                class="col-span-2"
                inputId="door-phone"
                label="Phone (optional)"
                type="tel"
                autocomplete="tel"
                hint="So your agent can call you."
                [value]="model().phone"
                [error]="phoneError() ?? errorOf(door.phone)"
                (valueChange)="write('phone', $event)"
                (blurred)="door.phone().markAsTouched()"
              />
            }
          </div>
          <div role="alert">
            @if (failure(); as words) {
              <p class="mt-4 rounded-tal-md bg-hibiscus-tint px-4 py-3 text-hibiscus">
                <b class="block font-semibold">We couldn’t save your address</b>
                <span class="text-[0.8125rem]">{{ words }}</span>
              </p>
            }
          </div>
          <tal-button class="tal-button--fluid mt-4" size="lg" type="submit" [busy]="saving()">{{
            forOrder ? 'Save and deliver here' : 'Save address'
          }}</tal-button>
          @if (!forOrder) {
            <tal-button class="tal-button--fluid mt-2" size="lg" variant="ghost" [disabled]="saving()" (pressed)="cancel()">Cancel</tal-button>
          }
        </form>
      } @else {
        <form (submit)="deliverHere($event)" novalidate>
          <h2 tabindex="-1" class="tal-display text-[1.625rem] outline-none">Where to, this time?</h2>
          <p class="mt-1 text-muted-ink">Only for this order. Your default stays the same.</p>
          <fieldset class="m-0 mt-3.5 grid min-w-0 gap-2.5 border-0 p-0">
            <legend class="tal-visually-hidden">Your addresses</legend>
            @for (address of store.addresses(); track address.id) {
              <label
                class="flex min-h-16 cursor-pointer items-center gap-3 rounded-tal-md px-4 py-2.5 ring-inset has-focus-visible:shadow-(--tal-focus-ring)"
                [class]="address.id === pickedId() ? 'ring-[2.5px] ring-ink' : 'ring-[1.5px] ring-edge hover:bg-soft'"
              >
                <input
                  class="size-5.5 flex-none accent-ink"
                  type="radio"
                  name="door"
                  [value]="address.id"
                  [checked]="address.id === pickedId()"
                  (change)="pickedId.set(address.id)"
                />
                <span class="min-w-0 flex-1 break-words">
                  <b class="block font-semibold"><bdi>{{ doorOf(address) }}</bdi></b>
                  <span class="text-[0.8125rem] text-muted-ink"><bdi>{{ placeOf(address) }}</bdi></span>
                </span>
                @if (address.isDefault) {
                  <span class="flex-none rounded-tal-xs bg-soft px-2.5 py-1 text-[0.8125rem] font-semibold text-muted-ink">Default</span>
                }
              </label>
            }
          </fieldset>
          <button
            type="button"
            class="mt-2 inline-flex min-h-(--tal-touch-target) items-center gap-2 rounded-tal-sm px-1 font-semibold text-hibiscus hover:underline"
            (click)="writeNew()"
          >
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14"></path>
            </svg>
            Add an address
          </button>
          <tal-button class="tal-button--fluid mt-2" size="lg" type="submit">Deliver here</tal-button>
        </form>
      }
    </div>
  `,
})
export class AddressSheetComponent {
  protected readonly store = inject(DeliveryAddressStore);
  private readonly profile = inject(ProfileStore);
  private readonly dialogRef = inject<DialogRef<Door>>(DialogRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly doorOf = doorOf;
  protected readonly placeOf = placeOf;

  protected readonly forOrder = inject<AddressSheetPurpose>(DIALOG_DATA) === 'order';
  protected readonly writing = signal(!this.forOrder || this.store.addresses().length === 0);
  protected readonly pickedId = signal(this.store.selected()?.id ?? null);
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly phoneError = signal<string | null>(null);

  private readonly savedPhone = this.profile.profile()?.phoneNumber ?? '';
  /** With the first address the number can still be checked; later it is only asked for while there is none. */
  protected readonly asksPhone = this.forOrder && (this.writing() || this.savedPhone === '');

  protected readonly model = signal<DoorForm>({ street: '', buildingNumber: '', floor: '', city: '', phone: this.savedPhone });
  protected readonly door: FieldTree<DoorForm> = form(this.model, (field) => {
    required(field.street, { message: 'Please write the street.' });
    required(field.buildingNumber, { message: 'Please write the building.' });
    required(field.city, { message: 'Please write the city.' });
    for (const [part, message] of [
      [field.street, 'Please write the street.'],
      [field.buildingNumber, 'Please write the building.'],
      [field.city, 'Please write the city.'],
    ] as const) {
      validate(part, ({ value }) => (value().trim() === '' ? { kind: 'blank', message } : undefined));
    }
    maxLength(field.street, MAX_STREET, { message: 'That is too long.' });
    maxLength(field.city, MAX_CITY, { message: 'That is too long.' });
    for (const part of [field.buildingNumber, field.floor, field.phone]) {
      maxLength(part, MAX_SHORT, { message: 'That is too long.' });
    }
  });
  private readonly written = computed(() => {
    const { street, buildingNumber, floor, city } = this.model();
    return { street: street.trim(), buildingNumber: buildingNumber.trim(), floor: floor.trim() || null, city: city.trim() };
  });

  protected write(field: keyof DoorForm, value: string): void {
    this.model.update((current) => ({ ...current, [field]: value }));
    if (field === 'phone') this.phoneError.set(null);
  }

  /** A field shows what is wrong only after the customer left it or pressed the button. */
  protected errorOf(field: FieldTree<string>): string | null {
    return field().touched() ? (field().errors()[0]?.message ?? null) : null;
  }

  protected writeNew(): void {
    this.writing.set(true);
    this.focusSoon('h2');
  }

  protected deliverHere(event: Event): void {
    event.preventDefault();
    const id = this.pickedId();
    if (id !== null) this.store.choose(id);
    this.dialogRef.close();
  }

  protected cancel(): void {
    this.dialogRef.close();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;

    this.failure.set(null);
    for (const field of [this.door.street, this.door.buildingNumber, this.door.floor, this.door.city, this.door.phone]) {
      field().markAsTouched();
    }
    if (this.door().invalid()) {
      this.focusSoon('[aria-invalid="true"]');
      return;
    }

    // Closing now would leave the customer without a word about what was saved.
    this.saving.set(true);
    this.dialogRef.disableClose = true;
    try {
      // The phone goes first: it can be said twice without harm, an address cannot.
      if (this.asksPhone && !(await this.savePhone())) return;
      if (this.forOrder) await this.store.saveAndChoose(this.written());
      else await this.store.save(this.written());
      this.dialogRef.close(this.written());
    } catch (error: unknown) {
      this.failure.set(adviceFor(isAppError(error) ? error : null));
    } finally {
      this.saving.set(false);
      this.dialogRef.disableClose = false;
    }
  }

  private async savePhone(): Promise<boolean> {
    try {
      await this.store.savePhone(this.model().phone.trim() || null);
      return true;
    } catch (error: unknown) {
      if (!isAppError(error) || error.code !== AppErrorCode.InvalidCustomerProfile) throw error;
      this.phoneError.set('Please check this phone number.');
      this.focusSoon('#door-phone');
      return false;
    }
  }

  private focusSoon(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}
