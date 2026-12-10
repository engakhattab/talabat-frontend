import { Component } from '@angular/core';

/** Placeholder for the delivery history (title from design D19); the records arrive with T7. */
@Component({
  selector: 'tal-history-page',
  template: `
    <h1 class="tal-ops-page-title">Your deliveries</h1>
    <p class="text-muted-ink">Your past deliveries will appear here.</p>
  `,
})
export class HistoryPage {}
