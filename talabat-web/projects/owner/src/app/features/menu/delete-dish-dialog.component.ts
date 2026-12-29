import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, signal } from '@angular/core';
import { ButtonComponent } from '@talabat/shared-ui';

import { IconComponent } from '../../ui/icon.component';
import { DeleteRequest } from './delete-request';

/**
 * "Delete Hummus?" (board 32, specs/009 D26). It can't be brought back, so the window offers to turn the dish off instead.
 * It closes with `true` when one of the two has happened.
 */
@Component({
  selector: 'tal-delete-dish-dialog',
  imports: [ButtonComponent, IconComponent],
  template: `
    <div class="tal-owner-dialog">
      <div class="flex items-start justify-between gap-3">
        <h2 class="tal-display m-0 mt-3 text-2xl wrap-anywhere" tabindex="-1">Delete {{ request.dish.name }}?</h2>
        <button type="button" class="tal-owner-close" aria-label="Close" [disabled]="running() !== null" (click)="close()">
          <tal-icon name="cross" />
        </button>
      </div>
      <p class="m-0 max-w-96 text-muted-ink">
        It can’t be brought back.
        {{ isOn ? 'If it has only run out, turn it off instead.' : 'It’s off already, so nobody can order it.' }}
      </p>
      @if (failed()) {
        <p class="mb-0 mt-3 font-semibold text-hibiscus" role="alert">That didn’t go through. Try again.</p>
      }
      <div class="mt-5 flex flex-wrap gap-3">
        <tal-button
          class="tal-button--fluid min-w-32 flex-1"
          size="lg"
          variant="destructive"
          data-answer="remove"
          [busy]="running() === 'remove'"
          [disabled]="running() !== null"
          (pressed)="run('remove')"
          >Delete it</tal-button
        >
        @if (isOn) {
          <tal-button
            class="tal-button--fluid min-w-32 flex-1"
            size="lg"
            variant="secondary"
            data-answer="turnOff"
            [busy]="running() === 'turnOff'"
            [disabled]="running() !== null"
            (pressed)="run('turnOff')"
            >Turn it off</tal-button
          >
        } @else {
          <tal-button class="tal-button--fluid min-w-32 flex-1" size="lg" variant="secondary" [disabled]="running() !== null" (pressed)="close()"
            >Keep it</tal-button
          >
        }
      </div>
    </div>
  `,
})
export class DeleteDishDialogComponent {
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly request = inject<DeleteRequest>(DIALOG_DATA);

  protected readonly isOn = this.request.dish.isAvailable;
  protected readonly running = signal<'remove' | 'turnOff' | null>(null);
  protected readonly failed = signal(false);

  protected close(): void {
    this.dialog.close();
  }

  protected async run(action: 'remove' | 'turnOff'): Promise<void> {
    if (this.running()) return;
    this.failed.set(false);
    this.running.set(action);
    // Escape or a tap beside the window would hide a failure.
    this.dialog.disableClose = true;
    const done = await this.request[action]();
    this.running.set(null);
    this.dialog.disableClose = false;

    if (this.destroyRef.destroyed) {
      // The dish itself says that its switch failed.
      if (!done && action === 'remove') this.request.missed();
    } else if (done) {
      this.dialog.close(true);
    } else {
      this.failed.set(true);
      // The button was off while it ran, and lost the keyboard focus.
      afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-answer="${action}"] button`)?.focus(), {
        injector: this.injector,
      });
    }
  }
}
