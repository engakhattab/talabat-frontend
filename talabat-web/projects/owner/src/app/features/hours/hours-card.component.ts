import { Component, DestroyRef, booleanAttribute, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FieldTree, form, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { OwnedRestaurantDetailsResponse } from '@talabat/api-owner';
import { ButtonComponent, InputComponent } from '@talabat/shared-ui';
import { formatClockTime } from '@talabat/shared-util';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { injectRefocus } from '../../core/page/inject-refocus';
import { AdaptiveDialog } from '../../core/windows/adaptive-dialog';
import { FailureNoteComponent } from '../../ui/failure-note.component';
import { IconComponent } from '../../ui/icon.component';
import { kitchenState } from '../../ui/kitchen-state';
import { ClosedNowDialogComponent } from './closed-now-dialog.component';
import { HoursDraft } from './hours-draft';
import { KitchenSettingsStore } from './kitchen-settings.store';
import { toHoursDraft } from './to-hours-draft';
import { toOpeningHours } from './to-opening-hours';

/**
 * "Every day" (boards 33, 38 and 39, specs/009 D28): one range for every day, which may pass midnight. Any two times can be
 * sent. The server refuses equal ones, and its answer says if the kitchen is open now.
 */
@Component({
  selector: 'tal-hours-card',
  imports: [ButtonComponent, FailureNoteComponent, IconComponent, InputComponent],
  template: `
    <h2 class="m-0 text-[1.0625rem] font-semibold">Every day</h2>
    <form novalidate (submit)="$event.preventDefault(); save()">
      <div class="times">
        <tal-input
          inputId="opens-at"
          label="Opens"
          type="time"
          required
          [disabled]="saving()"
          [value]="model().opens"
          [error]="problemOf(fields.opens)"
          (valueChange)="write('opens', $event)"
          (blurred)="fields.opens().markAsTouched()"
        />
        <tal-input
          inputId="closes-at"
          label="Closes"
          type="time"
          required
          [disabled]="saving()"
          [value]="model().closes"
          [error]="closesProblem()"
          (valueChange)="write('closes', $event)"
          (blurred)="fields.closes().markAsTouched()"
        />
      </div>
      @if (inWords(); as words) {
        <p class="m-0 mt-2 text-[0.8125rem] text-muted-ink">{{ words }}</p>
      }
      @if (failed()) {
        <tal-failure-note class="mt-3" />
      }
      <tal-button class="tal-button--fluid mt-4" type="submit" [busy]="saving()" [disabled]="stale()">Save hours</tal-button>
      <p class="saved" role="status">
        @if (saved(); as words) {
          <tal-icon name="tick" [size]="20" />
          <span>{{ words }}</span>
        }
      </p>
    </form>
  `,
  styles: `
    .times {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(8.75rem, 100%), 1fr));
      gap: 0.75rem;
      align-items: start;
      margin-block-start: 0.75rem;
    }

    .saved {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      color: var(--color-mint-deep);
      font-weight: 600;
    }

    .saved:not(:empty) > * {
      margin-block-start: 0.75rem;
    }
  `,
})
export class HoursCardComponent {
  private readonly settings = inject(KitchenSettingsStore);
  private readonly kitchens = inject(KitchenStore);
  private readonly dialogs = inject(AdaptiveDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refocus = injectRefocus();

  readonly kitchen = input.required<OwnedRestaurantDetailsResponse>();
  /** The connection is lost, so nothing can be sent (specs/009 D31). */
  readonly stale = input(false, { transform: booleanAttribute });

  /** The hours of the server. A read brings a new object every minute, and equal hours stop here. */
  private readonly known = computed(() => toHoursDraft(this.kitchen().openingHours), { equal: isSame });
  /** Follows the server until the person types. */
  protected readonly model = linkedSignal<HoursDraft, HoursDraft>({
    source: this.known,
    computation: (known, previous) => (previous && !isSame(previous.value, previous.source) ? previous.value : known),
  });
  protected readonly fields: FieldTree<HoursDraft> = form(this.model, (path) => {
    required(path.opens, { message: 'Choose a time.' });
    required(path.closes, { message: 'Choose a time.' });
  });

  protected readonly saving = signal(false);
  protected readonly failed = signal(false);
  private readonly justSaved = signal(false);
  /** Worded from the kitchen as it is now, so it never says "open" after a pause or after closing time. */
  protected readonly saved = computed(() => {
    if (!this.justSaved()) return null;
    const { open, words } = kitchenState(this.kitchen());
    return open ? `Saved. You’re ${words.replace('Open', 'open')}` : 'Saved.';
  });
  /** The times the server refused. The message stays until one of them changes. */
  private readonly refused = signal<HoursDraft | null>(null);
  protected readonly closesProblem = computed(() =>
    this.refused() === this.model() ? 'It can’t close at the time it opens.' : this.problemOf(this.fields.closes),
  );
  /** The fields write a time the way the device does. This line writes it the way the app does, and names the day. */
  protected readonly inWords = computed(() => {
    const { opens, closes } = this.model();
    const from = formatClockTime(opens);
    const till = formatClockTime(closes);
    if (!from || !till) return null;
    const range = `${from} to ${till}.`;
    if (closes >= opens) return range;
    return `${range} ${closes === '00:00' ? 'Closes at midnight.' : 'Closes the next day, after midnight.'}`;
  });

  protected write(field: keyof HoursDraft, value: string): void {
    this.justSaved.set(false);
    this.model.update((draft) => ({ ...draft, [field]: value }));
  }

  protected problemOf(field: FieldTree<string>): string | null {
    return field().touched() ? (field().errors()[0]?.message ?? null) : null;
  }

  protected async save(): Promise<void> {
    if (this.saving() || this.stale()) return;
    this.failed.set(false);
    this.justSaved.set(false);
    this.fields.opens().markAsTouched();
    this.fields.closes().markAsTouched();
    if (this.fields().invalid()) {
      this.refocus('[aria-invalid="true"]', { always: true });
      return;
    }

    const draft = this.model();
    const { id, openingHours } = this.kitchen();
    this.saving.set(true);
    const outcome = await this.settings.saveHours(toOpeningHours(draft, openingHours));
    this.saving.set(false);

    if (outcome.kind === 'saved') {
      this.showResult(outcome.kitchen);
    } else if (this.destroyRef.destroyed) {
      this.settings.miss(id, 'hours');
    } else if (outcome.kind === 'equal-times') {
      this.refused.set(draft);
      this.refocus('[aria-invalid="true"]', { always: true });
    } else {
      this.failed.set(true);
      this.refocus('button[type="submit"]');
    }
  }

  /** Whether the kitchen is open comes from the answer only. A pause isn't the work of the hours, so it isn't mentioned. */
  private showResult(kitchen: OwnedRestaurantDetailsResponse): void {
    if (kitchen.isListed && !kitchen.isPaused && !kitchen.isOpen) {
      // Also when the person has left the page, because they believe that they are open. Not for another kitchen.
      if (kitchen.id === this.kitchens.activeId()) this.sayClosed(kitchen);
      return;
    }
    this.justSaved.set(true);
    this.refocus('button[type="submit"]');
  }

  private sayClosed(kitchen: OwnedRestaurantDetailsResponse): void {
    this.dialogs
      .open<'change', OwnedRestaurantDetailsResponse, ClosedNowDialogComponent>(ClosedNowDialogComponent, {
        ariaLabel: 'Saved. You’re closed now',
        data: kitchen,
      })
      .closed.subscribe((answer) => {
        if (answer === 'change' && this.destroyRef.destroyed) void this.router.navigateByUrl('/hours');
        else if (answer === 'change') this.refocus('#opens-at', { always: true });
        else this.refocus('button[type="submit"]');
      });
  }
}

function isSame(one: HoursDraft, other: HoursDraft): boolean {
  return one.opens === other.opens && one.closes === other.closes;
}
