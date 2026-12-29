import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { FormField, form, validate } from '@angular/forms/signals';
import { FulfillmentReasonCode } from '@talabat/api-owner';
import { ButtonComponent } from '@talabat/shared-ui';

import { ActiveOrdersStore } from '../../core/orders/active-orders.store';
import { AdaptiveDialog } from '../../core/windows/adaptive-dialog';
import { OvertakenDialogComponent } from './overtaken-dialog.component';
import { RanOutDishesComponent } from './ran-out-dishes.component';
import { NOTE_MAX, REFUSAL_PROBLEMS, REFUSAL_REASONS, RefusalRequest, refusalProblem, refusalWords } from './refusal-window';

interface RefusalModel {
  reason: FulfillmentReasonCode | '';
  note: string;
}

/**
 * "Can't take order 41?" and "Cancel order 35?" (boards 31 and 39, specs/009 D21, D22). It offers the reasons of its own
 * action only, with none chosen. The checks here only spare a round trip: the server decides, and a refusal keeps the
 * choice and the note. After "A dish ran out" the same window asks which one.
 */
@Component({
  selector: 'tal-refusal-dialog',
  imports: [ButtonComponent, FormField, RanOutDishesComponent],
  template: `
    <div class="tal-owner-dialog">
      @if (askWhichDish()) {
        <tal-ran-out-dishes [order]="request.order" [heading]="words.done" (finished)="close()" />
      } @else {
        <h2 class="tal-display m-0 text-2xl" tabindex="-1">{{ words.heading }}</h2>
        <p id="refusal-who-sees" class="mb-4 mt-1 text-muted-ink wrap-anywhere">{{ words.whoSees }}</p>

        <form novalidate (submit)="$event.preventDefault(); send()">
          <fieldset class="m-0 flex flex-col gap-3 border-0 p-0" aria-describedby="refusal-who-sees" [disabled]="sending()">
            <legend class="sr-only">Reason</legend>
            @for (reason of reasons; track reason.code) {
              <label class="choice">
                <input type="radio" class="size-6 shrink-0 accent-action" [value]="reason.code" [formField]="refusalForm.reason" />
                <span>
                  <span class="block font-semibold">{{ reason.label }}</span>
                  @if (reason.code === 'Other') {
                    <span class="block text-[0.8125rem] text-muted-ink">Needs a short note</span>
                  }
                </span>
              </label>
            }

            @if (model().reason !== '') {
              <div>
                <label class="block font-semibold" for="refusal-note">Note {{ noteNeeded() ? '(required)' : '(optional)' }}</label>
                <textarea
                  id="refusal-note"
                  rows="2"
                  class="tal-input mt-1.5"
                  aria-describedby="refusal-problem refusal-note-count"
                  [formField]="refusalForm.note"
                  [attr.aria-invalid]="showProblem() && refusalForm.note().invalid() ? 'true' : null"
                ></textarea>
                <p id="refusal-note-count" class="m-0 mt-1 text-end text-[0.8125rem] text-muted-ink">{{ model().note.length }}/{{ noteMax }}</p>
              </div>
            }
          </fieldset>

          @if (problem(); as problem) {
            <p id="refusal-problem" class="mb-0 mt-3 font-semibold text-hibiscus" role="alert">{{ problem }}</p>
          }

          <div class="mt-5 flex flex-wrap gap-3">
            <tal-button class="tal-button--fluid min-w-32 flex-1" size="lg" type="submit" variant="destructive" [busy]="sending()">{{ words.send }}</tal-button>
            <tal-button class="tal-button--fluid min-w-32 flex-1" size="lg" variant="secondary" [disabled]="sending()" (pressed)="close()">{{ words.leave }}</tal-button>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .choice {
      display: flex;
      min-block-size: 4rem;
      align-items: center;
      gap: 0.875rem;
      border: 1.5px solid var(--color-edge);
      border-radius: var(--radius-tal-md);
      padding: 0.5rem 1.125rem;
      cursor: pointer;
    }

    .choice:has(input:checked) {
      border-color: var(--color-ink);
      box-shadow: inset 0 0 0 1px var(--color-ink);
    }
  `,
})
export class RefusalDialogComponent {
  private readonly dialog = inject<DialogRef<void>>(DialogRef);
  private readonly dialogs = inject(AdaptiveDialog);
  private readonly store = inject(ActiveOrdersStore);
  protected readonly request = inject<RefusalRequest>(DIALOG_DATA);

  protected readonly words = refusalWords(this.request);
  protected readonly reasons = REFUSAL_REASONS[this.request.step];
  protected readonly noteMax = NOTE_MAX;

  protected readonly model = signal<RefusalModel>({ reason: '', note: '' });
  protected readonly refusalForm = form(this.model, (path) => {
    validate(path.reason, ({ value }) =>
      value() === '' ? { kind: 'reason-required', message: REFUSAL_PROBLEMS.noReason } : undefined,
    );
    validate(path.note, ({ value, valueOf }) => {
      const note = value().trim();
      if (valueOf(path.reason) === 'Other' && note === '') return { kind: 'note-required', message: REFUSAL_PROBLEMS.noNote };
      return note.length > NOTE_MAX ? { kind: 'note-too-long', message: REFUSAL_PROBLEMS.longNote } : undefined;
    });
  });

  private readonly attempted = signal(false);
  private readonly serverProblem = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly askWhichDish = signal(false);

  protected readonly noteNeeded = computed(() => this.model().reason === 'Other');
  protected readonly showProblem = computed(() => this.attempted() || this.model().note.trim().length > NOTE_MAX);
  /** The first thing the person can put right, else what the server said. */
  protected readonly problem = computed(() => {
    const local = this.refusalForm.reason().errors()[0] ?? this.refusalForm.note().errors()[0];
    return (this.showProblem() && local?.message) || this.serverProblem();
  });

  protected close(): void {
    this.dialog.close();
  }

  protected async send(): Promise<void> {
    if (this.sending()) return;
    this.attempted.set(true);
    this.serverProblem.set(null);
    const { reason, note } = this.model();
    if (reason === '' || this.refusalForm().invalid()) return;

    this.sending.set(true);
    // Escape or a tap beside the window would hide a refusal, and the note with it.
    this.dialog.disableClose = true;
    const { order, step } = this.request;
    const outcome = await this.store.refuse(order, step, { reasonCode: reason, note: note.trim() || null });
    this.sending.set(false);
    this.dialog.disableClose = false;

    if (outcome.kind === 'failed') {
      this.attempted.set(false);
      this.serverProblem.set(refusalProblem(outcome.error));
    } else if (outcome.kind === 'overtaken') {
      this.close();
      this.dialogs.open(OvertakenDialogComponent, { ariaLabel: 'Someone was faster', data: outcome.overtaken });
    } else if (reason === 'ItemsUnavailable') this.askWhichDish.set(true);
    else this.close();
  }
}
