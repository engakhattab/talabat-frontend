import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { Injectable, inject } from '@angular/core';

export interface TalDialogConfig<D> {
  readonly ariaLabel: string;
  readonly data?: D;
  readonly maxWidth?: string;
  /**
   * Initial focus: `first-heading` (default), or `marked` for the button marked `data-autofocus`
   * (a native button, or a `tal-button` host whose inner button receives focus).
   */
  readonly autoFocus?: 'first-heading' | 'marked';
}

const MARKED_AUTOFOCUS = 'button[data-autofocus], [data-autofocus] button';

@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);

  openModal<R, D, C>(component: ComponentType<C>, config: TalDialogConfig<D>): DialogRef<R, C> {
    return this.open(component, config, { maxWidth: config.maxWidth ?? '32rem', panelClass: 'tal-dialog-panel' });
  }

  openSheet<R, D, C>(component: ComponentType<C>, config: TalDialogConfig<D>): DialogRef<R, C> {
    return this.open(component, config, { maxWidth: '100vw', panelClass: 'tal-sheet-panel' });
  }

  private open<R, D, C>(
    component: ComponentType<C>,
    config: TalDialogConfig<D>,
    layout: { readonly maxWidth: string; readonly panelClass: string },
  ): DialogRef<R, C> {
    return this.dialog.open<R, D, C>(component, {
      ariaLabel: config.ariaLabel,
      ariaModal: true,
      autoFocus: config.autoFocus === 'marked' ? MARKED_AUTOFOCUS : 'first-heading',
      backdropClass: 'tal-dialog-backdrop',
      closeOnNavigation: true,
      disableClose: false,
      maxWidth: layout.maxWidth,
      panelClass: layout.panelClass,
      restoreFocus: true,
      scrollStrategy: this.overlay.scrollStrategies.block(),
      data: config.data,
    });
  }
}
