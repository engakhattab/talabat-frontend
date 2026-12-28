import { Component, booleanAttribute, inject, input } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, LogoComponent } from '@talabat/shared-ui';

/**
 * The frame of everything a person sees before a kitchen is open: the brand bar and one narrow column, without the
 * navigation, because its pages have nothing to show yet. `withSignOut` puts Sign out in the bar.
 */
@Component({
  selector: 'tal-access-frame',
  imports: [ButtonComponent, LogoComponent],
  template: `
    <div class="tal-owner-access">
      <header class="tal-owner-access__bar tal-on-night">
        <tal-logo class="text-3xl" />
        <span class="rounded-tal-xs bg-saffron px-2 py-0.5 text-sm font-semibold text-ink">Kitchen</span>
        @if (withSignOut()) {
          <tal-button class="ms-auto" variant="ghost" [busy]="auth.busy()" (pressed)="signOut()">Sign out</tal-button>
        }
      </header>
      <main class="tal-owner-access__main">
        <ng-content />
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
