import { DialogRef } from '@angular/cdk/dialog';
import { Component, ElementRef, afterNextRender, computed, inject, input, output, resource, signal, viewChild } from '@angular/core';
import { OwnerActiveOrderResponse, ProductResponse, ProductsApiService } from '@talabat/api-owner';
import { ButtonComponent, SpinnerComponent, SwitchComponent } from '@talabat/shared-ui';
import { Observable, firstValueFrom, timeout } from 'rxjs';

import { MenuChanges } from '../../core/menu/menu-changes';
import { ANSWER_TIMEOUT_MS } from '../../core/reading/answer-timeout';
import { DishPhotoComponent } from '../../ui/dish-photo.component';

/**
 * "Which dish ran out?" (board 39, specs/009 D22): a switch for each dish of the refused order that is still on the menu.
 * Nothing turns off by itself, and a switch moves only when the server has confirmed it.
 */
@Component({
  selector: 'tal-ran-out-dishes',
  imports: [ButtonComponent, DishPhotoComponent, SpinnerComponent, SwitchComponent],
  template: `
    <h2 class="tal-display m-0 text-2xl" tabindex="-1" #title>{{ heading() }}</h2>
    @if (menu.isLoading()) {
      <p class="my-6 flex items-center gap-3 text-muted-ink" role="status"><tal-spinner aria-hidden="true" /> Loading the dishes</p>
    } @else if (menu.error()) {
      <div class="my-4" role="alert">
        <p class="m-0 font-semibold">We couldn’t load the dishes</p>
        <p class="m-0 mt-1 text-muted-ink">You can turn off a dish that ran out on the menu page too.</p>
      </div>
      <tal-button class="tal-button--fluid mb-3" variant="secondary" (pressed)="readAgain()">Try again</tal-button>
    } @else if (dishes().length > 0) {
      <p class="mb-3 mt-1 text-muted-ink">Which dish ran out? Turn it off, so nobody else orders it.</p>
      <ul class="mb-4">
        @for (dish of dishes(); track dish.id) {
          <li class="flex items-center gap-3 border-t border-line py-3">
            <tal-dish-photo class="size-14 rounded-tal-sm" [url]="dish.imageUrl" [off]="!dish.isAvailable" />
            <span class="min-w-0 flex-1 font-semibold wrap-anywhere" aria-hidden="true" [class.text-muted-ink]="!dish.isAvailable">{{ dish.name }}</span>
            <tal-switch
              [label]="dish.name"
              [checked]="dish.isAvailable"
              [busy]="changing().has(dish.id)"
              (switched)="change(dish, $event)"
            />
          </li>
        }
      </ul>
      @if (failed()) {
        <p class="mb-4 mt-0 font-semibold text-hibiscus" role="alert">That didn’t go through. Try again.</p>
      }
    } @else {
      <p class="mb-4 mt-1 text-muted-ink">None of its dishes is on the menu any more.</p>
    }
    <tal-button class="tal-button--fluid" size="lg" [busy]="changing().size > 0" (pressed)="finished.emit()">Done</tal-button>
  `,
})
export class RanOutDishesComponent {
  private readonly api = inject(ProductsApiService);
  private readonly changes = inject(MenuChanges);
  private readonly dialog = inject<DialogRef<void>>(DialogRef);

  readonly order = input.required<OwnerActiveOrderResponse>();
  /** "Order 41 is rejected" */
  readonly heading = input.required<string>();
  readonly finished = output<void>();

  protected readonly menu = resource({
    params: () => this.order().restaurantId,
    loader: ({ params: restaurantId }) => this.answer(this.api.getProducts({ restaurantId })),
  });
  /** The dishes in the order of the ticket. One that was removed from the menu is not in the answer. */
  protected readonly dishes = computed<readonly ProductResponse[]>(() => {
    const menu = this.menu.hasValue() ? this.menu.value() : [];
    const ordered = new Set(this.order().items.map((item) => item.productId));
    return [...ordered].flatMap((id) => menu.find((dish) => dish.id === id) ?? []);
  });
  protected readonly changing = signal<ReadonlySet<number>>(new Set());
  protected readonly failed = signal(false);

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  constructor() {
    // The button that was pressed is gone, and the keyboard focus with it.
    afterNextRender(() => this.title().nativeElement.focus());
  }

  protected async change(dish: ProductResponse, on: boolean): Promise<void> {
    const request = { restaurantId: this.order().restaurantId, productId: dish.id };
    this.failed.set(false);
    this.setChanging(dish.id, true);
    try {
      await this.answer<unknown>(on ? this.api.markProductAvailable(request) : this.api.markProductUnavailable(request));
      this.menu.update((menu) => menu?.map((entry) => (entry.id === dish.id ? { ...entry, isAvailable: on } : entry)));
      this.changes.tell();
    } catch {
      this.failed.set(true);
    }
    this.setChanging(dish.id, false);
  }

  /** The button that was pressed leaves with the message. */
  protected readAgain(): void {
    this.title().nativeElement.focus();
    this.menu.reload();
  }

  /** The window stays while a switch waits for its answer. Otherwise a dish could stay on sale and nobody would know. */
  private setChanging(dishId: number, isChanging: boolean): void {
    this.changing.update((ids) => {
      const next = new Set(ids);
      if (isChanging) next.add(dishId);
      else next.delete(dishId);
      return next;
    });
    this.dialog.disableClose = this.changing().size > 0;
  }

  private answer<T>(call: Observable<T>): Promise<T> {
    return firstValueFrom(call.pipe(timeout(ANSWER_TIMEOUT_MS)));
  }
}
