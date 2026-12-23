import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TicketComponent } from './ticket.component';

@Component({
  imports: [TicketComponent],
  template: `
    <tal-ticket [torn]="torn()">
      <p>2 × Mixed Grill Plate</p>
      <p ticket-stub>EGP 370</p>
    </tal-ticket>
  `,
})
class TicketHost {
  readonly torn = signal(false);
}

/** DESIGN.md §5.3, Ticket: the dishes above the tear line; people, place and money below it. */
describe('TicketComponent', () => {
  it('keeps the dishes above the tear line and the stub below it, torn or not', () => {
    const fixture = TestBed.createComponent(TicketHost);
    const host = fixture.nativeElement as HTMLElement;

    for (const torn of [false, true]) {
      fixture.componentInstance.torn.set(torn);
      fixture.detectChanges();

      expect(host.querySelector('[data-ticket="body"]')?.textContent).toContain('2 × Mixed Grill Plate');
      expect(host.querySelector('[data-ticket="body"]')?.textContent).not.toContain('EGP 370');
      expect(host.querySelector('[data-ticket="stub"]')?.textContent).toContain('EGP 370');
    }
  });
});
