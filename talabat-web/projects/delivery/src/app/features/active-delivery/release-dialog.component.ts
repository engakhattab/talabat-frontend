import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { ButtonComponent } from '@talabat/shared-ui';

/**
 * Confirms a *Release* (specs/007 D17): the delivery goes back to the *Queue* for another agent. No reason is asked.
 * The safe choice, "Keep it", is first and takes the initial focus, so a stray tap or Enter never gives an order back.
 * Closes with `true` only on "Give it back".
 */
@Component({
  selector: 'tal-release-dialog',
  imports: [ButtonComponent],
  template: `
    <div class="tal-dialog-card" data-testid="release-dialog">
      <h2 class="tal-ops-title">Give order #{{ orderId }} back?</h2>
      <p class="mb-0 mt-2">Another agent can take it. You can’t undo this.</p>
      <div class="mt-5 flex flex-col gap-3">
        <tal-button class="tal-button--fluid" data-autofocus variant="secondary" (pressed)="close(false)">Keep it</tal-button>
        <tal-button class="tal-button--fluid" (pressed)="close(true)">Give it back</tal-button>
      </div>
    </div>
  `,
})
export class ReleaseDialogComponent {
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  protected readonly orderId = inject<number>(DIALOG_DATA);

  protected close(release: boolean): void {
    this.dialogRef.close(release);
  }
}
