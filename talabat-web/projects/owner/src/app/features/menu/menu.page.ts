import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, linkedSignal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductResponse } from '@talabat/api-owner';
import { ButtonComponent, PlateComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { ActiveOrdersStore } from '../../core/orders/active-orders.store';
import { PageHead } from '../../core/page/page-head';
import { IconComponent } from '../../ui/icon.component';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { DishCardComponent } from './dish-card.component';
import { DishEditorComponent } from './dish-editor.component';
import { MenuSkeletonComponent } from './menu-skeleton.component';
import { MenuStore } from './menu.store';
import { UndoStripComponent } from './undo-strip.component';

/** The form beside the list, or instead of it below 1024px. */
interface MenuPanel {
  readonly key: string;
  readonly title: string;
  readonly dish: ProductResponse | null;
  /** The address names a dish that is not on the menu. */
  readonly gone: boolean;
  /** The form of an empty menu, which nobody asked for: only where there is room beside the message (board 39). */
  readonly besideOnly: boolean;
}

/**
 * The menu (boards 32, 38 and 39, specs/009 D24 to D26). `/menu`, `/menu/new` and `/menu/:dish` are this one page: from
 * 1024px the form is a panel beside the list, below that it takes the place of the list.
 */
@Component({
  selector: 'tal-menu-page',
  imports: [
    ButtonComponent,
    DishCardComponent,
    DishEditorComponent,
    IconComponent,
    MenuSkeletonComponent,
    PlateComponent,
    RouterLink,
    StateDiscComponent,
    StatePanelComponent,
    UndoStripComponent,
  ],
  providers: [MenuStore],
  template: `
    <h1 class="sr-only" tabindex="-1">Menu</h1>
    @if (store.failed()) {
      <div class="flex flex-1 flex-col" role="alert">
        <tal-state-panel heading="We couldn’t load your menu" detail="Check your connection and try again.">
          <tal-state-disc panel-picture icon="flame" />
          <tal-button class="mt-2" size="lg" (pressed)="retry()">Try again</tal-button>
        </tal-state-panel>
      </div>
    } @else if (store.dishes(); as dishes) {
      <div class="menu" [class.menu--open]="panel()" [class.menu--page]="panel() && !panel()?.besideOnly">
        <div class="menu__list">
          <p class="sr-only" role="status">{{ spoken() }}</p>
          @if (store.problem(); as problem) {
            <p class="problem" role="alert"><tal-icon name="warning" [size]="20" /><span>{{ problem }}</span></p>
          }
          @if (dishes.length === 0) {
            <tal-state-panel heading="Nothing on the menu yet" detail="Add your first dish. Customers see it as soon as you save it.">
              <tal-plate panel-picture [open]="false" label="Empty" labelHidden [size]="72" aria-hidden="true" />
              <a class="new new--first" routerLink="/menu/new"><tal-icon name="plus" />New dish</a>
            </tal-state-panel>
          } @else {
            <div class="groups" [class.groups--old]="off()">
              @for (group of groups(); track group.key) {
                <section [attr.aria-labelledby]="'menu-' + group.key">
                  <div class="flex min-h-14 items-center justify-between gap-3 md:min-h-10">
                    <h2 [id]="'menu-' + group.key" class="m-0 text-[1.0625rem] font-semibold">{{ group.name }}, {{ group.dishes.length }}</h2>
                    @if ($first) {
                      <a class="new" routerLink="/menu/new"><tal-icon name="plus" />New dish</a>
                    }
                  </div>
                  <ul class="dishes">
                    @for (dish of group.dishes; track dish.id) {
                      <li [id]="'dish-' + dish.id">
                        <tal-dish-card
                          [dish]="dish"
                          [open]="panel()?.dish?.id === dish.id"
                          [busy]="store.running().has(dish.id)"
                          [failed]="store.failedSwitches().has(dish.id)"
                          [disabled]="off()"
                          (switched)="store.turn(dish, $event)"
                        />
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>
          }
          @if (store.undo(); as offer) {
            <div class="undo" data-undo>
              <tal-undo-strip
                [offer]="offer"
                [busy]="store.running().has(offer.dishId)"
                [disabled]="off()"
                (undone)="store.turn({ id: offer.dishId, name: offer.name }, !offer.on)"
              />
            </div>
          }
        </div>
        @if (panel(); as panel) {
          <aside class="menu__panel" aria-labelledby="dish-editor-title">
            @if (panel.gone) {
              <tal-state-panel heading="This dish isn’t on the menu any more" detail="Somebody may have deleted it.">
                <tal-state-disc panel-picture icon="search" tone="quiet" />
                <tal-button class="mt-2" size="lg" (pressed)="close(null)">Back to the menu</tal-button>
              </tal-state-panel>
            } @else {
              <!-- A loop over one key: another dish gets a form of its own, with nothing left of the one before. -->
              @for (key of [panel.key]; track key) {
                <tal-dish-editor [dish]="panel.dish" [off]="off()" (closed)="close(panel.dish?.id ?? null)" (finished)="close($event)" />
              }
            }
          </aside>
        }
      </div>
    } @else {
      <tal-menu-skeleton />
    }
  `,
  styles: `
    .menu,
    .menu__list,
    .menu__panel {
      display: flex;
      min-inline-size: 0;
      flex: 1;
      flex-direction: column;
    }

    .groups {
      display: grid;
      gap: 0.75rem;
      margin-block-end: 1rem;
    }

    .groups--old {
      filter: grayscale(1);
    }

    /* Clear of the order bar above and of the strip and the tabs below. */
    .dishes > li {
      border-block-end: 1px solid var(--color-line);
      scroll-margin-block: 7rem 11rem;
    }

    .problem {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0 0 0.75rem;
      border-radius: var(--radius-tal-md);
      background: var(--color-hibiscus-tint);
      padding: 0.75rem 1rem;
      color: var(--color-hibiscus);
      font-weight: 600;
    }

    .new {
      display: inline-flex;
      min-block-size: var(--tal-touch-target);
      align-items: center;
      gap: 0.625rem;
      border: 1.5px solid var(--color-ink);
      border-radius: var(--radius-tal-md);
      padding-inline: 1.125rem;
      color: var(--color-ink);
      font-size: 1.0625rem;
      font-weight: 600;
      text-decoration: none;
    }

    .new--first {
      margin-block-start: 0.5rem;
    }

    /*
     * The strip has a white floor of its own above the tabs, as on board 38: the list scrolls away under it, and it never
     * lies on a switch.
     */
    .undo {
      position: sticky;
      z-index: 5;
      inset-block-end: calc(var(--tal-touch-target) + 0.75rem + 1px + env(safe-area-inset-bottom));
      margin: auto -1rem 0;
      border-block-start: 1px solid var(--color-line);
      background: var(--color-canvas);
      padding: 0.625rem 0.75rem;
    }

    @media (width < 64rem) {
      .menu--page > .menu__list,
      .menu--open:not(.menu--page) > .menu__panel {
        display: none;
      }
    }

    @media (min-width: 48rem) {
      /* The header has the button here. */
      .new:not(.new--first) {
        display: none;
      }

      .groups {
        gap: 1.25rem;
        margin-block-end: 1.5rem;
      }

      .dishes {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
        gap: 1.25rem;
      }

      .dishes > li {
        border: 0;
      }

      .undo {
        inset-block-end: env(safe-area-inset-bottom);
        margin-inline: -0.75rem;
      }
    }

    @media (min-width: 64rem) {
      /* The form stands beside the message, or the header offers it. */
      .new--first {
        display: none;
      }

      .menu {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 1.5rem;
      }

      .menu--open {
        grid-template-columns: minmax(0, 1fr) 21rem;
      }

      .menu__panel {
        border-start-start-radius: var(--radius-tal-xl);
        border-start-end-radius: var(--radius-tal-xl);
        background: var(--color-soft);
        padding: 1.25rem;
      }
    }

    /* The shell is as high as the screen here, so the list and the form scroll by themselves (board 32). */
    @media (min-width: 64rem) and (min-height: 40rem) {
      .menu {
        min-block-size: 0;
        grid-template-rows: minmax(0, 1fr);
      }

      .menu__list,
      .menu__panel {
        overflow-y: auto;
      }

      /* Room for the shadows and the focus rings, which a scrolling box cuts off. */
      .menu__list {
        margin: -0.5rem -0.75rem 0;
        padding: 0.5rem 0.75rem 0;
      }

      .dishes > li {
        scroll-margin-block: 1rem 7rem;
      }
    }
  `,
})
export class MenuPage {
  protected readonly store = inject(MenuStore);
  private readonly kitchens = inject(KitchenStore);
  private readonly orders = inject(ActiveOrdersStore);
  private readonly head = inject(PageHead);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  /** The connection is lost: the last menu stays, and nothing can be pressed (D31). */
  protected readonly off = computed(() => this.orders.staleSince() !== null);

  /** The person closed the form of an empty menu. */
  private readonly dismissed = linkedSignal({ source: this.kitchens.activeId, computation: () => false });

  protected readonly panel = computed<MenuPanel | null>(() => {
    const dishes = this.store.dishes();
    if (!dishes) return null;
    const address = this.params().get('dish');
    const fresh = { key: 'new', title: 'New dish', dish: null, gone: false };
    if (address === 'new') return { ...fresh, besideOnly: false };
    if (address === null) return dishes.length === 0 && !this.dismissed() ? { ...fresh, besideOnly: true } : null;
    const dish = dishes.find((entry) => String(entry.id) === address) ?? null;
    return { key: address, title: dish?.name ?? 'Menu', dish, gone: dish === null, besideOnly: false };
  });

  protected readonly groups = computed(() => {
    const { off, on } = this.store.groups();
    return [
      { key: 'off', name: 'Off now', dishes: off },
      { key: 'on', name: 'On the menu', dishes: on },
    ].filter((group) => group.dishes.length > 0);
  });

  /** For a screen reader. Without the seconds, or it would be read all the time. */
  protected readonly spoken = computed(() => {
    const undo = this.store.undo();
    if (!undo) return this.store.news();
    return undo.on ? `${undo.name} is on. Customers can order it again` : `${undo.name} is off. Customers can’t order it now`;
  });

  /** The dish that takes the keyboard focus when its form closes. */
  private returnTo: number | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.head.clear());

    effect(() => {
      const panel = this.panel();
      this.head.inner.set(
        panel && !panel.besideOnly ? { title: panel.title, back: { label: 'Back to the menu', path: '/menu' } } : null,
      );
      const isNewOpen = panel?.key === 'new';
      this.head.action.set(this.store.dishes() && !isNewOpen ? { label: 'New dish', path: '/menu/new' } : null);
    });

    // A form that opens takes the keyboard focus, and one that closes gives it back to its dish.
    const openKey = computed(() => (this.panel()?.besideOnly ? null : (this.panel()?.key ?? null)));
    let openBefore: string | null = null;
    effect(() => {
      const key = openKey();
      untracked(() => {
        if (key !== null) this.focusTitle();
        else if (openBefore !== null) this.focusDish(this.returnTo ?? Number(openBefore));
        openBefore = key;
        this.returnTo = null;
      });
    });

    // "Undo" leaves with its strip. If it had the keyboard focus, the switch of its dish takes it.
    const offerId = computed(() => this.store.undo()?.dishId ?? null);
    let offeredBefore: number | null = null;
    effect(() => {
      const id = offerId();
      const before = offeredBefore;
      offeredBefore = id;
      if (before !== null && this.find('[data-undo]')?.contains(document.activeElement)) {
        this.afterRender(() => this.find(`#dish-${before} [role="switch"]`)?.focus({ preventScroll: true }));
      }
      // The strip takes some room, and must not come between the finger and the dish it just switched.
      if (id !== null) this.afterRender(() => this.find(`#dish-${id}`)?.scrollIntoView?.({ block: 'nearest' }));
    });

    // The dish in the address belongs to the kitchen before.
    let kitchenBefore = untracked(this.kitchens.activeId);
    effect(() => {
      const kitchen = this.kitchens.activeId();
      if (kitchen === null || kitchen === kitchenBefore) return;
      if (kitchenBefore !== null && untracked(this.params).has('dish')) void this.router.navigateByUrl('/menu');
      kitchenBefore = kitchen;
    });
  }

  /** Back to the list, and to this dish. */
  protected close(dishId: number | null): void {
    this.returnTo = dishId;
    if (this.params().has('dish')) {
      void this.router.navigateByUrl('/menu');
    } else {
      // The form of an empty menu, closed or just filled in.
      this.dismissed.set(true);
      this.returnTo = null;
      this.focusDish(dishId);
    }
  }

  protected retry(): void {
    this.store.reload();
    this.focusDish(null);
  }

  /** The header has the title on a phone and the form has it on a wider screen. The hidden one ignores the focus. */
  private focusTitle(): void {
    this.afterRender(() => {
      document.getElementById('page-title')?.focus();
      this.find('#dish-editor-title')?.focus();
    });
  }

  /** What was pressed is gone, and the keyboard focus with it. Without the dish the page takes it. */
  private focusDish(dishId: number | null): void {
    this.afterRender(() => {
      const { activeElement, body } = document;
      if (activeElement && activeElement !== body) return;
      (this.find(`#dish-${dishId} a`) ?? this.find('h1'))?.focus();
    });
  }

  private find(selector: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(selector);
  }

  private afterRender(work: () => void): void {
    afterNextRender(work, { injector: this.injector });
  }
}
