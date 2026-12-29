import { Component, DestroyRef, booleanAttribute, computed, inject, input, signal } from '@angular/core';
import { FormField, form, maxLength, validate } from '@angular/forms/signals';
import { OwnedRestaurantDetailsResponse } from '@talabat/api-owner';
import { ButtonComponent } from '@talabat/shared-ui';

import { injectRefocus } from '../../core/page/inject-refocus';
import { IconComponent } from '../../ui/icon.component';
import { KitchenSettingsStore } from './kitchen-settings.store';

/** The longest the API takes. */
const MAX_DESCRIPTION = 1000;

/** The description customers read (boards 33 and 38). It is the only part of the profile the owner may change. */
@Component({
  selector: 'tal-about-card',
  imports: [ButtonComponent, FormField, IconComponent],
  template: `
    @if (editing()) {
      <form novalidate (submit)="$event.preventDefault(); save()">
        <fieldset class="m-0 min-w-0 border-0 p-0" [disabled]="saving()">
          <h2 class="m-0 text-[1.0625rem] font-semibold"><label for="kitchen-description">About the kitchen</label></h2>
          <textarea
            id="kitchen-description"
            rows="4"
            class="tal-input mt-2"
            [formField]="descriptionForm.description"
            [attr.aria-invalid]="problem() ? 'true' : null"
            [attr.aria-describedby]="problem() ? 'kitchen-description-problem' : null"
          ></textarea>
        </fieldset>
        @if (problem(); as problem) {
          <p id="kitchen-description-problem" class="m-0 mt-1.5 text-[0.8125rem] font-medium text-hibiscus">{{ problem }}</p>
        }
        @if (failed()) {
          <p class="m-0 mt-3 flex items-center gap-2 font-semibold text-hibiscus" role="alert">
            <tal-icon name="warning" [size]="20" />
            <span>That didn’t go through. Try again.</span>
          </p>
        }
        <div class="mt-3 flex flex-wrap gap-3">
          <tal-button type="submit" [busy]="saving()" [disabled]="stale()">Save text</tal-button>
          <tal-button variant="secondary" [disabled]="saving()" (pressed)="leave()">Cancel</tal-button>
        </div>
      </form>
    } @else {
      <div class="about">
        <h2 class="m-0 text-[1.0625rem] font-semibold">About the kitchen</h2>
        <p class="about__text">{{ kitchen().description }}</p>
        <tal-button class="about__edit" variant="secondary" [disabled]="stale()" (pressed)="edit()">Edit</tal-button>
      </div>
    }
  `,
  styles: `
    .about {
      display: grid;
      grid-template: 'title edit' auto 'text text' auto / minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 0.75rem;
    }

    .about__text {
      grid-area: text;
      margin: 0.25rem 0 0;
      color: var(--color-muted-ink);
      overflow-wrap: anywhere;
      white-space: pre-line;
    }

    .about__edit {
      grid-area: edit;
    }

    @media (min-width: 48rem) {
      .about {
        grid-template: 'title' auto 'text' auto 'edit' auto / minmax(0, 1fr);
      }

      .about__edit {
        justify-self: start;
        margin-block-start: 0.875rem;
      }
    }
  `,
})
export class AboutCardComponent {
  private readonly settings = inject(KitchenSettingsStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refocus = injectRefocus();

  readonly kitchen = input.required<OwnedRestaurantDetailsResponse>();
  /** The connection is lost, so nothing can be sent (specs/009 D31). */
  readonly stale = input(false, { transform: booleanAttribute });

  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);
  private readonly model = signal({ description: '' });
  protected readonly descriptionForm = form(this.model, (path) => {
    validate(path.description, ({ value }) =>
      value().trim() === '' ? { kind: 'blank', message: 'Write something about the kitchen.' } : undefined,
    );
    maxLength(path.description, MAX_DESCRIPTION, { message: `Keep it to ${MAX_DESCRIPTION} characters.` });
  });
  protected readonly problem = computed(() => {
    const field = this.descriptionForm.description();
    return field.touched() ? (field.errors()[0]?.message ?? null) : null;
  });

  protected edit(): void {
    this.descriptionForm().reset({ description: this.kitchen().description });
    this.failed.set(false);
    this.editing.set(true);
    this.refocus('textarea', { always: true });
  }

  protected leave(): void {
    this.editing.set(false);
    this.refocus('button', { always: true });
  }

  protected async save(): Promise<void> {
    if (this.saving() || this.stale()) return;
    this.failed.set(false);
    this.descriptionForm.description().markAsTouched();
    if (this.descriptionForm().invalid()) {
      this.refocus('textarea', { always: true });
      return;
    }

    const kitchenId = this.kitchen().id;
    this.saving.set(true);
    const outcome = await this.settings.saveDescription(this.model().description.trim());
    this.saving.set(false);

    if (outcome.kind === 'saved') {
      this.leave();
    } else if (this.destroyRef.destroyed) {
      this.settings.miss(kitchenId, 'The text about your kitchen wasn’t saved. Try again.');
    } else {
      this.failed.set(true);
      this.refocus('button[type="submit"]');
    }
  }
}
