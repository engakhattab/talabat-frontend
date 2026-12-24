import { Component, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal } from '@angular/core';
import { AddressResponse } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, DialogService, EmptyStateComponent, ErrorStateComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { doorOf } from '../../../core/delivery-address/address-copy';
import { AddressSheetService } from '../../../core/delivery-address/address-sheet.service';
import { Door } from '../../../core/delivery-address/delivery-address.store';
import { AppError, asAppError } from '../../../core/errors/app-error';
import { adviceFor } from '../../../core/errors/error-advice';
import { ProfileStore } from '../../../core/profile/profile.store';
import { injectWideLayout } from '../../../core/viewport/wide-layout';
import { Person, PersonFormComponent } from '../../../ui/person-form.component';
import { SignOutButtonComponent } from '../../../ui/sign-out-button.component';
import { SignedOutComponent } from '../../../ui/signed-out.component';
import { AddressCardComponent } from '../components/address-card.component';
import { RemoveAddressDialogComponent } from '../components/remove-address-dialog.component';

interface Failure {
  readonly title: string;
  readonly advice: string;
}

/** "You" (board 63): the name and phone, the addresses, and the way out. Settings that don't exist aren't listed. */
@Component({
  selector: 'tal-profile-page',
  imports: [
    AddressCardComponent,
    ButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PersonFormComponent,
    SignOutButtonComponent,
    SignedOutComponent,
  ],
  template: `
    <div class="mx-auto w-full max-w-2xl">
      @if (profile(); as person) {
        @if (editing(); as start) {
          <h1 class="tal-display m-0 mb-4 text-[2.125rem]">About you</h1>
          <tal-person-form
            submitLabel="Save"
            [cancellable]="true"
            [person]="start"
            [busy]="saving()"
            [failure]="saveFailure()"
            (saved)="save($event)"
            (cancelled)="stopEditing()"
          />
        } @else {
          <div class="flex items-center gap-4">
            <span
              class="tal-display grid size-18 flex-none place-items-center rounded-full bg-saffron text-[1.75rem] text-ink"
              aria-hidden="true"
              >{{ initial() }}</span
            >
            <div class="min-w-0 flex-1">
              <h1 class="tal-display m-0 text-[1.8125rem] break-words"><bdi>{{ person.fullName }}</bdi></h1>
              <p class="m-0 break-words text-muted-ink">
                @if (person.phoneNumber) {
                  <bdi>{{ person.phoneNumber }}</bdi>
                } @else {
                  No phone number yet
                }
              </p>
            </div>
            <button
              type="button"
              class="min-h-11 min-w-11 flex-none rounded-tal-sm font-semibold text-hibiscus hover:underline"
              data-focus="edit"
              (click)="startEditing()"
            >
              Edit
            </button>
          </div>
        }

        <section class="mt-8" aria-labelledby="your-addresses">
          <h2 id="your-addresses" tabindex="-1" class="tal-display m-0 text-[1.5rem] outline-none">Your addresses</h2>
          <div role="alert">
            @if (addressFailure(); as failure) {
              <p class="mt-3 mb-0 rounded-tal-md bg-hibiscus-tint px-4 py-3 text-hibiscus">
                <b class="block font-semibold">{{ failure.title }}</b>
                <span class="text-[0.8125rem]">{{ failure.advice }}</span>
              </p>
            }
          </div>
          @if (person.addresses.length > 0) {
            @if (!hasDefault()) {
              <p class="mt-2 mb-0 text-muted-ink">You have no default now. Pick the one you use most.</p>
            }
            <ul class="m-0 mt-3 grid list-none gap-3 p-0" role="list" aria-label="Your addresses">
              @for (address of person.addresses; track address.id) {
                <li tabindex="-1" class="outline-none" [attr.data-focus]="'address-' + address.id">
                  <tal-address-card
                    [address]="address"
                    [busy]="addressBusy()"
                    (makeDefault)="makeDefault(address)"
                    (remove)="remove(address)"
                  />
                </li>
              }
            </ul>
            <tal-button class="tal-button--fluid mt-3" size="lg" variant="secondary" [disabled]="addressBusy()" (pressed)="addAddress()">
              <span class="inline-flex items-center gap-2.5">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14"></path>
                </svg>
                Add an address
              </span>
            </tal-button>
          } @else {
            <tal-empty-state
              title="No address yet"
              description="Tell us where your door is, and dinner can find it."
              actionLabel="Add an address"
              (action)="addAddress()"
            />
          }
        </section>

        <div class="mt-8 border-t border-line pt-3">
          <tal-sign-out-button />
        </div>
        <p class="tal-visually-hidden" role="status">{{ news() }}</p>
      } @else if (!signedIn()) {
        <tal-signed-out />
      } @else if (store.canRetry()) {
        <tal-error-state title="We couldn’t open your account" [description]="adviceFor(store.error())" (retry)="retry()" />
      } @else {
        <p class="tal-visually-hidden" role="status">Loading your account</p>
        <div class="flex items-center gap-4" aria-hidden="true">
          <span class="size-18 flex-none rounded-full bg-soft"></span>
          <span class="grid flex-1 gap-2">
            <span class="h-6 w-1/2 rounded-tal-xs bg-soft"></span>
            <span class="h-4 w-1/3 rounded-tal-xs bg-soft"></span>
          </span>
        </div>
      }
    </div>
  `,
})
export class ProfilePage {
  private readonly auth = inject(AuthStore);
  protected readonly store = inject(ProfileStore);
  private readonly sheet = inject(AddressSheetService);
  private readonly dialog = inject(DialogService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly isWide = injectWideLayout();

  protected readonly adviceFor = adviceFor;
  protected readonly profile = this.store.profile;
  protected readonly signedIn = computed(() => this.auth.isAuthenticated());
  protected readonly initial = computed(() => Array.from(this.profile()?.fullName.trim() ?? '')[0]?.toUpperCase() ?? '');
  protected readonly hasDefault = computed(() => this.profile()?.addresses.some(({ isDefault }) => isDefault) ?? false);

  /** Everything below starts anew with every customer. */
  private readonly customer = computed(() => (this.auth.isAuthenticated() ? (this.auth.user()?.subject ?? null) : null));
  /** What the form started with, while it is open. */
  protected readonly editing = linkedSignal<string | null, Person | null>({ source: this.customer, computation: () => null });
  protected readonly saving = signal(false);
  protected readonly saveFailure = linkedSignal<string | null, AppError | null>({ source: this.customer, computation: () => null });
  protected readonly addressBusy = signal(false);
  protected readonly addressFailure = linkedSignal<string | null, Failure | null>({ source: this.customer, computation: () => null });
  /** The last thing that worked, for somebody who listens to the page. */
  protected readonly news = linkedSignal<string | null, string>({ source: this.customer, computation: () => '' });

  protected startEditing(): void {
    this.editing.set(this.profile());
    this.saveFailure.set(null);
    this.news.set('');
    this.focusSoon('#person-name');
  }

  protected stopEditing(): void {
    this.editing.set(null);
    this.focusSoon('[data-focus="edit"]');
  }

  protected async save(person: Person): Promise<void> {
    if (this.saving()) return;
    const customer = this.customer();
    this.saving.set(true);
    this.saveFailure.set(null);
    try {
      await this.store.updateProfile(person);
      if (customer !== this.customer()) return;
      this.news.set('Saved.');
      this.stopEditing();
    } catch (error: unknown) {
      if (customer === this.customer()) this.saveFailure.set(asAppError(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async addAddress(): Promise<void> {
    this.addressFailure.set(null);
    this.news.set('');
    const customer = this.customer();
    const door = await this.sheet.addToAddressBook();
    if (!door || customer !== this.customer()) return;
    this.news.set(`${doorOf(door)} is saved.`);
    this.focusSoon('#your-addresses');
  }

  protected async makeDefault(address: AddressResponse): Promise<void> {
    const worked = await this.change('We couldn’t change your default', () => this.store.setDefaultAddress(address.id));
    // The button is gone, or was switched off meanwhile: either way the keyboard goes on at this address.
    this.focusSoon(`[data-focus="address-${address.id}"]`);
    if (worked) this.news.set(`${doorOf(address)} is your default now.`);
  }

  protected async remove(address: AddressResponse): Promise<void> {
    if (this.addressBusy() || !(await this.confirmRemoval(address))) return;
    const worked = await this.change('We couldn’t remove that address', () => this.store.removeAddress(address.id));
    this.focusSoon(worked ? '#your-addresses' : `[data-focus="address-${address.id}"]`);
    if (worked) this.news.set(`${doorOf(address)} is gone.`);
  }

  protected retry(): void {
    void this.store.retry();
  }

  private async confirmRemoval(door: Door): Promise<boolean> {
    const config = { ariaLabel: 'Remove this address?', data: door };
    const question = this.isWide()
      ? this.dialog.openModal<boolean, Door, RemoveAddressDialogComponent>(RemoveAddressDialogComponent, { ...config, maxWidth: '27rem' })
      : this.dialog.openSheet<boolean, Door, RemoveAddressDialogComponent>(RemoveAddressDialogComponent, config);
    return (await firstValueFrom(question.closed, { defaultValue: false })) ?? false;
  }

  /** One change at a time. Whether it worked. */
  private async change(failureTitle: string, act: () => Promise<void>): Promise<boolean> {
    if (this.addressBusy()) return false;
    const customer = this.customer();
    this.addressBusy.set(true);
    this.addressFailure.set(null);
    this.news.set('');
    try {
      await act();
      return customer === this.customer();
    } catch (error: unknown) {
      if (customer === this.customer()) this.addressFailure.set({ title: failureTitle, advice: adviceFor(asAppError(error)) });
      return false;
    } finally {
      this.addressBusy.set(false);
    }
  }

  private focusSoon(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}
