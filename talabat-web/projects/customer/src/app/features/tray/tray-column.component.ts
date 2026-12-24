import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { TrayComponent } from './components/tray.component';
import { TrayStore } from './tray.store';

/** The same tray beside the market or a kitchen (specs/008, D11). The shell decides when there is one. */
@Component({
  selector: 'tal-tray-column',
  imports: [TrayComponent],
  host: { class: 'flex flex-1 flex-col' },
  template: `<tal-tray place="column" />`,
})
export class TrayColumnComponent {
  constructor() {
    const tray = inject(TrayStore);
    // It stays where it is from one page to the next, and every page opens it anew.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => void tray.open());
  }
}
