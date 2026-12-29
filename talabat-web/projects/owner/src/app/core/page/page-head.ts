import { Injectable, signal } from '@angular/core';

/** A page behind another one, such as one dish of the menu. */
interface InnerPage {
  readonly title: string;
  readonly back: { readonly label: string; readonly path: string };
}

interface PageAction {
  readonly label: string;
  readonly path: string;
}

/**
 * What the open page puts into the header of the shell (boards 32 and 38). The header stands above the order bar, where
 * a page can't draw. A page sets its part and clears it when it is left.
 */
@Injectable({ providedIn: 'root' })
export class PageHead {
  /** On a phone its title and a way back replace the kitchen's name, and the tabs make room. */
  readonly inner = signal<InnerPage | null>(null);
  /** The button at the end of the header, from 768px. A phone has it in the page. */
  readonly action = signal<PageAction | null>(null);

  clear(): void {
    this.inner.set(null);
    this.action.set(null);
  }
}
