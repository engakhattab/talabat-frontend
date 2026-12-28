import { Component, booleanAttribute, inject, input } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, FloorTilesComponent, LogoComponent } from '@talabat/shared-ui';

/**
 * The frame of everything a person sees before a kitchen is open (board 45): the logo on the floor tiles of the sign-in
 * page, at night, and a white sheet. It has no navigation, because its pages have nothing to show yet. `withSignOut` puts
 * Sign out at the end of the sheet.
 */
@Component({
  selector: 'tal-access-frame',
  imports: [ButtonComponent, FloorTilesComponent, LogoComponent],
  template: `
    <div class="tal-owner-access">
      <tal-floor-tiles class="tal-owner-access__tiles" />
      <header class="tal-owner-access__mark tal-on-night">
        <tal-logo class="text-5xl" />
        <span class="rounded-tal-xs bg-saffron px-2.5 py-1 text-[0.9375rem] font-semibold text-ink">Kitchen</span>
      </header>
      <main class="tal-owner-access__sheet">
        <ng-content />
        @if (withSignOut()) {
          <tal-button class="tal-button--fluid mt-3" variant="secondary" [busy]="auth.busy()" (pressed)="signOut()">Sign out</tal-button>
        }
      </main>
    </div>
  `,
})
export class AccessFrameComponent {
  protected readonly auth = inject(AuthStore);
  readonly withSignOut = input(false, { transform: booleanAttribute });

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
