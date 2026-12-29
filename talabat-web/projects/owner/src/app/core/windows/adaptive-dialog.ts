import { DialogRef } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentType } from '@angular/cdk/portal';
import { Injectable, inject } from '@angular/core';
import { DialogService, TalDialogConfig } from '@talabat/shared-ui';

/** Where the stylesheet turns the tabs into the rail (specs/009 D11). */
const RAIL_WIDTH = '(min-width: 48rem)';

/** Opens a sheet on a phone and a window in the middle on a wider screen (DESIGN.md §5.3). */
@Injectable({ providedIn: 'root' })
export class AdaptiveDialog {
  private readonly dialogs = inject(DialogService);
  private readonly breakpoints = inject(BreakpointObserver);

  open<R, D, C>(component: ComponentType<C>, config: TalDialogConfig<D>): DialogRef<R, C> {
    return this.breakpoints.isMatched(RAIL_WIDTH)
      ? this.dialogs.openModal<R, D, C>(component, config)
      : this.dialogs.openSheet<R, D, C>(component, config);
  }
}
