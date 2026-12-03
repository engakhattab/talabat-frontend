import { Dialog } from '@angular/cdk/dialog';
import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, merge } from 'rxjs';

/** Routes whose own primary actions and totals sit where the floating cart entry would be (design D5). */
const ROUTES_WITHOUT_CART_ENTRY = ['/cart', '/checkout'];

function pathOf(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? url;
}

/**
 * Decides whether the floating cart entry is shown. The shell reads the same signal to reserve bottom space only
 * while the entry is on screen, so the entry and the reserved space can never disagree.
 */
@Injectable({ providedIn: 'root' })
export class CartEntryBarStore {
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => pathOf(event.urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  private readonly dialogOpen = toSignal(
    merge(this.dialog.afterOpened, this.dialog.afterAllClosed).pipe(map(() => this.dialog.openDialogs.length > 0)),
    { initialValue: this.dialog.openDialogs.length > 0 },
  );

  readonly visible = computed(() => {
    const path = this.path();
    const onExcludedRoute = ROUTES_WITHOUT_CART_ENTRY.some((route) => path === route || path.startsWith(`${route}/`));
    return !onExcludedRoute && !this.dialogOpen();
  });
}
