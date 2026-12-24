import { Component } from '@angular/core';

import { TrayComponent } from './components/tray.component';

/** The tray as a page of its own, at every width. */
@Component({
  selector: 'tal-tray-page',
  imports: [TrayComponent],
  host: { class: 'flex flex-1 flex-col bg-soft' },
  template: `<tal-tray place="page" />`,
})
export class TrayPage {}
