import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, Signal, signal } from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';

import { CancelOrderRequest, CustomerOrderStatus, FulfillmentReasonCode } from '@talabat/api-customer';
import { ButtonComponent } from '@talabat/shared-ui';

/** What the page reports back after one cancel attempt (spec D15). */
export type CancelOrderOutcome = 'cancelled' | 'refetched' | 'failed';

export interface CancelOrderDialogData {
  /** The live *Customer Order Status*; polling keeps updating it while the dialog is open. */
  readonly status: Signal<CustomerOrderStatus | null>;
  /** Sends the cancel request and refetches as the outcome requires. */
  readonly submit: (request: CancelOrderRequest) => Promise<CancelOrderOutcome>;
}

const NOTE_MAX = 500;
/** The "Prefer not to say" choice: a UI-only value, sent as `reasonCode: null` (spec D15). */
export const NO_REASON = 'none';

interface CancelModel {
  reason: ReasonChoice;
  note: string;
}

const REASONS = [
  { value: NO_REASON, label: 'Prefer not to say' },
  { value: FulfillmentReasonCode.ChangedMind, label: 'I changed my mind' },
  { value: FulfillmentReasonCode.OrderedByMistake, label: 'I ordered by mistake' },
  { value: FulfillmentReasonCode.Other, label: 'Other' },
] as const;

type ReasonChoice = (typeof REASONS)[number]['value'];

/**
 * Customer cancel while `Placed` (spec D15): an optional *Reason Code*, a note required for
 * `Other`, and confirm disabled once the live status leaves `Placed`.
 */
@Component({
  selector: 'tal-cancel-order-dialog',
  imports: [ButtonComponent, FormField],
  template: `
    <div class="tal-dialog-card" data-testid="cancel-order-dialog">
      <h2 class="font-display text-xl font-semibold text-ink">Cancel this order?</h2>
      <p class="mt-2 text-sm text-muted-ink">You can cancel until the restaurant accepts your order.</p>

      <form class="mt-4" novalidate (submit)="$event.preventDefault(); confirm()">
        <fieldset class="m-0 border-0 p-0" [disabled]="submitting() || !placed()">
          <legend class="mb-2 text-sm font-semibold text-ink">Reason (optional)</legend>
          @for (reason of reasons; track reason.value) {
            <label class="flex min-h-(--tal-touch-target) cursor-pointer items-center gap-3 text-sm text-ink">
              <input
                type="radio"
                class="size-5 accent-action"
                [value]="reason.value"
                [formField]="cancelForm.reason"
              />
              {{ reason.label }}
            </label>
          }

          @if (otherSelected()) {
            <label class="mt-2 block text-sm font-medium text-ink" for="cancel-note">Tell us more</label>
            <textarea
              id="cancel-note"
              rows="3"
              class="tal-input mt-1 w-full"
              aria-describedby="cancel-note-count"
              [formField]="cancelForm.note"
              [attr.aria-invalid]="showNoteError() ? 'true' : null"
            ></textarea>
            <p id="cancel-note-count" class="mt-1 text-end text-xs text-muted-ink" aria-live="polite">
              {{ noteLength() }}/{{ noteMax }}
            </p>
            @if (showNoteError()) {
              <p class="mt-1 text-sm text-clay-ink" role="alert">{{ noteError() }}</p>
            }
          }
        </fieldset>

        @if (!placed()) {
          <p class="mt-3 rounded-tal-md bg-sand px-3 py-2 text-sm text-ink" role="status">
            The restaurant already accepted your order — it can't be cancelled now
          </p>
        }
        @if (retryHint() && placed()) {
          <p class="mt-3 text-sm text-ink" role="status">Your order changed while you were cancelling. Please try again.</p>
        }
        @if (failed()) {
          <p class="mt-3 text-sm text-clay-ink" role="alert">We couldn't cancel your order. Please try again.</p>
        }

        <div class="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <tal-button data-testid="cancel-keep" data-autofocus variant="secondary" (pressed)="keepOrder()">
            Keep order
          </tal-button>
          <tal-button
            data-testid="cancel-confirm"
            type="submit"
            variant="destructive"
            [busy]="submitting()"
            [disabled]="!placed()"
          >
            Cancel order
          </tal-button>
        </div>
      </form>
    </div>
  `,
})
export class CancelOrderDialogComponent {
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly data = inject<CancelOrderDialogData>(DIALOG_DATA);

  protected readonly reasons = REASONS;
  protected readonly noteMax = NOTE_MAX;

  private readonly model = signal<CancelModel>({ reason: NO_REASON, note: '' });
  protected readonly cancelForm = form(this.model, (path) => {
    validate(path.note, ({ value, valueOf }) =>
      valueOf(path.reason) === FulfillmentReasonCode.Other && value().trim() === ''
        ? { kind: 'note-required', message: 'Tell us why you are cancelling.' }
        : undefined,
    );
    maxLength(path.note, NOTE_MAX, { message: `Keep the note under ${NOTE_MAX} characters.` });
  });

  private readonly attempted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly failed = signal(false);
  /** A 409 refetch found the order still `Placed`: tell the customer the retry is theirs to make. */
  protected readonly retryHint = signal(false);

  protected readonly placed = computed(() => this.data.status() === CustomerOrderStatus.Placed);
  protected readonly otherSelected = computed(() => this.model().reason === FulfillmentReasonCode.Other);
  protected readonly noteLength = computed(() => this.model().note.length);
  protected readonly noteError = computed(() => this.cancelForm.note().errors()[0]?.message ?? '');
  protected readonly showNoteError = computed(
    () => this.otherSelected() && this.cancelForm.note().invalid() && (this.attempted() || this.noteLength() > NOTE_MAX),
  );

  protected keepOrder(): void {
    this.dialogRef.close(false);
  }

  protected async confirm(): Promise<void> {
    if (this.submitting() || !this.placed()) return;
    this.attempted.set(true);
    if (this.otherSelected() && this.cancelForm.note().invalid()) return;

    const { reason, note } = this.model();
    const request: CancelOrderRequest =
      reason === NO_REASON
        ? { reasonCode: null, note: null }
        : { reasonCode: reason, note: reason === FulfillmentReasonCode.Other ? note.trim() : null };

    this.failed.set(false);
    this.retryHint.set(false);
    this.submitting.set(true);
    const outcome = await this.data.submit(request);
    this.submitting.set(false);

    if (outcome === 'cancelled') {
      this.dialogRef.close(true);
    } else if (outcome === 'failed') {
      this.failed.set(true);
    } else {
      this.retryHint.set(true);
    }
    // 'refetched': the fresh status decides — still Placed lets the customer retry, otherwise the
    // "already accepted" message shows and confirm stays disabled.
  }
}
