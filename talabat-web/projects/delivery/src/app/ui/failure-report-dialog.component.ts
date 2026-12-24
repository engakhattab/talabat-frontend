import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, validate } from '@angular/forms/signals';
import { FulfillmentReasonCode } from '@talabat/api-delivery';
import { ButtonComponent } from '@talabat/shared-ui';

import { capitalized } from './capitalized';
import { FailureReportDialogData } from './failure-report-dialog-data';

/** The note limit of backend rule BR-FUL-009 (`FulfillmentReasons.MaxNoteLength`). */
const NOTE_MAX = 500;

/** The agent's failure reasons only (design D8, backend `FulfillmentReasons.DeliveryFail`), in words. */
const REASONS = [
  { value: 'CustomerUnreachable', label: 'Nobody answers', hint: null },
  { value: 'WrongAddress', label: 'The address is wrong', hint: null },
  { value: 'CustomerRefused', label: 'They don’t want it', hint: null },
  { value: 'Other', label: 'Another reason', hint: 'Needs a short note' },
] as const satisfies readonly { value: FulfillmentReasonCode; label: string; hint: string | null }[];

type AgentReason = (typeof REASONS)[number]['value'];

interface ReportModel {
  reason: AgentReason | '';
  note: string;
}

/**
 * Reports a *Delivery Failure* after pickup (design D8, D17, user stories 46–49). Exactly the four agent reason codes,
 * none preselected; the note is required for `Other` and at most 500 characters. These checks only spare a round
 * trip: the backend stays authoritative, and when it refuses the report the dialog stays open with the chosen reason
 * and the typed note kept. A Delivery-only composition, so it lives in the app's `ui`.
 */
@Component({
  selector: 'tal-failure-report-dialog',
  imports: [ButtonComponent, FormField],
  template: `
    <div class="tal-dialog-card" data-testid="failure-dialog">
      <h2 class="tal-ops-title">Why can’t you deliver #{{ data.orderId }}?</h2>
      <p class="mb-0 mt-2 text-muted-ink">
        This ends the order.
        {{ otherSelected() ? customer + ' doesn’t see your note.' : customer + ' sees the reason.' }}
      </p>

      <form class="mt-4" novalidate (submit)="$event.preventDefault(); send()">
        <fieldset class="m-0 flex flex-col gap-3 border-0 p-0" [disabled]="submitting()">
          <legend class="sr-only">Reason</legend>
          @for (reason of reasons; track reason.value) {
            <label class="tal-ops-choice">
              <input type="radio" class="size-6 shrink-0 accent-action" [value]="reason.value" [formField]="reportForm.reason" />
              <span>
                <span class="block font-semibold">{{ reason.label }}</span>
                @if (reason.hint) {
                  <span class="block text-sm text-muted-ink">{{ reason.hint }}</span>
                }
              </span>
            </label>
          }

          @if (reasonChosen()) {
            <div>
              <label class="block font-semibold" for="failure-note">
                Note {{ otherSelected() ? '(required)' : '(optional)' }}
              </label>
              <textarea
                id="failure-note"
                rows="2"
                class="tal-input mt-1 w-full"
                aria-describedby="failure-message failure-note-count"
                [formField]="reportForm.note"
                [attr.aria-invalid]="showError() && noteInvalid() ? 'true' : null"
              ></textarea>
              <p id="failure-note-count" class="m-0 mt-1 text-end text-sm text-muted-ink">{{ noteLength() }}/{{ noteMax }}</p>
            </div>
          }
        </fieldset>

        @if (message(); as text) {
          <p id="failure-message" class="mt-3 font-semibold text-hibiscus" role="alert">{{ text }}</p>
        }

        <div class="mt-5 flex flex-col gap-3">
          <tal-button class="tal-button--fluid" type="submit" variant="destructive" [busy]="submitting()">End order #{{ data.orderId }}</tal-button>
          <tal-button class="tal-button--fluid" variant="secondary" [disabled]="submitting()" (pressed)="cancel()">Go back</tal-button>
        </div>
      </form>
    </div>
  `,
})
export class FailureReportDialogComponent {
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<FailureReportDialogData>(DIALOG_DATA);

  protected readonly customer = capitalized(this.data.customer);
  protected readonly reasons = REASONS;
  protected readonly noteMax = NOTE_MAX;

  private readonly model = signal<ReportModel>({ reason: '', note: '' });
  protected readonly reportForm = form(this.model, (path) => {
    validate(path.reason, ({ value }) =>
      value() === '' ? { kind: 'reason-required', message: 'Choose a reason.' } : undefined,
    );
    validate(path.note, ({ value, valueOf }) => {
      if (valueOf(path.reason) === 'Other' && value().trim() === '') {
        return { kind: 'note-required', message: 'Write a short note about what happened.' };
      }
      return value().trim().length > NOTE_MAX
        ? { kind: 'note-too-long', message: `Keep the note to ${NOTE_MAX} characters.` }
        : undefined;
    });
  });

  private readonly attempted = signal(false);
  private readonly serverMessage = signal('');
  protected readonly submitting = signal(false);

  /** The note appears once there is something to add it to. */
  protected readonly reasonChosen = computed(() => this.model().reason !== '');
  protected readonly otherSelected = computed(() => this.model().reason === 'Other');
  protected readonly noteLength = computed(() => this.model().note.length);
  protected readonly noteInvalid = computed(() => this.reportForm.note().invalid());
  protected readonly showError = computed(() => this.attempted() || this.noteLength() > NOTE_MAX);
  /** The first local problem once the agent tried to send (or the note is too long), else the server's answer. */
  protected readonly message = computed(() => {
    if (this.showError()) {
      const local = this.reportForm.reason().errors()[0] ?? this.reportForm.note().errors()[0];
      if (local !== undefined) return local.message ?? '';
    }
    return this.serverMessage();
  });

  protected cancel(): void {
    this.dialogRef.close(false);
  }

  protected async send(): Promise<void> {
    if (this.submitting()) return;
    this.attempted.set(true);
    this.serverMessage.set('');
    const { reason, note } = this.model();
    if (reason === '' || this.reportForm().invalid()) return;

    const trimmed = note.trim();
    this.submitting.set(true);
    // Escape or a tap outside would hide a refusal, and the agent's words with it.
    this.dialogRef.disableClose = true;
    const outcome = await this.data.submit({ reasonCode: reason, note: trimmed === '' ? null : trimmed });
    this.submitting.set(false);
    this.dialogRef.disableClose = false;

    if (outcome.kind === 'close') {
      this.dialogRef.close(true);
    } else {
      this.attempted.set(false);
      this.serverMessage.set(outcome.message);
    }
  }
}
