import { DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, SwitchComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../core/kitchen/kitchen.store';
import { SoundStore } from '../core/sound/sound.store';
import { IconComponent } from '../ui/icon.component';
import { KitchenListComponent } from '../ui/kitchen-list.component';

/**
 * "Your account" (board 38, specs/009 D9): the kitchen of this device, its sound and Sign out. With one kitchen the
 * list and the note are left out. Choosing another kitchen works at once, and the window stays open to show it.
 */
@Component({
  selector: 'tal-account-dialog',
  imports: [ButtonComponent, IconComponent, KitchenListComponent, SwitchComponent],
  template: `
    <div class="tal-owner-dialog">
      <div class="flex items-center justify-between gap-3">
        <h2 class="tal-display m-0 text-2xl" tabindex="-1">Your account</h2>
        <button type="button" class="tal-owner-close" aria-label="Close" (click)="close()"><tal-icon name="cross" /></button>
      </div>

      @if (kitchens.kitchens().length > 1) {
        <p id="account-kitchens" class="mb-3 mt-2 font-semibold">Which kitchen is this device for?</p>
        <tal-kitchen-list
          role="group"
          aria-labelledby="account-kitchens"
          [kitchens]="kitchens.kitchens()"
          [chosenId]="kitchens.chosen()?.id ?? null"
          (chosen)="kitchens.choose($event)"
        />
        @if (kitchens.chosen(); as kitchen) {
          <p class="tal-owner-note" role="status">
            <tal-icon name="bell" />
            <span>Only <strong>{{ kitchen.name }}</strong> rings here. Use another device for {{ others() }}.</span>
          </p>
        }
      }

      <div class="mt-4 flex items-center gap-3" [class]="kitchens.kitchens().length > 1 ? 'border-t border-line pt-3' : ''">
        <tal-icon name="bell" />
        <span class="min-w-0 flex-1 text-[1.0625rem] font-semibold" aria-hidden="true">Sound for new orders</span>
        <tal-switch label="Sound for new orders" [checked]="sound.on()" (switched)="$event ? sound.turnOn() : sound.mute()" />
      </div>

      <tal-button class="tal-button--fluid mt-3" variant="secondary" [busy]="auth.busy()" (pressed)="signOut()">Sign out</tal-button>
    </div>
  `,
})
export class AccountDialogComponent {
  private readonly dialog = inject<DialogRef<void>>(DialogRef);
  protected readonly auth = inject(AuthStore);
  protected readonly kitchens = inject(KitchenStore);
  protected readonly sound = inject(SoundStore);

  /** The other kitchen by name, or "the others" when there are more. */
  protected readonly others = computed(() => {
    const rest = this.kitchens.kitchens().filter((kitchen) => kitchen.id !== this.kitchens.chosen()?.id);
    return rest.length === 1 ? rest[0]?.name : 'the others';
  });

  protected close(): void {
    this.dialog.close();
  }

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
