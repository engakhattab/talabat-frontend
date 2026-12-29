import { Injectable, signal } from '@angular/core';

/**
 * The menu was changed from outside its page: "Which dish ran out?" belongs to the orders, and its window can lie over
 * the menu. The page reads the menu again when it hears of one, and on every visit anyway.
 */
@Injectable({ providedIn: 'root' })
export class MenuChanges {
  private readonly changes = signal(0);
  readonly count = this.changes.asReadonly();

  tell(): void {
    this.changes.update((count) => count + 1);
  }
}
