import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, Signal, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, validate } from '@angular/forms/signals';

import {
  CancelOrderRequest,
  CancellationActor,
  CustomerOrderStatus,
  FulfillmentReasonCode,
  OrderDetailResponse,
} from '@talabat/api-customer';
import { ButtonComponent } from '@talabat/shared-ui';

import { orderHeadline } from '../../../core/orders/order-headline';
import { orderStage } from '../../../core/orders/order-stage';

/**
 * What came out of one attempt to cancel:
 * - `cancelled`: it is cancelled.
 * - `too-late`: the server said that the kitchen had answered before.
 * - `conflict`: something else changed the order at the same moment.
 * - `not-yet`: no answer came, and the order read again is still waiting.
 * - `unknown`: no answer came, and the order couldn't be read either.
 * - `refused`: the server said no for another reason.
 */
export type CancelOrderOutcome = 'cancelled' | 'too-late' | 'conflict' | 'not-yet' | 'unknown' | 'refused';

export interface CancelOrderDialogData {
  /** The order as the page knows it. Polling keeps it up to date while the sheet is open. */
  readonly order: Signal<OrderDetailResponse | null>;
  /** Sends the request, and reads the order again where the outcome asks for it. */
  readonly submit: (request: CancelOrderRequest) => Promise<CancelOrderOutcome>;
}

/** The longest note the API takes. */
const NOTE_MAX = 500;

const REASONS = [
  { value: FulfillmentReasonCode.ChangedMind, label: 'I changed my mind', hint: null },
  { value: FulfillmentReasonCode.OrderedByMistake, label: 'I ordered by mistake', hint: null },
  { value: FulfillmentReasonCode.Other, label: 'Another reason', hint: 'Needs a short note' },
] as const;

interface CancelModel {
  reason: (typeof REASONS)[number]['value'];
  note: string;
}

/** What the customer can do after an attempt that didn't cancel the order. */
const TRY_AGAIN: Readonly<Partial<Record<CancelOrderOutcome, string>>> = {
  conflict: 'Your order changed at the same moment. Please try again.',
  'not-yet': 'It isn’t cancelled yet. Please try again.',
  unknown: 'We don’t know yet if it was cancelled. We keep checking.',
};

/** "Cancel this order?" (board 62): one question with a reason, while the kitchen hasn't answered (specs/008, D12). */
@Component({
  selector: 'tal-cancel-order-dialog',
  imports: [ButtonComponent, FormField],
  template: `
    <div class="px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pt-6">
      <span class="mx-auto mb-4 block h-1.5 w-11 rounded-full bg-line md:hidden" aria-hidden="true"></span>
      <h2 class="tal-display text-[1.8125rem]">Cancel this order?</h2>
      <p class="mt-1.5 text-muted-ink">You haven’t paid anything.</p>

      <form class="mt-4" novalidate (submit)="$event.preventDefault(); confirm()">
        <fieldset class="m-0 min-w-0 border-0 p-0" [disabled]="submitting() || tooLate()">
          <legend class="tal-visually-hidden">Why?</legend>
          <div class="grid gap-3">
            @for (reason of reasons; track reason.value) {
              <label
                class="flex min-h-17 cursor-pointer items-center gap-3 rounded-tal-md border-[1.5px] border-edge px-4 py-2 has-checked:border-ink has-checked:ring-1 has-checked:ring-ink"
              >
                <input
                  type="radio"
                  class="size-5.5 flex-none accent-ink"
                  [value]="reason.value"
                  [formField]="cancelForm.reason"
                />
                <span class="min-w-0">
                  <span class="block font-semibold">{{ reason.label }}&ngsp;</span>
                  @if (reason.hint) {
                    <span class="block text-[0.8125rem] text-muted-ink">{{ reason.hint }}</span>
                  }
                </span>
              </label>
            }
          </div>

          @if (otherSelected()) {
            <label class="mt-3 block text-sm font-semibold" for="cancel-note">What happened?</label>
            <textarea
              id="cancel-note"
              rows="3"
              class="tal-input mt-1 w-full py-3"
              [attr.aria-describedby]="showNoteError() ? 'cancel-note-count cancel-note-error' : 'cancel-note-count'"
              [formField]="cancelForm.note"
              [attr.aria-invalid]="showNoteError() ? 'true' : null"
            ></textarea>
            <p id="cancel-note-count" class="mt-1 text-end text-xs text-muted-ink">{{ noteLength() }}/{{ noteMax }}</p>
            @if (showNoteError()) {
              <p id="cancel-note-error" class="mt-1 text-sm text-hibiscus" role="alert">{{ noteError() }}</p>
            }
          }
        </fieldset>

        <div role="status">
          @if (news(); as words) {
            <p class="mt-4 rounded-tal-md bg-saffron-tint px-4 py-3 font-semibold break-words">{{ words }}</p>
          }
        </div>
        @if (outcome() === 'refused' && !tooLate()) {
          <p class="mt-4 text-sm text-hibiscus" role="alert">We couldn’t cancel your order. Please try again.</p>
        }

        <div class="mt-5 grid gap-3">
          <tal-button
            class="tal-button--fluid"
            type="submit"
            size="lg"
            variant="destructive"
            [busy]="submitting()"
            [disabled]="tooLate()"
            >Cancel the order</tal-button
          >
          <tal-button
            class="tal-button--fluid"
            data-autofocus
            size="lg"
            variant="secondary"
            (pressed)="keep()"
            >{{ tooLate() ? 'Close' : 'Keep it' }}</tal-button
          >
        </div>
      </form>
    </div>
  `,
})
export class CancelOrderDialogComponent {
  private readonly dialogRef = inject<DialogRef<void>>(DialogRef);
  private readonly data = inject<CancelOrderDialogData>(DIALOG_DATA);

  protected readonly reasons = REASONS;
  protected readonly noteMax = NOTE_MAX;

  private readonly model = signal<CancelModel>({ reason: FulfillmentReasonCode.ChangedMind, note: '' });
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
  protected readonly outcome = signal<CancelOrderOutcome | null>(null);

  /** The order as it was when the outcome came. A later one tells more than "we don't know". */
  private readonly orderAtOutcome = signal<unknown>(null);

  protected readonly otherSelected = computed(() => this.model().reason === FulfillmentReasonCode.Other);
  protected readonly noteLength = computed(() => this.model().note.length);
  protected readonly noteError = computed(() => this.cancelForm.note().errors()[0]?.message ?? '');
  protected readonly showNoteError = computed(
    () => this.otherSelected() && this.cancelForm.note().invalid() && (this.attempted() || this.noteLength() > NOTE_MAX),
  );

  /** The kitchen or somebody else was faster: it stands in the order, or the server said so. */
  protected readonly tooLate = computed(
    () => this.data.order()?.status !== CustomerOrderStatus.Placed || this.outcome() === 'too-late',
  );
  protected readonly news = computed(() => {
    if (this.submitting()) return null;
    if (this.tooLate()) return this.whyTooLate();
    const isReadSince = this.outcome() === 'unknown' && this.data.order() !== this.orderAtOutcome();
    const outcome = isReadSince ? 'not-yet' : this.outcome();
    return (outcome && TRY_AGAIN[outcome]) ?? null;
  });

  private whyTooLate(): string {
    const order = this.data.order();
    if (order === null) return 'You can’t cancel this order any more.';
    const stage = orderStage(order);
    if (stage.isOver) {
      return order.cancelledBy === CancellationActor.Customer
        ? `${orderHeadline(order)}.`
        : `${orderHeadline(order)}, so there is nothing left to cancel.`;
    }
    const answer = stage.segments > 0 ? 'said yes' : 'answered';
    return `${order.restaurantName} already ${answer}, so you can’t cancel any more.`;
  }

  protected keep(): void {
    this.dialogRef.close();
  }

  protected async confirm(): Promise<void> {
    if (this.submitting() || this.tooLate()) return;
    this.attempted.set(true);
    if (this.otherSelected() && this.cancelForm.note().invalid()) return;

    const { reason, note } = this.model();
    this.outcome.set(null);
    this.submitting.set(true);
    const outcome = await this.data.submit({
      reasonCode: reason,
      note: reason === FulfillmentReasonCode.Other ? note.trim() : null,
    });
    if (outcome === 'cancelled') {
      this.dialogRef.close();
      return;
    }
    this.orderAtOutcome.set(this.data.order());
    this.outcome.set(outcome);
    this.submitting.set(false);
  }
}
