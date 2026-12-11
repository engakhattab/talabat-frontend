import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { ButtonComponent } from '@talabat/shared-ui';

/**
 * Confirms a *Release* (design D17, user stories 44 and 50): the delivery goes back to the queue for another agent.
 * No reason is asked. The safe choice, "Keep the delivery", is first and takes the initial focus, so a stray tap or
 * Enter never releases. Closes with `true` only on Release.
 */
@Component({
  selector: 'tal-release-dialog',
  imports: [ButtonComponent],
  template: `
    <div class="tal-dialog-card" data-testid="release-dialog">
      <h2 class="font-display text-xl font-semibold text-ink">Release this delivery?</h2>
      <p class="mt-2 text-ink">It goes back to the queue so another agent can take it. You cannot undo this.</p>
      <div class="mt-5 flex flex-col gap-2">
        <tal-button data-autofocus variant="secondary" (pressed)="close(false)">Keep the delivery</tal-button>
        <tal-button variant="destructive" (pressed)="close(true)">Release</tal-button>
      </div>
    </div>
  `,
})
export class ReleaseDialogComponent {
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);

  protected close(release: boolean): void {
    this.dialogRef.close(release);
  }
}
