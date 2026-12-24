import { Dialog } from '@angular/cdk/dialog';
import { effect, inject, untracked } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

/** A sheet asks one customer about their own things, so it goes when that customer does. */
export function closeDialogsAfterSession(): void {
  const auth = inject(AuthStore);
  const dialog = inject(Dialog);
  let customer: string | null = null;

  effect(() => {
    const now = auth.isAuthenticated() ? (auth.user()?.subject ?? null) : null;
    if (customer !== null && now !== customer) untracked(() => dialog.closeAll());
    customer = now;
  });
}
