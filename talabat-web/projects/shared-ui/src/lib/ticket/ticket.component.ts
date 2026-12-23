import { Component, booleanAttribute, input } from '@angular/core';

/** What lies behind the ticket. The two notches are painted in it. */
export type TicketBackground = 'canvas' | 'soft';

/**
 * The paper ticket (DESIGN.md §5.3): the dishes above the tear line, and people, place and money on the stub below it.
 *
 * ```html
 * <tal-ticket behind="canvas">
 *   …the dishes…
 *   <div ticket-stub>…the total…</div>
 * </tal-ticket>
 * ```
 */
@Component({
  selector: 'tal-ticket',
  template: `
    <div class="tal-ticket" [class.tal-ticket--on-canvas]="behind() === 'canvas'" [class.tal-ticket--torn]="torn()">
      <div class="tal-ticket__piece tal-ticket__body" data-ticket="body"><ng-content /></div>
      <div class="tal-ticket__piece tal-ticket__stub" data-ticket="stub">
        <span class="tal-ticket__tear" aria-hidden="true"></span>
        <ng-content select="[ticket-stub]" />
      </div>
    </div>
  `,
})
export class TicketComponent {
  readonly behind = input<TicketBackground>('soft');
  /** Tears the stub off along the dotted line, once the order is over. */
  readonly torn = input(false, { transform: booleanAttribute });
}
