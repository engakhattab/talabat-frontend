import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AccessFrameComponent } from './access-frame.component';

/** The routes outside the kitchen: the Identity callbacks, `/signin-unavailable` and `/no-kitchen`. */
@Component({
  selector: 'tal-access-shell',
  imports: [AccessFrameComponent, RouterOutlet],
  template: `<tal-access-frame><router-outlet /></tal-access-frame>`,
})
export class AccessShellComponent {}
