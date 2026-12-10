import { Component } from '@angular/core';

/** Placeholder for the delivery queue; the Availability control, queue and Claim arrive with T5. */
@Component({
  selector: 'tal-queue-page',
  template: `
    <h1 class="tal-ops-page-title">Queue</h1>
    <p class="text-muted-ink">Deliveries waiting for an agent will appear here.</p>
  `,
})
export class QueuePage {}
