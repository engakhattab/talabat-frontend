import { Component, DestroyRef, ElementRef, Injector, afterNextRender, booleanAttribute, computed, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { FieldTree, form, maxLength, validate } from '@angular/forms/signals';
import { ProductResponse } from '@talabat/api-owner';
import { ButtonComponent, InputComponent } from '@talabat/shared-ui';

import { AdaptiveDialog } from '../../core/windows/adaptive-dialog';
import { IconComponent } from '../../ui/icon.component';
import { DeleteDishDialogComponent } from './delete-dish-dialog.component';
import { DeleteRequest } from './delete-request';
import { DishDraft } from './dish-draft';
import { MenuStore } from './menu.store';

/** The longest the API takes. */
const MAX_NAME = 200;
const MAX_DESCRIPTION = 1000;
/** Pounds, and piastres after a point. A comma could mean two things, so it is refused. */
const PRICE = /^\d+(\.\d{1,2})?$/;

/**
 * The form of a new dish, or of one that is on the menu (boards 32, 38 and 39, specs/009 D25). The checks here only spare a
 * round trip: the server decides, and a refusal keeps everything. The page makes a new one for each dish.
 */
@Component({
  selector: 'tal-dish-editor',
  imports: [ButtonComponent, IconComponent, InputComponent],
  template: `
    <div class="head">
      <h2 id="dish-editor-title" class="tal-display m-0 min-w-0 flex-1 text-[1.625rem] wrap-anywhere" tabindex="-1">{{ dish()?.name ?? 'New dish' }}</h2>
      <button type="button" class="tal-owner-close head__close" aria-label="Back to the menu" (click)="closed.emit()">
        <tal-icon class="head__back" name="back" />
        <tal-icon class="head__cross" name="cross" />
      </button>
    </div>
    <form novalidate (submit)="$event.preventDefault(); save()">
      <tal-input
        inputId="dish-name"
        label="Name"
        autocomplete="off"
        required
        [disabled]="saving()"
        [value]="model().name"
        [error]="nameProblem()"
        (valueChange)="write('name', $event)"
        (blurred)="touch(fields.name)"
      />
      <tal-input
        inputId="dish-description"
        label="What’s in it"
        autocomplete="off"
        required
        [placeholder]="dish() ? '' : 'Chickpeas, tahini, lemon'"
        [disabled]="saving()"
        [value]="model().description"
        [error]="problemOf(fields.description)"
        (valueChange)="write('description', $event)"
        (blurred)="touch(fields.description)"
      />
      <tal-input
        inputId="dish-price"
        label="Price"
        prefix="EGP"
        keyboard="decimal"
        autocomplete="off"
        required
        [disabled]="saving()"
        [value]="model().price"
        [error]="problemOf(fields.price)"
        (valueChange)="write('price', $event)"
        (blurred)="touch(fields.price)"
      />
      <p class="m-0 text-[0.8125rem] text-muted-ink">
        {{
          dish()
            ? 'Anyone with it on their tray pays the new price at checkout.'
            : 'Photos can’t be added yet. It shows “No photo yet” to you only.'
        }}
      </p>
      <div class="actions">
        @if (failure(); as words) {
          <p class="m-0 flex items-center gap-2 font-semibold text-hibiscus" role="alert">
            <tal-icon name="warning" [size]="20" />
            <span>{{ words }}</span>
          </p>
        }
        <tal-button class="tal-button--fluid" size="lg" type="submit" [busy]="saving()" [disabled]="stale()">{{
          dish() ? 'Save changes' : 'Add to the menu'
        }}</tal-button>
        @if (dish(); as dish) {
          <button type="button" class="delete" [disabled]="stale() || saving()" (click)="askToDelete(dish)">Delete this dish</button>
        }
      </div>
    </form>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 1rem;
    }

    /* The header of a phone has the name and the way back (board 38). */
    .head {
      display: none;
      align-items: center;
      gap: 0.75rem;
    }

    form {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 1rem;
    }

    .actions {
      display: grid;
      gap: 0.75rem;
      margin-block-start: auto;
      padding-block-start: 0.5rem;
    }

    .delete {
      min-block-size: var(--tal-touch-target-lg);
      border: 1.5px solid var(--color-hibiscus);
      border-radius: var(--radius-tal-md);
      background: var(--color-canvas);
      color: var(--color-hibiscus);
      font-size: 1.0625rem;
      font-weight: 600;
      cursor: pointer;
    }

    .delete:hover:not(:disabled) {
      background: var(--color-hibiscus-tint);
    }

    .delete:disabled {
      border-color: var(--color-line);
      background: var(--color-soft);
      color: var(--color-muted-ink);
      cursor: not-allowed;
    }

    .head__cross {
      display: none;
    }

    .head__back:dir(rtl) {
      transform: scaleX(-1);
    }

    @media (min-width: 48rem) {
      .head {
        display: flex;
      }

      .head__close {
        order: -1;
        margin-inline: -0.75rem 0;
      }

      .actions {
        margin-block-start: 0;
      }
    }

    @media (min-width: 64rem) {
      .head__close {
        order: 0;
        margin-inline: 0 -0.75rem;
      }

      .head__back {
        display: none;
      }

      .head__cross {
        display: inline-flex;
      }

      .actions {
        margin-block-start: auto;
      }
    }
  `,
})
export class DishEditorComponent {
  private readonly store = inject(MenuStore);
  private readonly dialogs = inject(AdaptiveDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Null for a new dish. */
  readonly dish = input.required<ProductResponse | null>();
  /** The connection is lost, so nothing can be sent (specs/009 D31). */
  readonly stale = input(false, { transform: booleanAttribute });

  readonly closed = output();
  /** The id of the dish that was saved, turned off or deleted. */
  readonly finished = output<number>();

  /**
   * The model follows the id only, as a signal of its own because that stops equal values: a switch on the same dish must not throw away
   * what the person typed.
   */
  private readonly dishId = computed(() => this.dish()?.id ?? null);
  protected readonly model = linkedSignal<number | null, DishDraft>({
    source: this.dishId,
    computation: () => draftOf(untracked(this.dish)),
  });
  protected readonly fields: FieldTree<DishDraft> = form(this.model, (path) => {
    validate(path.name, ({ value }) => (value().trim() === '' ? { kind: 'blank', message: 'Write a name.' } : undefined));
    validate(path.description, ({ value }) =>
      value().trim() === '' ? { kind: 'blank', message: 'Write what’s in it.' } : undefined,
    );
    validate(path.price, ({ value }) => {
      const price = value().trim();
      if (price === '') return { kind: 'blank', message: 'Write a price.' };
      return PRICE.test(price) && Number(price) > 0
        ? undefined
        : { kind: 'price', message: 'Write the price in numbers, such as 45 or 45.50.' };
    });
    maxLength(path.name, MAX_NAME, { message: `Keep it to ${MAX_NAME} characters.` });
    maxLength(path.description, MAX_DESCRIPTION, { message: `Keep it to ${MAX_DESCRIPTION} characters.` });
  });

  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  /** The name the server refused. The message stays until the name changes. */
  private readonly takenName = signal<string | null>(null);
  protected readonly nameProblem = computed(() => {
    const name = this.model().name.trim();
    return this.takenName() === name ? `You already have a dish called ${name}.` : this.problemOf(this.fields.name);
  });

  protected write(field: keyof DishDraft, value: string): void {
    this.model.update((draft) => ({ ...draft, [field]: value }));
  }

  protected touch(field: FieldTree<string>): void {
    field().markAsTouched();
  }

  /** A field shows what is wrong only after the person left it or pressed the button. */
  protected problemOf(field: FieldTree<string>): string | null {
    return field().touched() ? (field().errors()[0]?.message ?? null) : null;
  }

  protected async save(): Promise<void> {
    if (this.saving() || this.stale()) return;
    this.failure.set(null);
    for (const field of [this.fields.name, this.fields.description, this.fields.price]) this.touch(field);
    if (this.fields().invalid()) {
      this.focus('[aria-invalid="true"]');
      return;
    }

    const { name, description, price } = this.model();
    const dish = this.dish();
    const kitchenId = this.store.kitchenId();
    this.saving.set(true);
    const outcome = await this.store.save(dish?.id ?? null, {
      name: name.trim(),
      description: description.trim(),
      price: Number(price),
    });
    this.saving.set(false);

    if (this.destroyRef.destroyed) {
      // The person has opened something else meanwhile, but a dish that was not saved still matters.
      if (outcome.kind === 'duplicate' || outcome.kind === 'failed') {
        this.store.missed(
          kitchenId,
          dish ? `${dish.name} wasn’t saved. Open it and try again.` : `${name.trim()} wasn’t added. Add it again.`,
        );
      }
    } else if (outcome.kind === 'saved') {
      this.finished.emit(outcome.dishId);
    } else if (outcome.kind === 'duplicate') {
      this.takenName.set(name.trim());
      this.focus('[aria-invalid="true"]');
    } else if (outcome.kind === 'failed') {
      this.failure.set(outcome.invalid ? 'Check the name, what’s in it and the price.' : 'That didn’t go through. Try again.');
      this.focus('button[type="submit"]');
    }
  }

  protected askToDelete(dish: ProductResponse): void {
    const kitchenId = this.store.kitchenId();
    const data: DeleteRequest = {
      dish,
      remove: () => this.store.remove(dish),
      turnOff: () => this.store.turn(dish, false),
      missed: () => this.store.missed(kitchenId, `${dish.name} wasn’t deleted. Open it and try again.`),
    };
    this.dialogs
      .open<boolean, DeleteRequest, DeleteDishDialogComponent>(DeleteDishDialogComponent, {
        ariaLabel: `Delete ${dish.name}`,
        data,
      })
      .closed.subscribe((done) => {
        if (done && !this.destroyRef.destroyed) this.finished.emit(dish.id);
      });
  }

  /** The fields and the button are off while the server answers, and lose the keyboard focus. */
  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }
}

function draftOf(dish: ProductResponse | null): DishDraft {
  if (!dish) return { name: '', description: '', price: '' };
  const { name, description, price } = dish;
  // "45.50" and not "45.5", as everywhere else (DESIGN.md §3.1).
  return { name, description, price: Number.isInteger(price) ? String(price) : price.toFixed(2) };
}
